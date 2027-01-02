import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adoptedReleaseDue, TAKEOVER_MAX_ADOPTED, takeoverEligible,
} from '../src/traffic/takeover.ts';
import { createCity, createCityHistory, cityTilesPerSide }
  from '../src/editor/city.ts';
import { planRoads } from '../src/editor/city-road-network.ts';
import { createCityTraffic } from '../src/editor/city-traffic.ts';
import {
  createPhysicsSimulation, initializePhysicsDependency,
} from '../src/physics/index.ts';

// F149 chunk 3a: one takeover policy for original residency and city
// traffic. Original rule: ordinary variants 0-2 only, stopped, in
// entry reach; service variants (garbage/bus/ambulance/bicycle) and
// the police cruiser (not traffic) are never takeover targets.
const base = { variant: 0, speed: 0, yawRate: 0, distance: 2,
  heightDelta: .4, reachable: true };

test('F149 takeover eligibility mirrors the original rule', () => {
  assert.equal(TAKEOVER_MAX_ADOPTED, 6);
  for (const variant of [0, 1, 2])
    assert.equal(takeoverEligible({ ...base, variant }), true);
  for (const variant of [3, 4, 5, 6])
    assert.equal(takeoverEligible({ ...base, variant }), false,
      `service variant ${variant} refused`);
  // Stopped gate: speed .35 / yawRate .2 inclusive, beyond refused.
  assert.equal(takeoverEligible({ ...base, speed: .35 }), true);
  assert.equal(takeoverEligible({ ...base, speed: .36 }), false);
  assert.equal(takeoverEligible({ ...base, yawRate: .2 }), true);
  assert.equal(takeoverEligible({ ...base, yawRate: .21 }), false);
  // Entry radius is strict (< 3.4), height delta capped, reach ray.
  assert.equal(takeoverEligible({ ...base, distance: 3.39 }), true);
  assert.equal(takeoverEligible({ ...base, distance: 3.4 }), false);
  assert.equal(takeoverEligible({ ...base, heightDelta: 1.15 }), true);
  assert.equal(takeoverEligible({ ...base, heightDelta: -1.16 }), false);
  assert.equal(takeoverEligible({ ...base, reachable: false }), false);
  assert.equal(takeoverEligible({ ...base, distance: NaN }), false);
  // Taxi: explicit, empty, unreserved only.
  const taxi = { explicit: false, hasPassenger: false, reserved: false };
  assert.equal(takeoverEligible({ ...base, taxi }), false);
  assert.equal(takeoverEligible({ ...base,
    taxi: { ...taxi, explicit: true } }), true);
  assert.equal(takeoverEligible({ ...base,
    taxi: { explicit: true, hasPassenger: true, reserved: false } }), false);
  assert.equal(takeoverEligible({ ...base,
    taxi: { explicit: true, hasPassenger: false, reserved: true } }), false);
});

test('F149 adopted release: far and unseen, never occupied', () => {
  assert.equal(adoptedReleaseDue(
    { distance: 76, inView: false, occupied: false }), true);
  assert.equal(adoptedReleaseDue(
    { distance: 75, inView: false, occupied: false }), false);
  assert.equal(adoptedReleaseDue(
    { distance: 200, inView: true, occupied: false }), false);
  assert.equal(adoptedReleaseDue(
    { distance: 200, inView: false, occupied: true }), false);
});

test('F149 city traffic takeOver transfers identity once, no duplicate', () => {
  const doc = createCity(512, 'Takeover', 42, 'city-takeover');
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tx++)
      doc.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(.25) });
  const history = createCityHistory();
  const plan = planRoads(doc, [[{ x: -80, z: 0 }, { x: 80, z: 0 }]], 'local');
  assert.equal(plan.error, null, plan.error);
  doc.nextId = Math.max(doc.nextId, plan.nextId);
  history.commit(doc, plan.ops);
  doc.spawn = { x: 12, z: 12 };
  const sim = createCityTraffic(doc);
  assert.ok(sim.size > 0);
  const [car] = sim.snapshot();
  const transferred = sim.takeOver(car.id);
  assert.equal(transferred.id, car.id);
  assert.equal(transferred.variant, car.variant);
  assert.ok(!sim.snapshot().some(other => other.id === car.id),
    'traffic no longer owns the car');
  assert.equal(sim.takeOver(car.id), null, 'second transfer refused');
  assert.equal(sim.takeOver('missing'), null);
  // Traffic keeps flowing without the adopted car.
  for (let i = 0; i < 600; i++) sim.step(1 / 60);
  assert.ok(!sim.snapshot().some(other => other.id === car.id));
  sim.dispose();
});

test('F149 kinematic traffic body converts in place to driving chassis', async () => {
  await initializePhysicsDependency();
  const physics = createPhysicsSimulation(1 / 60);
  try {
    const body = physics.createKinematicBody(
      { x: 3, y: .8, z: -2 }, { x: 1, y: .75, z: 2.1 }, .5,
      { roadImpact: true });
    const idBefore = body.id;
    physics.convertToDrivingBody(body, 1750);
    assert.equal(body.id, idBefore, 'same body identity');
    assert.throws(() => physics.convertToDrivingBody(body, 1750),
      /not kinematic/);
    physics.setDrivingVelocity(body, { vx: 0, vz: 3, yawRate: 0 });
    for (let i = 0; i < 60; i++) physics.step();
    const pose = physics.getPose(body);
    assert.ok(pose.position.z > -2 + 1, `chassis moved: ${pose.position.z}`);
    assert.ok(Math.abs(pose.position.y - .8) < .01, 'height locked');
    physics.setDrivingActive(body, false);
    const frozen = physics.getPose(body).position;
    for (let i = 0; i < 60; i++) physics.step();
    assert.deepEqual(physics.getPose(body).position, frozen);
  } finally {
    physics.dispose();
  }
});
