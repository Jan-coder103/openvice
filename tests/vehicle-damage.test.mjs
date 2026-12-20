import test from 'node:test';
import assert from 'node:assert/strict';
import { applyVehicleImpact, UNDAMAGED_VEHICLE, createVehicleInstance } from '../src/vehicles/index.ts';
import { initialDrivingState, stepDriving } from '../src/vehicles/driving.ts';
import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';
import { createFixedStepClock } from '../src/core/index.ts';
import { createParkingPlan } from '../src/world/parking.ts';
import { buildIslandMesh } from '../src/world/island.ts';

const dt = 1 / 60;
const throttle = { throttle: 1, brake: 0, steer: 0 }, reverse = { throttle: 0, brake: 1, steer: 0 };
const drive = (state, input, power, ticks = 60) => {
  for (let i = 0; i < ticks; i++) state = stepDriving(state, input, dt, undefined, undefined, power);
  return state;
};

test('F030 collision damage is monotonic, bounded, and ignores small sustained pressure', () => {
  let health = UNDAMAGED_VEHICLE;
  for (let i = 0; i < 600; i++) health = applyVehicleImpact(health, .2);
  assert.equal(health, UNDAMAGED_VEHICLE);
  health = applyVehicleImpact(health, 12);
  assert(health.integrity < 1 && health.accelerationScale > 0 && !health.smoking);
  health = applyVehicleImpact(health, 12);
  assert(health.smoking && !health.disabled);
  const destroyed = applyVehicleImpact(health, 30);
  assert.deepEqual(destroyed, { integrity: 0, accelerationScale: 0, smoking: true, disabled: true, exploded: false });
  assert.equal(applyVehicleImpact(destroyed, 25), destroyed);
  assert(Object.isFrozen(health));
  for (const invalid of [-1, NaN, Infinity]) assert.throws(() => applyVehicleImpact(health, invalid));
});

test('F030 damage scales both directions of propulsion, preserving brakes and coasting', () => {
  const state = initialDrivingState(0);
  assert(drive(state, throttle, .4).vz < drive(state, throttle, 1).vz / 2);
  assert(Math.abs(drive(state, reverse, .4).vz) < Math.abs(drive(state, reverse, 1).vz) / 2);
  assert.equal(drive(state, throttle, 0).vz, 0);
  assert.equal(drive(state, reverse, 0).vz, 0);
  for (const [vz, brake] of [[12, reverse], [-6, throttle]]) {
    assert.deepEqual(drive({ ...state, vz }, brake, 0, 18), drive({ ...state, vz }, brake, 1, 18));
  }
  const coast = drive({ ...state, vz: 12 }, throttle, 0);
  assert(coast.vz > 0 && coast.vz < 12);
});

test('F030 resident damage survives entry and exit, but a new instance starts healthy', () => {
  const definition = { id: 'car', model: 'car-model', medium: 'land', size: [2, 2, 4], seats: [{ id: 'driver', role: 'driver' }] };
  const spawn = () => createVehicleInstance('car:1', definition, { position: [0, 0, 0], yaw: 0 });
  const vehicle = spawn();
  vehicle.applyImpact(13);
  const health = vehicle.getDamage();
  assert(vehicle.occupy('driver', 'player')); assert(vehicle.vacate('driver', 'player'));
  assert.equal(vehicle.getDamage(), health);
  assert.throws(() => { vehicle.snapshot().damage.integrity = 1; });
  assert(vehicle.tryRelease());
  assert.throws(() => vehicle.applyImpact(5));
  assert.equal(spawn().getDamage(), UNDAMAGED_VEHICLE);
});

test('F030 Rapier impact measures actual contact response, not engine/brake commands', async () => {
  await initializePhysicsDependency();
  const physics = createPhysicsSimulation(dt);
  try {
    const body = physics.createDrivingBody({ position: { x: 0, y: 1, z: 0 }, halfExtents: { x: 1, y: .9, z: 2 }, yaw: 0, mass: 1500 });
    const wall = physics.createCuboid({ kind: 'fixed', position: { x: 0, y: 1, z: 8 }, halfExtents: { x: 5, y: 2, z: .1 } });
    physics.setDrivingVelocity(body, { vx: 0, vz: 16, yawRate: 0 });
    let health = UNDAMAGED_VEHICLE, maxImpact = 0, atImpact;
    for (let i = 0; i < 120; i++) {
      const actual = physics.getDrivingVelocity(body);
      const motion = stepDriving({ ...initialDrivingState(0), ...actual }, throttle, dt, undefined, undefined, health.accelerationScale);
      physics.setDrivingVelocity(body, motion); physics.step();
      const impact = physics.getDrivingImpact(body);
      if (impact.speed > maxImpact) { maxImpact = impact.speed; atImpact = impact; }
      health = applyVehicleImpact(health, impact.speed);
    }
    assert(maxImpact > 15);
    assert(atImpact.bodies.includes(wall));
    assert(health.smoking);
    const contactHealth = health;
    for (let i = 0; i < 120; i++) {
      const motion = stepDriving({ ...initialDrivingState(0), ...physics.getDrivingVelocity(body) }, throttle, dt);
      physics.setDrivingVelocity(body, motion); physics.step();
      health = applyVehicleImpact(health, physics.getDrivingImpact(body).speed);
    }
    assert.equal(health, contactHealth);
    physics.removeBody(wall);
    physics.setDrivingVelocity(body, { vx: 0, vz: -12, yawRate: 0 });
    for (let i = 0; i < 30; i++) {
      physics.setDrivingVelocity(body, stepDriving({ ...initialDrivingState(0), ...physics.getDrivingVelocity(body) }, throttle, dt));
      physics.step(); assert(physics.getDrivingImpact(body).speed < 1e-4);
    }
    physics.removeBody(body);
    assert.throws(() => physics.getDrivingImpact(body));
  } finally { physics.dispose(); }
});

