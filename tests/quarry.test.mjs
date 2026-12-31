import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIslandMesh, surfaceAt, surfaceInfoAt } from '../src/world/island.ts';
import { QUARRY, QUARRY_SWIM_CENTER_Y, insideQuarryPit, insideQuarrySolid,
  quarryDriveSupport, quarryHeightAt, quarryPolar, quarryUpperSupport }
  from '../src/world/quarry.ts';
import { WIND_FARM } from '../src/world/wind-farm.ts';
import { FARM } from '../src/world/farm.ts';
import { EAST_ISLAND, eastSouthShore } from '../src/world/east-island.ts';
import { GOLDEN_PALMS } from '../src/gameplay/golden-palms.ts';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
import { isSwimmingWater, isSwimmingShore } from '../src/world/swimming.ts';
import { quarryState, createQuarryArt } from '../src/rendering/quarry-art.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';
import { createWalkingController, SWIM_CENTER_Y } from '../src/player/index.ts';
import { originalWorldSource, isSwimmableAt } from '../src/world/world-source.ts';
import { createPhysicsSimulation, initializePhysicsDependency }
  from '../src/physics/index.ts';
import { Group } from 'three/webgpu';

const overlaps = (a, b) => a.min.x < b.max.x && a.max.x > b.min.x
  && a.min.z < b.max.z && a.max.z > b.min.z;

test('F123 quarry sits on the south plain, clear of farm, wind farm and palms', () => {
  assert.equal(overlaps(QUARRY.bounds, FARM.bounds), false);
  assert.equal(overlaps(QUARRY.bounds, WIND_FARM.bounds), false);
  assert.ok(QUARRY.bounds.max.x < EAST_ISLAND.downtownStart);
  assert.ok(QUARRY.bounds.max.z < eastSouthShore(QUARRY.center.x) + 20);
  for (const palm of GOLDEN_PALMS)
    assert.ok(Math.hypot(QUARRY.center.x - palm.x, QUARRY.center.z - palm.z) > 40,
      'palm ' + palm.id);
  assert.deepEqual(QUARRY.benchDepths, [-2.4, -4.8, -7.2]);
  // Organic outline: rim radii vary and no long straight edges.
  const radii = QUARRY.rim.map(p =>
    Math.hypot(p.x - QUARRY.center.x, p.z - QUARRY.center.z));
  assert.ok(Math.max(...radii) - Math.min(...radii) > 8, 'rim radius spread');
  for (let i = 0; i < QUARRY.rim.length; i++) {
    const a = QUARRY.rim[i], b = QUARRY.rim[(i + 1) % QUARRY.rim.length];
    assert.ok(Math.hypot(b.x - a.x, b.z - a.z) < 12, 'rim edge ' + i);
  }
});

test('F123 access track, pit benches and yard classify as dirt below grade', () => {
  for (const point of [{ x: 838, z: -90 }, { x: 839, z: -52 },
    { x: 843, z: -40 }, QUARRY.gate])
    assert.ok(['dirt', 'asphalt', 'concrete'].includes(surfaceAt(point)),
      'track ' + point.x + ',' + point.z);
  assert.equal(surfaceAt(QUARRY.yard), 'dirt');
  assert.equal(surfaceAt(QUARRY.preview), 'dirt');
  assert.equal(insideQuarrySolid(QUARRY.preview, .3), false);
  assert.equal(insideQuarrySolid(QUARRY.gate, .3), false);
  // Pit interior classifies as dirt at shell height, below grade.
  for (const [theta, k, y] of [[-2.2, .865, -2.4], [Math.PI / 2, .865, -2.4],
    [0, .665, -4.8], [-Math.PI / 2, .4, -7.2]]) {
    const point = quarryPolar(theta, k);
    assert.equal(surfaceAt(point), 'dirt', 'theta ' + theta);
    assert.ok(Math.abs(surfaceInfoAt(point).y - y) < .05,
      'height theta ' + theta + ' y=' + surfaceInfoAt(point).y);
    assert.ok(Math.abs(quarryHeightAt(point) - y) < .05);
  }
});

