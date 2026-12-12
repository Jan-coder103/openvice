import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorldDefinition, createWorldContext } from '../src/world/index.ts';

const options = { id: 'main-exterior', revision: 1, seed: 'foundation-v1', tileSize: 80 };
const definition = createWorldDefinition(options);

function adjacentFloat(value, direction) {
  if (value === 0) return direction * Number.MIN_VALUE;
  const data = new DataView(new ArrayBuffer(8));
  data.setFloat64(0, value);
  data.setBigUint64(0, data.getBigUint64(0) + ((value > 0) === (direction > 0) ? 1n : -1n));
  return data.getFloat64(0);
}

test('world and tile identities survive query order, restart and serialization', () => {
  const first = createWorldContext(definition);
  const points = [{ x: -4, z: 5 }, { x: 80, z: -80 }, { x: -240, z: 160 }];
  const tiles = points.map(point => first.getTileAt(point));
  for (const point of [...points].reverse()) {
    assert.deepEqual(first.getTileAt(point), tiles[points.indexOf(point)]);
  }
  assert.equal(tiles[0].id, 'main-exterior@1:-1,0');
  first.dispose();
  const restarted = createWorldContext(JSON.parse(JSON.stringify(definition)));
  assert.notEqual(first, restarted);
  assert.deepEqual(points.map(point => restarted.getTileAt(point)), tiles);
  restarted.dispose();
});

test('half-open seams assign exact and immediately adjacent floats once on both axes', () => {
  for (const tileSize of [80, 0.1]) {
    const context = createWorldContext({ ...options, tileSize });
    try {
      for (const coordinate of [-1000, -2, -1, 0, 1, 2, 1000]) {
        const seam = context.getTile({ x: coordinate, z: coordinate }).bounds.min.x;
        for (const [position, expected] of [[adjacentFloat(seam, -1), coordinate - 1],
          [seam, coordinate], [adjacentFloat(seam, 1), coordinate]]) {
          const tile = context.getTileAt({ x: position, z: position });
          assert.deepEqual(tile.coordinates, { x: expected, z: expected }, JSON.stringify({ tileSize, seam, position }));
          assert.ok(tile.bounds.min.x <= position && position < tile.bounds.max.x);
          assert.ok(tile.bounds.min.z <= position && position < tile.bounds.max.z);
        }
      }
      const zero = context.getTileAt({ x: -0, z: -0 });
      assert.deepEqual(zero.coordinates, { x: 0, z: 0 });
      assert.equal(Object.is(zero.coordinates.x, -0), false);
      assert.equal(zero.id, 'main-exterior@1:0,0');
    } finally { context.dispose(); }
  }
});

test('neighboring tiles share exact boundaries and cover all four quadrants', () => {
  const context = createWorldContext(definition);
  try {
    for (let x = -4; x <= 4; x++) {
      for (let z = -4; z <= 4; z++) {
        const tile = context.getTile({ x, z });
        const east = context.getTile({ x: x + 1, z });
        const south = context.getTile({ x, z: z + 1 });
        assert.equal(tile.bounds.max.x, east.bounds.min.x);
        assert.equal(tile.bounds.max.z, south.bounds.min.z);
        assert.deepEqual(context.getTileAt({ x: tile.bounds.min.x + 40, z: tile.bounds.min.z + 40 }), tile);
      }
    }
  } finally { context.dispose(); }
});

test('world namespaces and revisions isolate equal coordinates without coupling lifetimes', () => {
  const exterior = createWorldContext(definition);
  const interior = createWorldContext({ ...options, id: 'future-interior' });
  const revised = createWorldContext({ ...options, revision: 2, seed: 'foundation-v2', tileSize: 40 });
  const position = { x: 0, z: 0 };
  const ids = [exterior, interior, revised].map(context => context.getTileAt(position).id);
  assert.equal(new Set(ids).size, 3);
  exterior.dispose();
  exterior.dispose();
  assert.deepEqual(exterior.getSnapshot(), { worldId: 'main-exterior', revision: 1, disposed: true });
  assert.throws(() => exterior.getTileAt(position), /disposed/);
  assert.throws(() => exterior.getTile(position), /disposed/);
  assert.equal(interior.getTileAt(position).id, ids[1]);
  assert.equal(revised.getTileAt(position).id, ids[2]);
  interior.dispose();
  revised.dispose();
});

test('definitions and nested tile data are immutable copies without retained caller references', () => {
  const source = { ...options };
  const context = createWorldContext(source);
  source.id = 'changed';
  source.tileSize = 1;
  const coordinates = { x: -1, z: 0 };
  const tile = context.getTile(coordinates);
  coordinates.x = 2;
  assert.deepEqual(tile.coordinates, { x: -1, z: 0 });
  assert.equal(context.definition.tileSize, 80);
  for (const data of [definition, context.definition, context, tile, tile.coordinates,
    tile.bounds, tile.bounds.min, tile.bounds.max, context.getSnapshot()]) assert.ok(Object.isFrozen(data));
  assert.throws(() => { tile.bounds.min.x = 10; }, TypeError);
  assert.throws(() => { context.definition.seed = 'changed'; }, TypeError);
  context.dispose();
});

test('invalid definitions and unrepresentable spatial inputs reject instead of aliasing IDs', () => {
  for (const change of [{ id: '' }, { id: 'a/b' }, { id: 'MAIN' }, { id: 'a--b' },
    { revision: 0 }, { revision: 1.5 }, { revision: Infinity }, { seed: '' }, { seed: ' seed ' },
    { tileSize: 0 }, { tileSize: -1 }, { tileSize: NaN }, { tileSize: Infinity }]) {
    assert.throws(() => createWorldDefinition({ ...options, ...change }), /Invalid world definition/);
    assert.throws(() => createWorldContext({ ...options, ...change }), /Invalid world definition/);
  }
  const context = createWorldContext(definition);
  try {
    for (const point of [{ x: NaN, z: 0 }, { x: 0, z: Infinity }, { x: Number.MAX_VALUE, z: 0 }]) {
      assert.throws(() => context.getTileAt(point));
    }
    for (const x of [NaN, Infinity, 0.5, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER + 1]) {
      assert.throws(() => context.getTile({ x, z: 0 }));
    }
  } finally { context.dispose(); }
  const huge = createWorldContext({ ...options, tileSize: Number.MAX_VALUE });
  assert.throws(() => huge.getTile({ x: 1, z: 0 }), /not representable/);
  huge.dispose();
});

test('hot tile lookups reuse immutable identities without aliasing colliding slots or sessions', () => {
  const context = createWorldContext(definition);
  const other = createWorldContext(definition);
  try {
    const near = context.getTile({ x: -1, z: 2 });
    assert.equal(context.getTileAt({ x: -1, z: 161 }), near);
    assert.equal(context.getTile({ x: -1, z: 2 }), near);
    assert.notEqual(other.getTile({ x: -1, z: 2 }), near);

    // Low 32 bits match, so the hash cannot distinguish these two coordinates.
    const distant = context.getTile({ x: 2 ** 32 - 1, z: 2 });
    assert.notEqual(distant.id, near.id);
    assert.notEqual(distant.bounds.min.x, near.bounds.min.x);
    assert.deepEqual(context.getTile({ x: -1, z: 2 }), near);
  } finally { context.dispose(); other.dispose(); }
});
