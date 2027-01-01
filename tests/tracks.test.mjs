import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, FrontSide } from 'three/webgpu';
import {
  createTracks, TrackRing, trackLife, tyreIntensity, TRACK_BUDGET, NPC_FOOT_RADIUS,
  FOOTPRINT_HALF_WIDTH, FOOTPRINT_HALF_LENGTH,
} from '../src/rendering/tracks.ts';
import { surfaceInfoAt, surfaceAt } from '../src/world/island.ts';

test('ring overwrites oldest and stamps birth/life/intensity/type', () => {
  const ring = new TrackRing(2);
  const quad = [0, 0, 1, 0, 1, 1, 0, 1];
  assert.equal(ring.write(quad, .05, 10, 30, .5, 0), 0);
  assert.equal(ring.write(quad, .05, 11, 30, .6, 1), 1);
  assert.equal(ring.write(quad, .05, 12, 30, .7, 1), 0);
  assert.equal(ring.spawned, 3);
  assert.equal(ring.data[0], 12); assert.equal(ring.data[3], 1);
  assert.ok(Math.abs(ring.positions[1] - .05) < 1e-6);
});

test('low tier budget is zero and a zero ring writes nothing', () => {
  assert.deepEqual(TRACK_BUDGET.low, { feet: 0, tyres: 0 });
  const ring = new TrackRing(0);
  assert.equal(ring.write([0, 0, 1, 0, 1, 1, 0, 1], 0, 0, 30, .5, 0), -1);
});

test('short life, rain washes faster', () => {
  assert.equal(trackLife(0), 30);
  assert.equal(trackLife(1), 10);
  assert.ok(trackLife(.5) < trackLife(0));
});

test('dirt and sand always mark, asphalt needs brake or clear drift', () => {
  assert.ok(tyreIntensity({ surface: 'sand', speed: 5, decel: 0 }) > 0);
  assert.ok(tyreIntensity({ surface: 'dirt', speed: 5, decel: 0 }) > 0);
  assert.equal(tyreIntensity({ surface: 'asphalt', speed: 12, decel: 3 }), 0);
  assert.ok(tyreIntensity({ surface: 'asphalt', speed: 12, decel: 4.5 }) > 0);
  assert.equal(tyreIntensity({ surface: 'asphalt', speed: 12, decel: 0, slipAngle: .15 }), 0);
  assert.ok(tyreIntensity({ surface: 'asphalt', speed: 12, decel: 0, slipAngle: .35 }) > 0);
  assert.equal(tyreIntensity({ surface: 'grass', speed: 12, decel: 9 }), 0);
  assert.equal(tyreIntensity({ surface: 'sand', speed: .5, decel: 0 }), 0);
});

test('npc footprint radius is the owner-chosen 30 m', () => {
  assert.equal(NPC_FOOT_RADIUS, 30);
});

test('surfaceInfoAt agrees with surfaceAt and carries a height', () => {
  for (const point of [{ x: 0, z: 0 }, { x: 300, z: 60 }, { x: -200, z: -100 }]) {
    const info = surfaceInfoAt(point);
    assert.equal(info.kind, surfaceAt(point));
    assert.ok(Number.isFinite(info.y));
  }
});