test('F123 groundwater lake is swimmable water with a sand shore', () => {
  assert.equal(surfaceAt(QUARRY.lakeCenter), 'water');
  assert.equal(isSwimmingWater(QUARRY.lakeCenter), true);
  assert.equal(surfaceInfoAt(QUARRY.lakeCenter).y, QUARRY.lakeY);
  assert.equal(isSwimmingShore({ x: 890, z: -35.5 }), true, 'north sand shore');
  assert.equal(surfaceAt({ x: 890, z: -35.5 }), 'sand');
  assert.equal(surfaceAt({ x: 890, z: -18.5 }), 'sand', 'south sand shore');
  // Tile mesh carries the pit shell down to the floor and no land
  // collider at grade across the pit interior.
  const tile = buildIslandMesh({ min: { x: 840, z: -80 }, max: { x: 920, z: 0 } });
  const ys = tile.collider.vertices.filter((_, i) => i % 3 === 1);
  assert.ok(Math.min(...ys) < -7, 'pit floor collider depth');
  const gradeInside = [];
  for (let i = 0; i < tile.collider.vertices.length; i += 3) {
    const p = { x: tile.collider.vertices[i], z: tile.collider.vertices[i + 2] };
    if (tile.collider.vertices[i + 1] === 0 && insideQuarryPit(p)
      && Math.hypot(p.x - QUARRY.center.x, p.z - QUARRY.center.z) < 30)
      gradeInside.push(p);
  }
  assert.deepEqual(gradeInside, [], 'no grade collider inside pit');
  assert.ok(tile.vehicleBarrier, 'lake vehicle barrier present');
});

test('F123 spiral haul road descends bench by bench, never climbs a face', () => {
  // Entry tread at the west gate is at grade; each quadrant drops
  // one bench along its tread band.
  const entry = quarryPolar(Math.PI, .865);
  assert.ok(Math.abs(quarryHeightAt(entry)) < .05, 'entry at grade');
  let previous = 0;
  const legs = [[.865, Math.PI, Math.PI / 2], [.665, Math.PI / 2, 0],
    [.50, 0, -Math.PI / 2]];
  for (const [k, from, to] of legs)
    for (let i = 1; i <= 12; i++) {
      const theta = from + (to - from) * i / 12;
      const height = quarryHeightAt(quarryPolar(theta, k));
      assert.ok(height <= previous + .01, 'monotonic descent');
      assert.ok(previous - height < .45, 'gentle grade step');
      previous = height;
    }
  assert.ok(Math.abs(previous - QUARRY.floorY) < .05, 'ends on pit floor');
  // Support: falling to a lower bench is allowed, climbing a face
  // from the floor onto bench 1 is refused.
  const bench1 = quarryPolar(-2.2, .865);
  assert.equal(quarryDriveSupport(bench1, -2.4), -2.4);
  assert.equal(quarryDriveSupport(bench1, QUARRY.floorY), null);
  assert.equal(quarryDriveSupport(QUARRY.lakeCenter, -2.4), QUARRY.floorY);
  assert.equal(quarryDriveSupport(QUARRY.yard, 0), null, 'outside pit');
  // Exit probes stay on the occupied bench/floor.
  assert.equal(quarryUpperSupport(bench1, -2.4), -2.4);
  assert.equal(quarryUpperSupport(bench1, 0), null);
  assert.equal(quarryUpperSupport(QUARRY.yard, 0), null);
});

test('F123 pit and yard stay free of planted vegetation', () => {
  const plants = createVegetationPlanner('island-v1')(QUARRY.bounds);
  for (const plant of plants)
    assert.equal(overlaps(plant.clearance, QUARRY.bounds), false,
      plant.id + ' inside quarry');
});

