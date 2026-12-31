import test from 'node:test';
import assert from 'node:assert/strict';
import { originalWorldSource, CITY_CAPABILITIES } from '../src/world/world-source.ts';
import { ISLAND_BOUNDS, ISLAND_SPAWN, surfaceInfoAt } from '../src/world/island.ts';
import { cityWorldSource } from '../src/editor/city-world-source.ts';
import { createCity } from '../src/editor/city.ts';

test('F147 original adapter is behaviour-identical to authored queries', () => {
  const world = originalWorldSource(6);
  assert.equal(world.kind, 'original');
  assert.equal(world.revision, 6);
  assert.deepEqual(world.bounds, ISLAND_BOUNDS);
  assert.deepEqual(world.spawn, { x: ISLAND_SPAWN.x, z: ISLAND_SPAWN.z });
  for (const point of [world.spawn, { x: 0, z: -300 }, { x: -400, z: 200 }, { x: 900, z: -400 }]) {
    const expected = surfaceInfoAt(point);
    assert.deepEqual(world.surfaceAt(point),
      { kind: expected.kind, y: expected.y, water: expected.kind === 'water' });
    assert.equal(world.isWater(point), expected.kind === 'water');
    assert.equal(world.supportY(point), expected.kind === 'water' ? null : expected.y);
  }
  assert.equal(world.capabilities.originalSites, true);
});

test('F147 city adapter answers from the document, never original sites', () => {
  const doc = createCity(512, 'Test', 7, 'city-test-1');
  doc.spawn = { x: 0, z: 0 };
  const world = cityWorldSource(doc);
  assert.equal(world.kind, 'city');
  assert.equal(world.id, 'city-test-1');
  assert.deepEqual(world.bounds, { min: { x: -256, z: -256 }, max: { x: 256, z: 256 } });
  // Fresh city is open water everywhere.
  assert.equal(world.isWater({ x: 0, z: 0 }), true);
  assert.equal(world.supportY({ x: 0, z: 0 }), null);
  assert.equal(world.capabilities, CITY_CAPABILITIES);
  assert.equal(world.capabilities.originalSites, false);
  assert.equal(world.capabilities.life, false);
  assert.equal(world.capabilities.completeVehicles, false);
  assert.equal(world.capabilities.pois, false);
  assert.equal(world.capabilities.atmosphere, true);
});
