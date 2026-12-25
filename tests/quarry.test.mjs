import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIslandMesh, surfaceAt, surfaceInfoAt } from '../src/world/island.ts';
import { QUARRY, insideQuarrySolid, quarryDriveSupport, quarryUpperSupport }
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
  assert.equal(QUARRY.benches.length, 3);
  assert.deepEqual(QUARRY.benches.map(b => b.height), [1.8, 3.6, 5.4]);
});

test('F123 access track, pit floor, benches and yard classify as dirt', () => {
  for (let z = -110; z <= -32; z += 3)
    assert.ok(['dirt', 'asphalt', 'concrete'].includes(surfaceAt({ x: 838, z })), 'track z=' + z);
  assert.equal(surfaceAt(QUARRY.yard), 'dirt');
  assert.equal(surfaceAt(QUARRY.preview), 'dirt');
  assert.equal(insideQuarrySolid(QUARRY.preview, .3), false);
  assert.equal(insideQuarrySolid(QUARRY.gate, .3), false);
  for (const bench of QUARRY.benches) {
    const point = { x: 890, z: (bench.n + bench.s) / 2 };
    assert.equal(surfaceAt(point), 'dirt', bench.id);
    assert.ok(Math.abs(surfaceInfoAt(point).y - bench.height) < .05, bench.id);
  }
});

test('F123 groundwater lake is swimmable water with a sand shore', () => {
  assert.equal(surfaceAt(QUARRY.lakeCenter), 'water');
  assert.equal(isSwimmingWater(QUARRY.lakeCenter), true);
  assert.equal(isSwimmingShore({ x: 888, z: -31 }), true, 'north sand shore');
  assert.equal(surfaceAt({ x: 888, z: -31 }), 'sand');
  assert.equal(surfaceAt({ x: 888, z: -1 }), 'sand', 'south sand shore');
  // Tile mesh carries bench colliders up to the top bench and no
  // land collider across the lake surface.
  const tile = buildIslandMesh({ min: { x: 840, z: -80 }, max: { x: 920, z: 0 } });
  assert.ok(tile.collider.vertices.some((n, i) => i % 3 === 1 && n > 5),
    'top bench collider height');
  assert.ok(tile.vehicleBarrier, 'lake vehicle barrier present');
});

test('F123 bench and ramp support never teleports from grade', () => {
  // On bench 1 from bench height; from grade the same point is null.
  assert.equal(quarryDriveSupport({ x: 890, z: -49 }, 1.8), 1.8);
  assert.equal(quarryDriveSupport({ x: 890, z: -49 }, 0), null);
  assert.equal(quarryDriveSupport({ x: 890, z: -65 }, 5.4), 5.4);
  assert.equal(quarryDriveSupport({ x: 890, z: -65 }, 1.8), null);
  // Ramp midpoints interpolate; a grade body under the top is refused.
  assert.ok(Math.abs(quarryDriveSupport({ x: 848, z: -42 }, .9) - .9) < .01);
  assert.equal(quarryDriveSupport({ x: 848, z: -47 }, 0), null);
  assert.ok(Math.abs(quarryDriveSupport({ x: 932, z: -51 }, 2.7) - 2.7) < .01);
  // Exit probes stay on the occupied storey.
  assert.equal(quarryUpperSupport({ x: 890, z: -57 }, 3.6), 3.6);
  assert.equal(quarryUpperSupport({ x: 890, z: -57 }, 0), null);
  assert.equal(quarryUpperSupport({ x: 938, z: -28 }, 0), null);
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
  const player = createWalkingController(sim, basis, dt, start,
    { isWater: p => surfaceAt(p) === 'water', isShore: isSwimmingShore,
      isReady: () => true });
  return { sim, player,
    step(actions = idle) { player.step({ ...idle, ...actions }); sim.step(); },
    dispose() { player.dispose(); sim.dispose(); } };
}

test('F123 player swims the pit lake and climbs out on the sand shore', () => {
  const f = quarryWorld({ x: 888, y: .935, z: -33 });
  try {
    for (let i = 0; i < 180; i++) f.step({ moveDown: true });
    assert.equal(f.player.getSnapshot().locomotion, 'swimming');
    for (let i = 0; i < 60; i++) f.step();
    assert.ok(Math.abs(f.player.getPose().position.y - SWIM_CENTER_Y) < .05,
      'swim height ' + f.player.getPose().position.y);
    for (let i = 0; i < 300
      && f.player.getSnapshot().locomotion === 'swimming'; i++)
      f.step({ moveUp: true });
    assert.equal(f.player.getSnapshot().locomotion, 'walking');
    assert.equal(surfaceAt(f.player.getPose().position), 'sand');
  } finally { f.dispose(); }
});

test('F123 player walks the haul ramp up to bench 1', () => {
  const f = quarryWorld({ x: 848, y: .935, z: -33 });
  try {
    for (let i = 0; i < 360; i++) f.step({ moveUp: true });
    const pose = f.player.getPose().position;
    assert.ok(pose.z < -47, 'reached landing z=' + pose.z);
    assert.ok(pose.y > 2.4, 'bench height y=' + pose.y);
  } finally { f.dispose(); }
});
