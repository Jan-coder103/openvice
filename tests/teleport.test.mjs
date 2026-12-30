import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloudTransition, resolveTeleportPoint } from '../src/gameplay/teleport.ts';
import { projectToMinimap, unprojectFromIslandMap } from '../src/ui/minimap.ts';
import { ISLAND_BOUNDS, isInsideBuildingSolid, surfaceAt } from '../src/world/island.ts';
import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';

test('F146 map click coordinates round-trip through the island map', () => {
  for (const point of [{ x: 0, z: 0 }, { x: 254, z: 30.4 }, { x: 1100, z: -320 }]) {
    const back = unprojectFromIslandMap(projectToMinimap(point, ISLAND_BOUNDS), ISLAND_BOUNDS);
    assert.ok(Math.abs(back.x - point.x) < 1e-9 && Math.abs(back.z - point.z) < 1e-9);
  }
});

test('F146 safe landing nudges water and building clicks onto dry clear ground', () => {
  const penalty = point => surfaceAt(point) === 'water'
    || isInsideBuildingSolid(point, .45) ? null : 0;
  // Open water south of the island resolves to the nearest shore.
  const shore = resolveTeleportPoint({ x: 240, z: 90 }, penalty);
  assert.ok(shore && surfaceAt(shore) !== 'water');
  assert.ok(Math.hypot(shore.x - 240, shore.z - 90) < 90);
  // A safe click stays exactly where the player clicked.
  const safe = { x: 254, z: 30.4 };
  if (penalty(safe) === 0) assert.deepEqual(resolveTeleportPoint(safe, penalty), safe);
  // Nothing acceptable anywhere: null, never a guessed landing.
  assert.equal(resolveTeleportPoint({ x: 0, z: 0 }, () => null), null);
  assert.equal(resolveTeleportPoint({ x: NaN, z: 0 }, penalty), null);
});

test('F146 nearby road beats grass, distant road does not beat nearby ground', () => {
  const nearRoad = resolveTeleportPoint({ x: 0, z: 0 },
    point => Math.abs(point.x - 3) < .6 ? 0 : 10);
  assert.ok(Math.abs(nearRoad.x - 3) < 2.5);
  const farRoad = resolveTeleportPoint({ x: 0, z: 0 },
    point => Math.abs(point.x - 60) < .6 ? 0 : 10);
  assert.ok(Math.hypot(farRoad.x, farRoad.z) < 12);
});

test('F146 clouds fully cover before teleport and retract only after release', () => {
  const transition = createCloudTransition(550, 550);
  assert.equal(transition.phase(), 'idle');
  assert.equal(transition.begin(1000), true);
  assert.equal(transition.begin(1100), false); // no double-trigger
  assert.equal(transition.tick(1400), 'covering');
  assert.ok(transition.cover(1400) > 0 && transition.cover(1400) < 1);
  assert.equal(transition.release(1400), false); // not covered yet
  assert.equal(transition.tick(1550), 'covered');
  assert.equal(transition.cover(1550), 1);
  // Covered holds while streaming needs it, however long that takes.
  assert.equal(transition.tick(20000), 'covered');
  assert.equal(transition.release(20000), true);
  assert.equal(transition.tick(20275), 'retracting');
  assert.ok(transition.cover(20275) > 0 && transition.cover(20275) < 1);
  assert.equal(transition.tick(20550), 'idle');
  assert.equal(transition.cover(20550), 0);
});

test('F146 vehicle teleport arrives stationary with no interpolation streak', async () => {
  await initializePhysicsDependency();
  const physics = createPhysicsSimulation(1 / 60);
  try {
    const body = physics.createDrivingBody({ position: { x: 0, y: .8, z: 0 },
      halfExtents: { x: .8, y: .8, z: 1.9 }, yaw: 0, mass: 1700 });
    physics.setDrivingVelocity(body, { vx: 12, vz: -8, yawRate: 1.5 });
    physics.step();
    physics.teleportDriving(body, { x: 500, y: .8, z: -300 }, Math.PI / 2);
    assert.deepEqual(physics.getDrivingVelocity(body), { vx: 0, vz: 0, yawRate: 0 });
    for (const alpha of [0, .5, 1]) {
      const pose = physics.getPose(body, alpha);
      assert.ok(Math.abs(pose.position.x - 500) < 1e-6, `alpha ${alpha}`);
      assert.ok(Math.abs(pose.position.z + 300) < 1e-6, `alpha ${alpha}`);
    }
    const yaw = 2 * Math.atan2(physics.getPose(body).rotation.y, physics.getPose(body).rotation.w);
    assert.ok(Math.abs(yaw - Math.PI / 2) < 1e-6);
    // Own chassis does not block its own landing validation.
    assert.equal(physics.isRoadSpawnClear({ x: 500, y: .8, z: -300 },
      { x: .8, y: .8, z: 1.9 }, Math.PI / 2, body), true);
  } finally { physics.dispose(); }
});
