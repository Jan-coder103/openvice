import assert from 'node:assert/strict';
import test from 'node:test';
import { createWalkingController, SPRINT_SPEED, WALK_SPEED } from '../src/player/index.ts';
import { createFixedStepClock, PHYSICS_STEP_SECONDS as dt } from '../src/core/index.ts';
import { initializePhysicsDependency, createPhysicsSimulation } from '../src/physics/index.ts';
await initializePhysicsDependency();
const neutral = { moveUp: false, moveDown: false, moveLeft: false, moveRight: false };
const basis = { right: { x: 1, z: 0 }, up: { x: 0, z: -1 } };
function fixture(obstacles = [], spawn = { x: 0, y: 0.92, z: 0 }) {
  const physics = createPhysicsSimulation(dt);
  physics.createCuboid({ kind: 'fixed', position: { x: 0, y: -0.5, z: 0 }, halfExtents: { x: 40, y: 0.5, z: 40 } });
  for (const box of obstacles) physics.createCuboid({ kind: 'fixed', ...box });
  const player = createWalkingController(physics, basis, dt, spawn);
  return { physics, player, step(actions = neutral) { player.step(actions); physics.step(); },
    dispose() { player.dispose(); physics.dispose(); } };
}

test('walking cardinal directions, opposing actions, diagonal normalization and release', () => {
  for (const [actions, expected] of [
    [{ moveRight: true }, [4, 0]], [{ moveLeft: true }, [-4, 0]],
    [{ moveUp: true }, [0, -4]], [{ moveDown: true }, [0, 4]],
    [{ moveRight: true, moveUp: true }, [4 / Math.SQRT2, -4 / Math.SQRT2]],
    [{ moveRight: true, moveLeft: true, moveUp: true, moveDown: true }, [0, 0]],
  ]) {
    const f = fixture();
    try {
      for (let i = 0; i < 60; i++) f.step({ ...neutral, ...actions });
      const p = f.player.getPose().position;
      assert.ok(Math.abs(p.x - expected[0]) < 0.01, JSON.stringify({ actions, p, expected }));
      assert.ok(Math.abs(p.z - expected[1]) < 0.01);
      assert.ok(Math.abs(p.y - 0.9) < 0.015, JSON.stringify({ actions, p }));
      
      for (let i = 0; i < 30; i++) f.step();
      const stopped = f.player.getPose().position;
      assert.ok(Math.hypot(stopped.x - p.x, stopped.z - p.z) < 0.001);
    } finally { f.dispose(); }
  }
  assert.equal(WALK_SPEED, 4);
});

test('character blocks at a wall, slides along it and never tunnels through thin obstacles', () => {
  const f = fixture([{ position: { x: 2, y: 1.5, z: 0 }, halfExtents: { x: 0.05, y: 1.5, z: 10 } }]);
  try {
    for (let i = 0; i < 120; i++) f.step({ ...neutral, moveRight: true, moveUp: true });
    const p = f.player.getPose().position;
    assert.ok(p.x > 1.5 && p.x < 1.61, JSON.stringify(p));
    assert.ok(p.z < -5, JSON.stringify(p));
    // Collision correction also covers a large single-step request.
    const body = f.physics.createCharacter({ x: 0, y: 1, z: 3 }, { x: 0.35, y: 0.9, z: 0.35 });
    f.physics.step();
    f.physics.setCharacterVelocity(body, { x: 1200, z: 0 });
    f.physics.step();
    assert.ok(f.physics.getPose(body).position.x < 1.61);
    f.physics.removeBody(body);
  } finally { f.dispose(); }
});

test('30/60 render FPS yield identical walking/contact trajectories and interpolation', () => {
  const run = fps => {
    const f = fixture([{ position: { x: 2, y: 1.5, z: 0 }, halfExtents: { x: 0.1, y: 1.5, z: 10 } }]);
    try {
      const clock = createFixedStepClock(() => f.step({ ...neutral, moveRight: true, moveUp: true }));
      clock.advance(0);
      const poses = [];
      for (let frame = 1; frame <= fps * 3; frame++) {
        const timing = clock.advance(frame * 1000 / fps);
        if (frame % (fps / 2) === 0) poses.push({ current: f.player.getPose(), rendered: f.player.getPose(timing.alpha) });
      }
      assert.equal(f.physics.getSnapshot().steps, 180);
      return poses;
    } finally { f.dispose(); }
  };
  assert.deepEqual(run(30), run(60));
});