test('F123 conveyor load runs by day, stops at night and on low tier', () => {
  const day = quarryState(10, 0, 'high', QUARRY.center);
  assert.equal(day.visible, true);
  assert.equal(day.running, true);
  assert.ok(day.rocks > 0);
  const later = quarryState(20, 0, 'high', QUARRY.center);
  assert.notEqual(later.phase, day.phase);
  const night = quarryState(10, 1, 'high', QUARRY.center);
  assert.equal(night.running, false);
  assert.equal(quarryState(10, 0, 'low', QUARRY.center).rocks, 0);
  assert.equal(quarryState(10, 0, 'high',
    { x: QUARRY.center.x + 400, z: QUARRY.center.z }).visible, false);
  const group = new Group();
  const art = createQuarryArt(group);
  art.update(3, 0, 'balanced', QUARRY.center);
  group.traverse(object => assert.notEqual(object.isLight, true));
  assert.equal(art.snapshot().visible, true);
  art.dispose();
  assert.equal(group.children.length, 0);
});

test('F123 crew works the yard by day and leaves it unmanned at night', () => {
  const site = FIXED_AMBIENT_SITES.find(entry => entry.id === 'quarry-crew');
  assert.ok(site);
  assert.equal(site.sample(0, { phase: 'day' }).length, 2);
  assert.equal(site.sample(0, { phase: 'night' }).length, 0);
  assert.equal(site.sample(0, { phase: 'day', raining: true }).length, 1);
  for (let n = 0; n < 240; n++)
    for (const actor of site.sample(n / 10, { phase: 'day' })) {
      assert.equal(insideQuarrySolid(actor.pose, .18), false, actor.id);
      assert.equal(surfaceAt(actor.pose), 'dirt', actor.id);
    }
});

await initializePhysicsDependency();
const dt = 1 / 60, basis = { right: { x: 1, z: 0 }, up: { x: 0, z: -1 } };
const idle = { moveUp: false, moveDown: false, moveLeft: false, moveRight: false };
function quarryWorld(start) {
  const sim = createPhysicsSimulation(dt);
  for (let tx = 840; tx < 960; tx += 40)
    for (let tz = -80; tz < 20; tz += 40) {
      const mesh = buildIslandMesh({ min: { x: tx, z: tz }, max: { x: tx + 40, z: tz + 40 } });
      if (mesh.collider) sim.createStaticTriangleMesh(mesh.collider);
      if (mesh.vehicleBarrier) sim.createStaticTriangleMesh(mesh.vehicleBarrier, true);
    }
  const world = originalWorldSource(6);
  const player = createWalkingController(sim, basis, dt, start,
    { isWater: p => isSwimmableAt(world, p, p.y, p.y - .9),
      isShore: isSwimmingShore,
      swimCenterYAt: p => {
        const volume = world.waterAt(p);
        return volume && volume.level !== 0 ? volume.level + .48 : .35;
      },
      shoreSupportAt: p => {
        const dry = world.layersAt(p)
          .filter(layer => !layer.water && layer.role !== 'bed');
        return dry.length && dry[0].y !== 0 ? dry[0].y : undefined;
      },
      isReady: () => true });
  return { sim, player,
    step(actions = idle) { player.step({ ...idle, ...actions }); sim.step(); },
    dispose() { player.dispose(); sim.dispose(); } };
}

test('F123 player swims the pit-floor lake and climbs out on sand', () => {
  const f = quarryWorld({ x: 890, y: QUARRY.floorY + .935, z: -17.5 });
  try {
    for (let i = 0; i < 180; i++) f.step({ moveUp: true });
    assert.equal(f.player.getSnapshot().locomotion, 'swimming');
    for (let i = 0; i < 60; i++) f.step();
    assert.ok(Math.abs(f.player.getPose().position.y - QUARRY_SWIM_CENTER_Y) < .08,
      'swim height ' + f.player.getPose().position.y);
    for (let i = 0; i < 300
      && f.player.getSnapshot().locomotion === 'swimming'; i++)
      f.step({ moveDown: true });
    assert.equal(f.player.getSnapshot().locomotion, 'walking');
    assert.equal(surfaceAt(f.player.getPose().position), 'sand');
    assert.ok(f.player.getPose().position.y < -6, 'exit stays on pit floor');
  } finally { f.dispose(); }
});

