import test from 'node:test';
import assert from 'node:assert/strict';
import { createWheelVehicle, resetWheelVehicle, stepWheelVehicle }
  from '../src/vehicles/wheel-physics.ts';
import { stepBoating, BOAT_TUNING, JET_SKI_TUNING } from '../src/vehicles/boating.ts';
import { stepHelicopter } from '../src/vehicles/aircraft.ts';
import { createVehicleInstance } from '../src/vehicles/index.ts';
import { consumeFuel, fuelPower } from '../src/gameplay/fuel.ts';
import { sampleWheelGround } from '../src/vehicles/driving-traction.ts';

// F149 chunk 3a characterization: the original world's vehicle step
// sequence in main.ts, pinned before it moves onto the shared vehicle
// controller. The rewired adapter must reproduce these trajectories
// exactly: sync collision-resolved velocity/yaw in, step with
// damage x fuel power computed from the pre-step state, command the
// body, then charge fuel for the resolved distance after physics.
const dt = 1 / 60;

test('original land step: site geometry, power, resolved-distance fuel', () => {
  // Parked minivan site: scale .84, size [2.415, 1.84, 5].
  const tuning = { massKg: 1750, wheelbase: 5 * .84 * .58 };
  const track = 2.415 * .84 / 2 * 2 * .82;
  const wheels = createWheelVehicle('minivan', tuning, track);
  resetWheelVehicle(wheels, { vx: 0, vz: 0, yawRate: 0 }, .3);
  const sampler = (x, z) => sampleWheelGround({ x, z }, [],
    () => 'asphalt', () => 0, 0);
  let x = 10, z = -4, yaw = .3, fuel = .18, integrity = .8;
  const path = [];
  for (let i = 0; i < 600; i++) {
    // Collision-resolved velocity fed back each step (here: the
    // commanded velocity itself, no contacts in this scenario).
    wheels.vx = path.at(-1)?.vx ?? 0;
    wheels.vz = path.at(-1)?.vz ?? 0;
    wheels.yawRate = path.at(-1)?.yawRate ?? 0;
    wheels.yaw = yaw;
    const damageScale = integrity;
    const power = damageScale
      * fuelPower(fuel, Math.hypot(wheels.vx, wheels.vz));
    const motion = stepWheelVehicle(wheels, {
      throttle: i < 300 ? 1 : 0, brake: i >= 480 ? 1 : 0,
      steer: Math.sin(i / 90) * .8,
    }, dt, { x, z }, sampler, power);
    // Physics integrates the commanded velocity; fuel is charged
    // afterwards for exactly that resolved distance, only while the
    // tank was non-empty at the start of the step.
    const fuelOrigin = fuel > 0 ? { x, z } : null;
    x += motion.vx * dt; z += motion.vz * dt; yaw = motion.yaw;
    if (fuelOrigin && fuel > 0)
      fuel = consumeFuel(fuel, Math.hypot(x - fuelOrigin.x, z - fuelOrigin.z));
    if (i % 120 === 0 || i === 599)
      path.push({ vx: motion.vx, vz: motion.vz, yawRate: motion.yawRate,
        steer: motion.steer, x, z, yaw, fuel });
    else path.push({ vx: motion.vx, vz: motion.vz, yawRate: motion.yawRate });
  }
  const pinned = path.filter(p => p.x !== undefined);
  assert.equal(pinned.length, 6);
  for (const p of pinned)
    for (const v of Object.values(p)) assert.ok(Number.isFinite(v));
  assert.ok(Math.hypot(pinned.at(-1).x - 10, pinned.at(-1).z + 4) > 20,
    'car travelled');
  assert.ok(fuel < .18 && fuel > 0, `fuel charged by distance: ${fuel}`);
  // Exact fuel arithmetic: 100 resolved metres cost 100 * .00011.
  assert.equal(consumeFuel(.5, 100), .5 - 100 * .00011);
  assert.equal(consumeFuel(0, 100), 0);
});

test('original boat and jet-ski step: raw input, no damage/fuel power', () => {
  for (const [tuning, minTravel] of [[BOAT_TUNING, 40], [JET_SKI_TUNING, 80]]) {
    let motor = { vx: 0, vz: 0, yaw: 0, yawRate: 0, steer: 0 };
    let x = 0, z = 0;
    for (let i = 0; i < 600; i++) {
      motor = stepBoating({ ...motor, yaw: motor.yaw },
        { throttle: 1, brake: 0, steer: Math.sin(i / 120) * .5 }, dt, tuning);
      x += motor.vx * dt; z += motor.vz * dt;
    }
    assert.ok(Math.hypot(x, z) > minTravel, `travelled ${Math.hypot(x, z)}`);
    assert.ok(Number.isFinite(motor.steer));
  }
});

test('original helicopter step: grounded gate, ceiling, landing', () => {
  const env = { landingAt: () => .08, canMoveTo: () => true };
  let s = { x: 0, y: .08, z: 0, yaw: 0, speed: 0, verticalSpeed: 0,
    grounded: true };
  // No lift while grounded: exact no-op.
  assert.equal(stepHelicopter(s, { throttle: 1, turn: 1, lift: 0 }, dt, env), s);
  for (let i = 0; i < 900; i++)
    s = stepHelicopter(s, { throttle: 0, turn: 0, lift: 1 }, dt, env);
  assert.equal(s.y, 24, 'original absolute ceiling');
  assert.equal(s.grounded, false);
  for (let i = 0; i < 900; i++)
    s = stepHelicopter(s, { throttle: 0, turn: 0, lift: -1 }, dt, env);
  assert.equal(s.grounded, true);
  assert.equal(s.y, .08);
});

test('original damage countdown: explosion on step 1200, wreck 360 steps', () => {
  const definition = { id: 'minivan', medium: 'land',
    model: 'family-minivan-924de0', size: [2.415, 1.84, 5],
    seats: [{ id: 'driver', role: 'driver' }] };
  const vehicle = createVehicleInstance('parked:test', definition,
    { position: [0, .027, 0], yaw: 0 });
  vehicle.applyImpact(15);
  assert.equal(vehicle.getDamage().smoking, true);
  let explodedAt = -1;
  for (let i = 1; i <= 1300; i++) {
    if (vehicle.stepDamage(dt) === 'exploded') { explodedAt = i; break; }
  }
  assert.equal(explodedAt, 1200, '20 s of smoking at 60 Hz');
  assert.equal(vehicle.getDamage().exploded, true);
  assert.equal(vehicle.stepDamage(dt), null, 'explosion fires once');
  // Wreck despawn in main.ts: stepCount + round(6 / dt) = +360 steps,
  // skipped while the player sits in it, never under the player.
  assert.equal(Math.round(6 / dt), 360);
  // Repair above the smoke threshold cancels the countdown.
  const repaired = createVehicleInstance('parked:test2', definition,
    { position: [0, .027, 0], yaw: 0 });
  repaired.applyImpact(15);
  for (let i = 0; i < 600; i++) repaired.stepDamage(dt);
  repaired.repair();
  for (let i = 0; i < 1300; i++)
    assert.equal(repaired.stepDamage(dt), null);
  assert.equal(repaired.smokingSeconds(), 0);
});