test('falling character settles under gravity and controller resources are removed', () => {
  const f = fixture([], { x: 0, y: 4, z: 0 });
  for (let i = 0; i < 120; i++) f.step();
  assert.ok(Math.abs(f.player.getPose().position.y - 0.9) < 0.015);
  assert.equal(f.physics.getSnapshot().characters, 1);
  f.player.dispose();
  f.player.dispose();
  assert.equal(f.physics.getSnapshot().characters, 0);
  assert.equal(f.physics.getSnapshot().bodies, 1);
  assert.equal(f.physics.getSnapshot().colliders, 1);
  assert.throws(() => f.player.step(neutral), /disposed/);
  assert.throws(() => f.player.getPose(), /disposed/);
  f.physics.dispose();
});

test('walking rejects invalid tuning/basis before allocation and physics rejects noncharacters', () => {
  const physics = createPhysicsSimulation(dt);
  try {
    assert.throws(() => createWalkingController(physics, basis, NaN, { x: 0, y: 1, z: 0 }), /timestep/);
    assert.throws(() => createWalkingController(physics, { right: { x: 1, z: 0 }, up: { x: 1, z: 0 } }, dt, { x: 0, y: 1, z: 0 }), /directions/);
    assert.throws(() => physics.createCharacter({ x: 0, y: 1, z: 0 }, { x: -1, y: 0.9, z: 0.35 }), /Invalid/);
    assert.equal(physics.getSnapshot().bodies, 0);
    const body = physics.createCuboid({ kind: 'fixed', position: { x: 0, y: 0, z: 0 }, halfExtents: { x: 1, y: 1, z: 1 } });
    assert.throws(() => physics.setCharacterVelocity(body, { x: 0, z: 0 }), /not a character/);
    const character = physics.createCharacter({ x: 5, y: 1, z: 0 }, { x: 0.35, y: 0.9, z: 0.35 });
    assert.throws(() => physics.setCharacterVelocity(character, { x: NaN, z: 0 }), /velocity/);
    physics.removeBody(character);
    assert.equal(physics.getSnapshot().characters, 0);
    assert.throws(() => physics.setCharacterVelocity(character, { x: 0, z: 0 }), /Unknown/);
  } finally { physics.dispose(); }
});

test('desired movement is exactly normalized in the supplied screen basis', () => {
  const moves = [];
  const physics = { createCharacter: () => ({ id: 1 }), removeBody: () => {},
    getPose: () => { throw new Error('not needed'); },
    setCharacterVelocity: (_body, movement) => { moves.push(movement); } };
  const q = Math.SQRT1_2;
  const player = createWalkingController(physics, { right: { x: q, z: -q }, up: { x: -q, z: -q } }, dt, { x: 0, y: 1, z: 0 });
  try {
    player.step({ ...neutral, moveUp: true });
    assert.ok(moves[0].x < 0 && moves[0].z < 0);
    player.step({ ...neutral, moveUp: true, moveRight: true });
    assert.ok(Math.abs(moves[1].x) < 1e-12);
    assert.ok(Math.abs(Math.hypot(moves[1].x, moves[1].z) - WALK_SPEED) < 1e-12);
    player.step({ ...neutral, moveUp: true, moveDown: true });
    assert.equal(moves[2].x, 0);
    assert.ok(Math.abs(moves[2].z) === 0);
  } finally { player.dispose(); }
});

test('enclosing walls retain the walking body on land during sustained input', () => {
  const walls = [
    { position: { x: 3, y: 1.5, z: 0 }, halfExtents: { x: 0.5, y: 1.5, z: 3.5 } },
    { position: { x: -3, y: 1.5, z: 0 }, halfExtents: { x: 0.5, y: 1.5, z: 3.5 } },
    { position: { x: 0, y: 1.5, z: 3 }, halfExtents: { x: 2.5, y: 1.5, z: 0.5 } },
    { position: { x: 0, y: 1.5, z: -3 }, halfExtents: { x: 2.5, y: 1.5, z: 0.5 } },
  ];
  for (const actions of [{ moveUp: true, moveRight: true }, { moveDown: true, moveLeft: true }]) {
    const f = fixture(walls);
    try {
      for (let i = 0; i < 600; i++) f.step({ ...neutral, ...actions });
      const p = f.player.getPose().position;
      assert.ok(Math.abs(p.x) < 2.17 && Math.abs(p.z) < 2.17);
      assert.ok(p.y > 0.88 && p.y < 0.92);
    } finally { f.dispose(); }
  }
});

test('sprint is faster while held, normalizes diagonals and releases to walk speed', () => {
  const f = fixture();
  try {
    const start = f.player.getPose().position;
    for (let frame = 0; frame < 60; frame++) f.step({ ...neutral, moveUp: true, moveRight: true, sprint: true });
    const sprint = f.player.getPose().position;
    for (let frame = 0; frame < 60; frame++) f.step({ ...neutral, moveUp: true, moveRight: true });
    const walk = f.player.getPose().position;
    assert.ok(Math.abs(Math.hypot(sprint.x - start.x, sprint.z - start.z) - SPRINT_SPEED) < .02);
    assert.ok(Math.abs(Math.hypot(walk.x - sprint.x, walk.z - sprint.z) - WALK_SPEED) < .02);
    assert.equal(f.physics.getSnapshot().characters, 1);
    assert.equal(f.physics.getSnapshot().colliders, 2);
  } finally { f.dispose(); }
});

