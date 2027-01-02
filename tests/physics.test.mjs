import assert from 'node:assert/strict';
import test from 'node:test';
import { createFixedStepClock, PHYSICS_STEP_SECONDS } from '../src/core/index.ts';
import { initializePhysicsDependency, createPhysicsSimulation } from '../src/physics/index.ts';

await initializePhysicsDependency();
const box = (y = 8) => ({ kind: 'dynamic', position: { x: 0, y, z: 0 }, halfExtents: { x: 1.5, y: 1.5, z: 1.5 } });
const floor = { kind: 'fixed', position: { x: 0, y: -0.5, z: 0 }, halfExtents: { x: 40, y: 0.5, z: 40 } };

test('30/60 rendered FPS produce identical falling, moving and colliding body trajectories', () => {
  const run = fps => {
    const simulation = createPhysicsSimulation(PHYSICS_STEP_SECONDS);
    try {
      simulation.createCuboid(floor);
      const body = simulation.createCuboid({ ...box(), velocity: { x: 2, y: 0, z: 1 } });
      const clock = createFixedStepClock(() => simulation.step());
      const poses = [];
      clock.advance(0);
      for (let frame = 1; frame <= fps * 3; frame += 1) {
        clock.advance(frame * 1000 / fps);
        if (frame % (fps / 2) === 0) poses.push(simulation.getPose(body));
      }
      assert.equal(simulation.getSnapshot().steps, 180);
      assert.ok(Math.abs(simulation.getPose(body).position.y - 1.5) < 0.03);
      assert.ok(poses[0].position.x > 0.9);
      assert.ok(poses[0].position.y < 7);
      return poses;
    } finally { simulation.dispose(); }
  };
  assert.deepEqual(run(30), run(60));
});

test('fixed clock bounds hitch work, retains debt and drains it without changing steps', () => {
  let count = 0;
  const clock = createFixedStepClock(() => { count += 1; });
  assert.deepEqual(clock.advance(400), { steps: 0, alpha: 0, backlogSeconds: 0 });
  let result = clock.advance(1400);
  assert.equal(result.steps, 8);
  assert.ok(result.backlogSeconds > 0.8);
  assert.equal(result.alpha, 1);
  while (result.backlogSeconds > 1e-10) result = clock.advance(1400);
  assert.equal(count, 60);
  assert.throws(() => clock.advance(NaN), /finite/);
  assert.throws(() => clock.advance(1300), /monotonic/);
  assert.equal(clock.advance(1400).steps, 0);
});

test('interpolation uses previous/current poses and does not mutate simulation', () => {
  const simulation = createPhysicsSimulation(PHYSICS_STEP_SECONDS);
  try {
    const body = simulation.createCuboid(box());
    const initial = simulation.getPose(body);
    simulation.step();
    const current = simulation.getPose(body);
    assert.deepEqual(simulation.getPose(body, 0), initial);
    assert.ok(current.position.y < initial.position.y);
    assert.equal(simulation.getPose(body, 0.5).position.y, (initial.position.y + current.position.y) / 2);
    const pose = simulation.getPose(body);
    pose.position.y = -999;
    assert.deepEqual(simulation.getPose(body), current);
    assert.throws(() => simulation.getPose(body, 2), /fraction/);
    assert.throws(() => simulation.getPose(body, NaN), /fraction/);
  } finally { simulation.dispose(); }
});

test('body removal releases attached colliders and rejects stale or foreign identities', () => {
  const simulation = createPhysicsSimulation(PHYSICS_STEP_SECONDS);
  const other = createPhysicsSimulation(PHYSICS_STEP_SECONDS);
  try {
    const id = simulation.createCuboid(box());
    const foreign = other.createCuboid(box());
    assert.throws(() => simulation.getPose(foreign), /Unknown/);
    assert.throws(() => simulation.removeBody({ id: id.id }), /Unknown/);
    simulation.removeBody(id);
    assert.deepEqual(simulation.getSnapshot(), { bodies: 0, colliders: 0, characters: 0, steps: 0, disposed: false });
    simulation.createCuboid(box());
    assert.throws(() => simulation.getPose(id), /Unknown/);
    assert.throws(() => simulation.removeBody(id), /Unknown/);
    simulation.dispose();
    simulation.dispose();
    assert.deepEqual(simulation.getSnapshot(), { bodies: 0, colliders: 0, characters: 0, steps: 0, disposed: true });
    assert.throws(() => simulation.step(), /disposed/);
    assert.throws(() => simulation.createCuboid(box()), /disposed/);
    assert.throws(() => simulation.getPose(id), /disposed/);
    assert.equal(other.getSnapshot().bodies, 1);
  } finally { simulation.dispose(); other.dispose(); }
});