test('F030 collision damage and motion match at 30 and 60 rendered FPS', async () => {
  await initializePhysicsDependency();
  const results = [];
  for (const fps of [30, 60]) {
    const physics = createPhysicsSimulation(dt);
    try {
      const body = physics.createDrivingBody({ position: { x: 0, y: 1, z: 0 }, halfExtents: { x: 1, y: .9, z: 2 }, yaw: 0, mass: 1500 });
      physics.createCuboid({ kind: 'fixed', position: { x: 0, y: 1, z: 6 }, halfExtents: { x: 5, y: 2, z: .1 } });
      physics.setDrivingVelocity(body, { vx: 0, vz: 24, yawRate: 0 });
      let health = UNDAMAGED_VEHICLE;
      const clock = createFixedStepClock(() => {
        const motion = stepDriving({ ...initialDrivingState(0), ...physics.getDrivingVelocity(body) }, throttle, dt,
          undefined, undefined, health.accelerationScale);
        physics.setDrivingVelocity(body, motion); physics.step();
        health = applyVehicleImpact(health, physics.getDrivingImpact(body).speed);
      });
      for (let frame = 0; frame <= fps * 2; frame++) clock.advance(frame * 1000 / fps);
      assert(health.disabled);
      results.push({ health, pose: physics.getPose(body), velocity: physics.getDrivingVelocity(body) });
    } finally { physics.dispose(); }
  }
  assert.deepEqual(results[0], results[1]);
});

test('F030 real parked trimesh contact identifies the struck car at the damaging step', async () => {
  await initializePhysicsDependency();
  const parking = createParkingPlan('island-v1');
  // F117: the hospital took the old parked:7 verge; the harbor bike bay
  // now provides the same drive-into-a-parked-car setup.
  const site = parking.sites.find(s => s.id === 'parked:11'), target = parking.sites.find(s => s.id === 'parked:10');
  const data = buildIslandMesh(target.bounds, 'tile', undefined, [target], true);
  const physics = createPhysicsSimulation(dt);
  try {
    const hull = physics.createStaticTriangleMesh(data.parkedColliders[0].shape);
    const [x,y,z] = site.pose.position, size = site.definition.size.map(n => n * site.scale);
    const body = physics.createDrivingBody({ position: { x, y: y + size[1] / 2, z },
      halfExtents: { x: size[0] / 2, y: size[1] / 2, z: size[2] / 2 }, yaw: site.pose.yaw, mass: 2350 });
    let impact;
    for (let tick = 0; tick < 400; tick++) {
      const pose = physics.getPose(body);
      physics.setDrivingVelocity(body, stepDriving({ ...initialDrivingState(2 * Math.atan2(pose.rotation.y, pose.rotation.w)),
        ...physics.getDrivingVelocity(body) }, throttle, dt, undefined, { massKg: 2350, wheelbase: size[2] * .58 }));
      physics.step(); impact = physics.getDrivingImpact(body);
      if (impact.speed > 3) break;
    }
    assert(impact.speed > 3);
    assert(impact.bodies.includes(hull));
  } finally { physics.dispose(); }
});

test('F114 smoking vehicle explodes after exactly 20 s, once, repair cancels', async () => {
  const { explosionPlayerDamage } = await import('../src/vehicles/index.ts');
  const definition = { id: 'car', model: 'car-model', medium: 'land', size: [2, 2, 4], seats: [{ id: 'driver', role: 'driver' }] };
  const vehicle = createVehicleInstance('car:boom', definition, { position: [0, 0, 0], yaw: 0 });
  vehicle.applyImpact(13); vehicle.applyImpact(13);
  assert.equal(vehicle.getDamage().smoking, true);
  for (let n = 0; n < 19 * 60; n++) assert.equal(vehicle.stepDamage(1 / 60), null);
  vehicle.applyImpact(5); // further hits do not restart the countdown
  let explodedAt = null;
  for (let n = 0; n < 2 * 60 && !explodedAt; n++)
    if (vehicle.stepDamage(1 / 60) === 'exploded') explodedAt = n;
  assert.ok(explodedAt !== null && explodedAt <= 62);
  assert.deepEqual(vehicle.getDamage(),
    { integrity: 0, accelerationScale: 0, smoking: false, disabled: true, exploded: true });
  assert.equal(vehicle.stepDamage(60), null);
  vehicle.applyImpact(20);
  assert.equal(vehicle.getDamage().exploded, true);

  const saved = createVehicleInstance('car:saved', definition, { position: [0, 0, 0], yaw: 0 });
  saved.applyImpact(13); saved.applyImpact(13);
  for (let n = 0; n < 10 * 60; n++) saved.stepDamage(1 / 60);
  saved.repair();
  for (let n = 0; n < 30 * 60; n++) assert.equal(saved.stepDamage(1 / 60), null);
  assert.equal(saved.getDamage().integrity, 1);

  assert.equal(explosionPlayerDamage(0), 65);
  assert.ok(explosionPlayerDamage(4.5) > 0 && explosionPlayerDamage(4.5) < 65);
  assert.equal(explosionPlayerDamage(9), 0);
  assert.equal(explosionPlayerDamage(30), 0);
});