test('F123 player walks the spiral ramp down from the west gate', () => {
  const entry = quarryPolar(Math.PI, .865);
  const f = quarryWorld({ x: entry.x, y: .935, z: entry.z });
  try {
    for (let i = 0; i < 240; i++) f.step({ moveDown: true });
    for (let i = 0; i < 240; i++) f.step({ moveRight: true });
    const pose = f.player.getPose().position;
    assert.ok(pose.y < -1.2, 'descended into pit y=' + pose.y);
    assert.ok(insideQuarryPit(pose), 'still inside pit');
    assert.ok(Math.abs(pose.y - .935 - quarryHeightAt(pose)) < .6,
      'standing on shell y=' + pose.y + ' h=' + quarryHeightAt(pose));
  } finally { f.dispose(); }
});

test('conveyor belt, rails and stockpile cones face outward so they are not culled', async () => {
  const { emitQuarry, CONVEYOR } = await import('../src/world/quarry.ts');
  const faces = [];
  emitQuarry((a, b, c, color) => faces.push({ a, b, c, color }));
  const belt = faces.filter(f => f.color === '#3a3f42');
  assert.equal(belt.length, 2, 'belt deck triangles');
  for (const { a, b, c } of belt) {
    const u = b.map((v, i) => v - a[i]), v = c.map((x, i) => x - a[i]);
    assert.ok(u[2] * v[0] - u[0] * v[2] > 0, 'belt faces up');
  }
  // Side rails: steel faces spanning the belt run, normals horizontal and
  // pointing away from the belt centre line on both sides.
  const mid = { x: (CONVEYOR.from.x + CONVEYOR.to.x) / 2,
    z: (CONVEYOR.from.z + CONVEYOR.to.z) / 2 };
  const rails = faces.filter(f => f.color === '#6d7a80'
    && Math.hypot(f.a[0] - CONVEYOR.from.x, f.a[2] - CONVEYOR.from.z) < 2
    && Math.hypot(f.c[0] - CONVEYOR.to.x, f.c[2] - CONVEYOR.to.z) < 2);
  assert.ok(rails.length >= 2, `rail triangles: ${rails.length}`);
  // Stockpile cones: every sloped face points away from its pile centre.
  const piles = faces.filter(f => (f.color === '#a2947a' || f.color === '#b8ab90')
    && f.a[1] === f.b[1] && f.c[1] - f.a[1] > 1);
  assert.ok(piles.length > 20, `stockpile faces: ${piles.length}`);
  for (const { a, b, c } of piles) {
    const apex = [a, b, c].reduce((m, v) => v[1] > m[1] ? v : m);
    const cen = [0, 1, 2].map(k => (a[k] + b[k] + c[k]) / 3);
    const u = b.map((v, i) => v - a[i]), v = c.map((x, i) => x - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(n[0] * (cen[0] - apex[0]) + n[1] * .5 + n[2] * (cen[2] - apex[2]) > 0,
      'stockpile cone faces outward');
  }
  for (const { a, b, c } of rails) {
    const u = b.map((v, i) => v - a[i]), v = c.map((x, i) => x - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const cen = [0, 1, 2].map(k => (a[k] + b[k] + c[k]) / 3);
    assert.ok(n[0] * (cen[0] - mid.x) + n[2] * (cen[2] - mid.z) > 0,
      'rail faces outward');
  }
});

test('F147 every quarry lake point is swimmable at swim height', () => {
  const world = originalWorldSource(6);
  let checked = 0;
  const xs = QUARRY.lake.map(point => point.x), zs = QUARRY.lake.map(point => point.z);
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += .65)
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += .65) {
      const point = { x, z };
      if (surfaceAt(point) !== 'water') continue;
      checked++;
      assert.deepEqual(world.waterAt(point),
        { level: QUARRY.lakeY, bedY: quarryHeightAt(point) },
        'volume at ' + x + ',' + z);
      assert.equal(isSwimmableAt(world, point,
        QUARRY_SWIM_CENTER_Y, QUARRY_SWIM_CENTER_Y - .9), true,
        'swimmable at ' + x + ',' + z);
      // Standing on the bed at the shallow edge also swims (no depth gate).
      const bedY = quarryHeightAt(point);
      assert.equal(isSwimmableAt(world, point, bedY + .9, bedY), true,
        'bed contact at ' + x + ',' + z);
    }
  assert.ok(checked > 500, 'lake grid coverage ' + checked);
});
