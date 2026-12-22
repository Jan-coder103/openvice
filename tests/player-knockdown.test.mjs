import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlayerKnockdown, PLAYER_KNOCKDOWN_THRESHOLD,
  PLAYER_FALL_SECONDS, PLAYER_DOWN_SECONDS, PLAYER_GET_UP_SECONDS } from '../src/player/knockdown.ts';
import { initializePhysicsDependency, createPhysicsSimulation } from '../src/physics/index.ts';

const assertReaction = (snap, stage, progress) => {
  assert.equal(snap.reaction.stage, stage);
  assert.ok(Math.abs(snap.reaction.progress - progress) < 1e-9,
    `${snap.reaction.stage} ${snap.reaction.progress} != ${stage} ${progress}`);
};

test('player knockdown triggers only above 2.8 m/s and faces the vehicle', () => {
  const knockdown = createPlayerKnockdown();
  assert.equal(PLAYER_KNOCKDOWN_THRESHOLD, 2.8);
  assert.equal(knockdown.trigger({ speed: 2.8, away: { x: 1, z: 0 } }), false);
  assert.equal(knockdown.trigger({ speed: NaN, away: { x: 1, z: 0 } }), false);
  assert.equal(knockdown.active(), false);
  assert.equal(knockdown.trigger({ speed: 5, away: { x: 3, z: 4 } }), true);
  const down = knockdown.snapshot();
  assert.deepEqual(down.away, { x: .6, z: .8 });
  assert.ok(Math.abs(down.yaw - Math.atan2(-.6, -.8)) < 1e-12);
  assertReaction(down, 'fall', 0);
  assert.equal(down.prone, false);
  // A second hit while down does not restart the fall.
  assert.equal(knockdown.trigger({ speed: 9, away: { x: -1, z: 0 } }), false);
  assert.deepEqual(knockdown.snapshot().away, { x: .6, z: .8 });
});

test('player knockdown runs fall, down and get-up on resident timings', () => {
  assert.deepEqual([PLAYER_FALL_SECONDS, PLAYER_DOWN_SECONDS, PLAYER_GET_UP_SECONDS], [.42, .33, .66]);
  const knockdown = createPlayerKnockdown();
  knockdown.trigger({ speed: 4, away: { x: 0, z: 1 } });
  let snap = knockdown.step(PLAYER_FALL_SECONDS / 2);
  assertReaction(snap, 'fall', .5);
  assert.equal(snap.prone, true, 'low capsule from mid-fall');
  snap = knockdown.step(PLAYER_FALL_SECONDS / 2 + PLAYER_DOWN_SECONDS / 2);
  assertReaction(snap, 'fall', 1);
  assert.equal(snap.prone, true);
  snap = knockdown.step(PLAYER_DOWN_SECONDS / 2 + PLAYER_GET_UP_SECONDS / 2);
  assertReaction(snap, 'get-up', .5);
  assert.equal(snap.prone, true, 'low capsule through get-up');
  snap = knockdown.step(PLAYER_GET_UP_SECONDS / 2);
  assert.equal(snap.active, false);
  assert.equal(snap.reaction, undefined);
  assert.equal(snap.prone, false);
});

test('player knockdown holds near upright until standing is clear', () => {
  const knockdown = createPlayerKnockdown();
  knockdown.trigger({ speed: 4, away: { x: 1, z: 0 } });
  const total = PLAYER_FALL_SECONDS + PLAYER_DOWN_SECONDS + PLAYER_GET_UP_SECONDS;
  let snap = knockdown.step(total, () => false);
  assert.equal(snap.active, true);
  assert.equal(snap.reaction.stage, 'get-up');
  assert.ok(Math.abs(snap.reaction.progress - .85) < 1e-9);
  assert.equal(snap.prone, true);
  snap = knockdown.step(1, () => false);
  assert.ok(Math.abs(snap.reaction.progress - .85) < 1e-9);
  snap = knockdown.step(PLAYER_GET_UP_SECONDS, () => true);
  assert.equal(snap.active, false);
  knockdown.trigger({ speed: 4, away: { x: 1, z: 0 } });
  knockdown.reset();
  assert.equal(knockdown.active(), false);
  assert.throws(() => { knockdown.trigger({ speed: 4, away: { x: 1, z: 0 } }); knockdown.step(-1); },
    /timestep/);
});