test('emitted player, NPC and forward/reverse tyre quads face the camera without changing UVs', () => {
  const parent = new Group();
  const tracks = createTracks(parent);
  try {
    const focus = { x: 285, z: 24 };
    for (let heading = 0; heading < 4; heading++) {
      const yaw = heading * Math.PI / 2;
      for (let step = 0; step < 2; step++) {
        const x = 285 + step * .8, z = 24;
        tracks.update({ focus, player: { id: 'player', x, z, yaw, motion: 'walk' },
          npcs: [{ id: 'npc', x, z: z + 1, yaw, motion: 'walk' }], vehicles: [] }, 1 / 60);
      }
      // Reset the accumulated stride without adding a footprint between headings.
      tracks.update({ focus, player: { id: 'player', ...focus, yaw, motion: 'idle' }, npcs: [], vehicles: [] }, 1 / 60);
    }
    for (const [i, x] of [285, 285.5, 286, 285.5, 285].entries()) {
      tracks.update({ focus, player: null, npcs: [], vehicles: [{ id: 'car', x, z: 26, yaw: Math.PI / 2,
        speed: i < 3 ? 5 : -5, halfWidth: 1, halfLength: 2, wheels: [{ a: 0, b: 0 }] }] }, 1 / 60);
    }
    const snapshot = tracks.snapshot();
    assert.equal(snapshot.feetSpawned, 8);
    assert.equal(snapshot.tyresSpawned, 3);
    const { geometry, material } = parent.children[0];
    assert.equal(material.side, FrontSide);
    const indices = geometry.index.array, positions = geometry.attributes.position.array, uv = geometry.attributes.uv.array;
    function checkQuad(slot) {
      for (let i = slot * 6; i < (slot + 1) * 6; i += 3) {
        const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]].map(index => positions.slice(index * 3, index * 3 + 3));
        const normalY = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
        assert.ok(normalY > 0, `slot ${slot}, triangle ${i}: normal Y = ${normalY}`);
      }
      assert.deepEqual([...uv.slice(slot * 8, slot * 8 + 8)], [0, 0, 1, 0, 1, 1, 0, 1]);
    }
    for (let slot = 0; slot < snapshot.feetSpawned; slot++) checkQuad(slot);
    for (let slot = 0; slot < snapshot.tyresSpawned; slot++) checkQuad(TRACK_BUDGET.high.feet + slot);
  } finally { tracks.dispose(); }
});

test('ring alive counts only slots whose fade has not finished', () => {
  const ring = new TrackRing(3);
  const quad = [0, 0, 1, 0, 1, 1, 0, 1];
  ring.write(quad, .05, 0, 30, .5, 0);
  ring.write(quad, .05, 20, 10, .5, 1);
  assert.equal(ring.alive(5), 2);
  assert.equal(ring.alive(30), 0);
  assert.equal(new TrackRing(0).alive(0), 0);
});

test('caller-owned feed arrays and wheel offsets may be reused without bridging despawned actors',()=>{
  const parent=new Group(), tracks=createTracks(parent), npcs=[], vehicles=[], wheels=[{a:0,b:0}];
  const focus={x:285,z:24};
  function update(id,x) {
    npcs.length=vehicles.length=0;
    if(id){npcs.push({id:`npc:${id}`,x,z:24,yaw:Math.PI/2,motion:'walk'});
      vehicles.push({id:`traffic:${id}`,x,z:26,yaw:Math.PI/2,speed:5,halfWidth:1,halfLength:2,wheels});}
    tracks.update({focus,player:null,npcs,vehicles},1/60);
  }
  try {
    update('a',285);update('a',285.8);update('a',286.6);
    const counts=tracks.snapshot();assert(counts.feetSpawned>0);assert(counts.tyresSpawned>0);
    update(null,0);update('b',286.9);update('a',288);
    assert.equal(tracks.snapshot().feetSpawned,counts.feetSpawned);
    assert.equal(tracks.snapshot().tyresSpawned,counts.tyresSpawned);
    assert.deepEqual(wheels,[{a:0,b:0}]);
  }finally{tracks.dispose()}
});