test('invalid physics configuration does not allocate bodies or colliders', () => {
  for (const timestep of [0, -1, NaN, Infinity]) assert.throws(() => createPhysicsSimulation(timestep), /timestep/);
  const simulation = createPhysicsSimulation(PHYSICS_STEP_SECONDS);
  try {
    assert.throws(() => simulation.createCuboid({ ...box(), halfExtents: { x: 0, y: 1, z: 1 } }), /positive/);
    assert.throws(() => simulation.createCuboid({ ...box(), position: { x: 0, y: NaN, z: 0 } }), /vector/);
    assert.throws(() => simulation.createCuboid({ ...box(), kind: 'unknown' }), /kind/);
    assert.equal(simulation.getSnapshot().bodies, 0);
    assert.equal(simulation.getSnapshot().colliders, 0);
  } finally { simulation.dispose(); }
});

test('fixed shapes keep their exact sampled poses and direct step counts match the full snapshot', () => {
  const simulation = createPhysicsSimulation(PHYSICS_STEP_SECONDS);
  try {
    const fixed = simulation.createCuboid(floor);
    const tile = simulation.createStaticTriangleMesh({
      vertices: Float32Array.of(100, 0, 0, 101, 0, 0, 100, 0, 1),
      indices: Uint32Array.of(0, 2, 1),
    });
    const dynamic = simulation.createCuboid(box());
    const fixedPoses = [fixed, tile].map(body => simulation.getPose(body));
    assert.equal(simulation.getStepCount(), 0);
    for (let step = 1; step <= 60; step++) {
      simulation.step();
      assert.equal(simulation.getStepCount(), step);
      assert.equal(simulation.getStepCount(), simulation.getSnapshot().steps);
      for (const alpha of [0, .33, .8, 1])
        assert.deepEqual([fixed, tile].map(body => simulation.getPose(body, alpha)), fixedPoses);
    }
    assert.ok(simulation.getPose(dynamic).position.y < 8);
    simulation.removeBody(tile);
    simulation.step();
    assert.throws(() => simulation.getPose(tile), /Unknown/);
    simulation.dispose();
    assert.equal(simulation.getStepCount(), 61);
    assert.equal(simulation.getSnapshot().steps, 61);
  } finally { simulation.dispose(); }
});

test('F147 query refresh exposes far colliders without advancing simulation', () => {
  const simulation = createPhysicsSimulation(PHYSICS_STEP_SECONDS);
  try {
    const half = { x: .35, y: .9, z: .35 };
    simulation.createCuboid({ kind: 'fixed', position: { x: 100, y: -.5, z: 0 },
      halfExtents: { x: 5, y: .5, z: 5 } });
    const falling = simulation.createCuboid({ ...box(10), velocity: { x: 3, y: -2, z: 0 } });
    // Rapier's query BVH is stale until a step: the far landing is invisible.
    assert.equal(simulation.findCharacterStand({ x: 100, z: 0 }, half, undefined, false, 0), null);
    simulation.refreshSceneQueries();
    const stand = simulation.findCharacterStand({ x: 100, z: 0 }, half, undefined, false, 0);
    assert.ok(Math.abs(stand.y - .935) < 1e-6, 'stand on refreshed support: ' + stand.y);
    assert.equal(simulation.isCharacterClear(stand, half), true);
    assert.equal(simulation.getStepCount(), 0, 'no gameplay clock debt');
    assert.deepEqual(simulation.getPose(falling).position, { x: 0, y: 10, z: 0 },
      'dynamic body did not move');
  } finally { simulation.dispose(); }
});

test('F149 review: teleport kinematic hull commits before query/serialization, without a physics step', () => {
  const sim = createPhysicsSimulation(PHYSICS_STEP_SECONDS);
  try {
    const half = { x: .5, y: .3, z: 1.2 };
    const hull = sim.createKinematicBody({ x: 0, y: .15, z: 0 }, half, 0);
    sim.moveKinematicBody(hull, { x: 2, y: .15, z: 0 }, 0);
    sim.teleportKinematicBody(hull, { x: 40, y: .15, z: 5 }, Math.PI / 2);
    assert.equal(sim.getPose(hull).position.x, 40);
    assert.equal(sim.getPose(hull, 0).position.x, 40, 'no interpolation from old berth');
    sim.refreshSceneQueries();
    assert.equal(sim.getStepCount(), 0);
    assert.equal(sim.getPose(hull).position.x, 40);
    assert.equal(sim.canReachBody({ x: 40, y: .15, z: 7 }, { x: 40, y: .15, z: 5 }, hull), true);
    sim.step();
    assert.equal(sim.getPose(hull).position.x, 40, 'no stale pending drive target');
  } finally { sim.dispose(); }
});