test('curb lift steps the figure onto a raised sidewalk and back down', async () => {
  const { CURB_HEIGHT, SIDEWALK_TOP_Y, footHeightAt, approachCurbLift } =
    await import('../src/world/island.ts');
  assert.ok(Math.abs(SIDEWALK_TOP_Y - .172) < 1e-12);
  assert.equal(approachCurbLift(0, CURB_HEIGHT, 1 / 60), 1.75 / 60);
  assert.equal(approachCurbLift(.01, 0, 1), 0);
  const physics = createPhysicsSimulation(dt);
  try {
    physics.createCuboid({ kind: 'fixed', position: { x: 0, y: -.5, z: 0 },
      halfExtents: { x: 40, y: .5, z: 40 } });
    // Sidewalk for x > 2, carriageway before it.
    const curbHeightAt = p => p.x > 2 ? CURB_HEIGHT : 0;
    assert.ok(Math.abs(footHeightAt({ x: 0, z: 11.8 }) - SIDEWALK_TOP_Y) < 1e-12, 'boulevard sidewalk');
    assert.equal(footHeightAt({ x: 0, z: 0 }), .032, 'carriageway');
    const player = createWalkingController(physics, basis, dt, { x: 0, y: .92, z: 0 },
      { curbHeightAt, isWater: () => false, isShore: () => false, isReady: () => true });
    const heights = [];
    for (let i = 0; i < 90; i++) {
      player.step({ ...neutral, moveRight: true }); physics.step();
      heights.push(player.getPose().position.y);
    }
    const onSidewalk = player.getPose().position;
    assert.ok(onSidewalk.x > 4, JSON.stringify(onSidewalk));
    // Feet (center - half + pavement offset) rest on the .172 sidewalk top.
    assert.ok(Math.abs(onSidewalk.y - .9 + .032 - SIDEWALK_TOP_Y) < .01,
      JSON.stringify(onSidewalk));
    assert.equal(player.getSnapshot().curbLift, CURB_HEIGHT);
    // The rise is a step over several frames, never a single-frame pop.
    const rises = heights.slice(1).map((y, i) => y - heights[i]);
    assert.ok(Math.max(...rises) < .05, `max rise ${Math.max(...rises)}`);
    for (let i = 0; i < 120; i++) {
      player.step({ ...neutral, moveLeft: true }); physics.step();
    }
    const back = player.getPose().position;
    assert.ok(back.x < 0 && Math.abs(back.y - .9) < .015, JSON.stringify(back));
    assert.equal(player.getSnapshot().curbLift, 0);
    player.dispose();
    // Spawning on a sidewalk starts at sidewalk height immediately.
    const spawned = createWalkingController(physics, basis, dt, { x: 5, y: .92, z: 0 },
      { curbHeightAt, isWater: () => false, isShore: () => false, isReady: () => true });
    assert.ok(Math.abs(spawned.getPose().position.y - (.92 + CURB_HEIGHT)) < 1e-6);
    spawned.dispose();
  } finally { physics.dispose(); }
});

test('descending a ramp below grade follows the floor instead of walking on air', () => {
  // Regression: supportY only refreshed on <1 cm/step height change, so on
  // the quarry haul road the curb clamp held the capsule at the old level.
  const pos = { x: 0, y: .92, z: 0 };
  const floorY = x => .92 - Math.max(0, x) * .3;
  const physics = {
    createCharacter: () => ({}),
    setCharacterVelocity: (body, v) => { pos.x += v.x * dt; pos.y = Math.max(floorY(pos.x), pos.y - .05); },
    getPose: () => ({ position: { ...pos }, rotation: { x: 0, y: 0, z: 0, w: 1 } }),
    removeBody: () => {},
    setCharacterSwimming: () => {},
    findCharacterStand: () => null,
    shiftCharacter: (body, dy) => { pos.y += dy; },
  };
  const player = createWalkingController(physics, basis, dt, { ...pos },
    { curbHeightAt: () => 0, isWater: () => false, isShore: () => false, isReady: () => true });
  for (let i = 0; i < 180; i++) player.step({ ...neutral, moveRight: true });
  const end = player.getPose().position;
  assert.ok(end.x > 10, JSON.stringify(end));
  assert.ok(Math.abs(end.y - floorY(end.x)) < .05,
    `capsule ${end.y} should rest on ramp floor ${floorY(end.x)}`);
  player.dispose();
});