test('F130 simple wider imprints on authored sand, dirt and grass; hard ground stays clean', () => {
  const parent = new Group(), tracks = createTracks(parent);
  const surfaceCases = [
    { x: 285, z: 24, kind: 'sand', type: 0 },
    { x: 808, z: -253, kind: 'dirt', type: 0 },
    { x: 696, z: -240, kind: 'grass', type: 2 },
    { x: 0, z: 5, kind: 'asphalt', type: null },
    { x: 300, z: 30, kind: 'water', type: null },
  ];
  try {
    let count = 0;
    for (const [i, point] of surfaceCases.entries()) {
      // yaw = π/2 and first foot is on +Z; classify the real contact, not the root.
      const id = 'walker-' + i;
      const focus = { x: point.x, z: point.z };
      for (const dx of [0, .8]) {
        tracks.update({ focus, player: { id, x: point.x + dx, z: point.z,
          yaw: Math.PI / 2, motion: 'walk' }, npcs: [], vehicles: [] }, 1 / 60);
      }
      const contact = { x: point.x + .8, z: point.z + .11 };
      assert.equal(surfaceInfoAt(contact).kind, point.kind);
      if (point.type === null) {
        assert.equal(tracks.snapshot().feetSpawned, count);
        continue;
      }
      const geometry = parent.children[0].geometry;
      const positions = geometry.attributes.position.array.slice(count * 12, (count + 1) * 12);
      const data = geometry.attributes.trackData.array.slice(count * 16, (count + 1) * 16);
      const width = Math.hypot(positions[3] - positions[0], positions[5] - positions[2]);
      const length = Math.hypot(positions[6] - positions[3], positions[8] - positions[5]);
      assert.ok(Math.abs(width - FOOTPRINT_HALF_WIDTH * 2) < .0002);
      assert.ok(Math.abs(length - FOOTPRINT_HALF_LENGTH * 2) < .0002);
      assert.ok(width > .19 && length > .37);
      assert.ok(Math.abs(positions[1] - (surfaceInfoAt(contact).y + .012)) < .00001);
      assert.equal(data[3], point.type);
      assert.ok(data[2] >= .6);
      assert.equal(data[1], 30);
      assert.equal(tracks.snapshot().feetSpawned, ++count);
    }
    assert.equal(tracks.snapshot().tyresSpawned, 0);
    assert.equal(parent.children.length, 1);
    assert.equal(tracks.snapshot().capacity, TRACK_BUDGET.high.feet + TRACK_BUDGET.high.tyres);
  } finally { tracks.dispose(); }
});

test('F147 injected city surface: footprints on raised grass/sand, slope corners, road brake marks', () => {
  // Custom grass at y=10 (the review case: original island answered
  // water/asphalt here and spawned nothing), sand strip, slope, deck.
  const query = (point, preferredY) => {
    if (point.z > 20) return { kind: 'asphalt', y: 14 }; // bridge deck
    if (point.x > 5) return { kind: 'sand', y: 10 + point.x * .1 }; // slope
    return { kind: 'grass', y: 10 };
  };
  const parent = new Group(), tracks = createTracks(parent, query);
  try {
    const walk = (id, x, z, y) => {
      for (const dx of [0, .8])
        tracks.update({ focus: { x, z }, player: { id, x: x + dx, z, y, yaw: Math.PI / 2, motion: 'walk' },
          npcs: [], vehicles: [] }, 1 / 60);
    };
    walk('grass', 0, 0, 10);
    assert.equal(tracks.snapshot().feetSpawned, 1, 'grass footprint at city height');
    let positions = parent.children[0].geometry.attributes.position.array;
    assert.ok(Math.abs(positions[1] - 10.012) < 1e-6, 'footprint y follows city terrain');
    walk('sand', 10, 0, 11);
    assert.equal(tracks.snapshot().feetSpawned, 2, 'sand footprint on the slope');
    positions = parent.children[0].geometry.attributes.position.array;
    const ys = [0, 1, 2, 3].map(v => positions[(1 * 4 + v) * 3 + 1]);
    assert.ok(Math.max(...ys) - Math.min(...ys) > .01,
      'slope footprint corners follow the terrain: ' + ys.join(','));
    // Hard braking on the raised deck leaves tyre marks at deck height.
    for (const [i, speed] of [14, 13, 11.5, 10].entries())
      tracks.update({ focus: { x: 0, z: 30 }, player: null, npcs: [], vehicles: [{
        id: 'car', x: i * .9, z: 30, y: 14, yaw: Math.PI / 2, speed,
        halfWidth: 1, halfLength: 2, brake: 1, wheels: [{ a: 0, b: 0 }],
      }] }, .1);
    assert.ok(tracks.snapshot().tyresSpawned > 0, 'brake marks on city deck');
    const tyreY = positions[(TRACK_BUDGET.high.feet * 4) * 3 + 1];
    assert.ok(Math.abs(tyreY - 14.012) < 1e-6, 'tyre mark at deck height, got ' + tyreY);
    // Water (null surface) spawns nothing.
    const wet = createTracks(new Group(), () => null);
    for (const dx of [0, .8])
      wet.update({ focus: { x: 0, z: 0 }, player: { id: 'w', x: dx, z: 0, y: 0, yaw: 0, motion: 'walk' },
        npcs: [], vehicles: [] }, 1 / 60);
    assert.equal(wet.snapshot().feetSpawned, 0);
    wet.dispose();
  } finally { tracks.dispose(); }
});