await initializePhysicsDependency();

test('prone capsule keeps its bottom fixed and refuses to stand into an obstacle', () => {
  const sim = createPhysicsSimulation(1 / 60);
  try {
    sim.createCuboid({ kind: 'fixed', position: { x: 0, y: -.5, z: 0 }, halfExtents: { x: 9, y: .5, z: 9 } });
    const actor = sim.createCharacter({ x: 0, y: .935, z: 0 }, { x: .35, y: .9, z: .35 });
    for (let i = 0; i < 30; i++) sim.step();
    const standing = sim.getPose(actor).position.y;
    assert.ok(Math.abs(standing - .9) < .02, `standing ${standing}`);
    assert.equal(sim.setCharacterProne(actor, true), true);
    assert.equal(sim.setCharacterProne(actor, true), true, 'idempotent');
    const prone = sim.getPose(actor).position.y;
    assert.ok(Math.abs((standing - .9) - (prone - .43)) < 1e-6, `bottom fixed ${standing} -> ${prone}`);
    assert.equal(sim.canCharacterStand(actor), true);
    const overhead = sim.createCuboid({ kind: 'fixed', position: { x: 0, y: 1.6, z: 0 },
      halfExtents: { x: 2, y: .3, z: 2 } });
    sim.step(); // publish the new collider to the query pipeline
    assert.equal(sim.canCharacterStand(actor), false);
    assert.equal(sim.setCharacterProne(actor, false), false, 'blocked stand keeps the low capsule');
    assert.ok(Math.abs(sim.getPose(actor).position.y - prone) < .02);
    sim.removeBody(overhead);
    sim.step();
    assert.equal(sim.setCharacterProne(actor, false), true);
    assert.ok(Math.abs(sim.getPose(actor).position.y - standing - .04) < .02);
    // A blocker touching the prone capsule: standing shifts away from it.
    assert.equal(sim.setCharacterProne(actor, true), true);
    const blocker = sim.createCuboid({ kind: 'fixed', position: { x: 0, y: .75, z: 1.2 },
      halfExtents: { x: .85, y: .7, z: .85 } });
    sim.step();
    assert.equal(sim.canCharacterStand(actor, { x: 0, z: -1 }), true);
    assert.equal(sim.setCharacterProne(actor, false, { x: 0, z: -1 }), true);
    assert.ok(sim.getPose(actor).position.z < -.1, 'shifted clear of the blocker');
    sim.removeBody(blocker);
    const box = sim.createCuboid({ kind: 'fixed', position: { x: 4, y: 1, z: 0 },
      halfExtents: { x: .5, y: .5, z: .5 } });
    assert.throws(() => sim.setCharacterProne(box, true), /not a character/);
    assert.throws(() => sim.canCharacterStand(box), /not a character/);
  } finally { sim.dispose(); }
});

test('a real road impact above the threshold knocks the player down away from the car', () => {
  const sim = createPhysicsSimulation(1 / 60);
  try {
    sim.createCuboid({ kind: 'fixed', position: { x: 0, y: -.5, z: 0 }, halfExtents: { x: 9, y: .5, z: 9 } });
    const actor = sim.createCharacter({ x: 0, y: .935, z: 2 }, { x: .35, y: .9, z: .35 });
    const car = sim.createDrivingBody({ position: { x: 0, y: .75, z: -3 },
      halfExtents: { x: .85, y: .7, z: 1.75 }, yaw: 0, mass: 1750 });
    const knockdown = createPlayerKnockdown();
    let impact = { speed: 0, away: { x: 0, z: 0 } };
    for (let i = 0; i < 80 && !knockdown.active(); i++) {
      sim.setDrivingVelocity(car, { vx: 0, vz: 7, yawRate: 0 });
      sim.setCharacterVelocity(actor, { x: 0, z: 0 });
      sim.step();
      impact = sim.getWalkerRoadImpact(actor);
      knockdown.trigger(impact);
    }
    assert.ok(knockdown.active(), `impact ${JSON.stringify(impact)}`);
    assert.ok(impact.speed > PLAYER_KNOCKDOWN_THRESHOLD);
    assert.ok(impact.away.z > .9, `away from the car ${JSON.stringify(impact.away)}`);
  } finally { sim.dispose(); }
});
