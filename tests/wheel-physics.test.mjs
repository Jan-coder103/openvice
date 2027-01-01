import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WHEEL_PROFILES, ackermannAngle, createWheelVehicle, resetWheelVehicle, stepWheelVehicle,
} from '../src/vehicles/wheel-physics.ts';

const dt = 1 / 60;
const asphalt = () => ({ traction: { longitudinal: 1, lateral: 1 }, height: 0 });
const masses = { minivan: 1750, taxi: 1750, pickup: 1950, 'delivery-van': 2350, 'sport-bike': 260 };
function run(id, input, steps, { vz = 0, sample = asphalt, power = 1 } = {}) {
  const state = createWheelVehicle(id,
    { massKg: masses[id], wheelbase: id === 'sport-bike' ? 1.45 : 2.9 }, 1.7);
  resetWheelVehicle(state, { vx: 0, vz, yawRate: 0 }, 0);
  let x = 0, z = 0;
  for (let i = 0; i < steps; i++) {
    stepWheelVehicle(state, input, dt, { x, z }, sample, power);
    x += state.vx * dt;
    z += state.vz * dt;
  }
  const lateral = state.vx * Math.cos(state.yaw) - state.vz * Math.sin(state.yaw);
  return { state, x, z, speed: Math.hypot(state.vx, state.vz), lateral };
}
const drive = (throttle = 0, brake = 0, steer = 0) => ({ throttle, brake, steer });

test('F093 drivetrains follow the owner assignment and only driven wheels push', () => {
  assert.equal(WHEEL_PROFILES.minivan.drivetrain, 'front');
  assert.equal(WHEEL_PROFILES.taxi.drivetrain, 'front');
  assert.equal(WHEEL_PROFILES.pickup.drivetrain, 'rear');
  assert.equal(WHEEL_PROFILES['delivery-van'].drivetrain, 'rear');
  assert.equal(WHEEL_PROFILES['sport-bike'].drivetrain, 'rear');
  for (const id of Object.keys(masses)) {
    const { state } = run(id, drive(1), 30);
    const driven = state.wheels.filter(wheel => wheel.driven);
    assert.equal(driven.length, id === 'sport-bike' ? 1 : 2, id);
    assert.ok(driven.every(wheel => wheel.spin > 0), `${id} driven wheels spin up`);
    assert.equal(state.wheels.length, id === 'sport-bike' ? 2 : 4, id);
  }
});

test('F093 acceleration, braking and reverse stay in the old arcade envelope', () => {
  for (const id of Object.keys(masses)) {
    const launch = run(id, drive(1), 360);
    assert.ok(launch.speed > 17 && launch.speed < 36, `${id} 6 s speed ${launch.speed}`);
    const braking = run(id, drive(0, 1), 120, { vz: 20 });
    assert.ok(braking.speed < 6, `${id} brakes from 20 m/s, got ${braking.speed}`);
    assert.ok(Math.abs(braking.state.yaw) < .01, `${id} brakes straight`);
  }
  const reverse = run('minivan', drive(0, 1), 360);
  assert.ok(reverse.state.vz < -7 && reverse.state.vz >= -8.8, 'reverse cap');
  const coast = run('pickup', drive(), 180, { vz: 16 });
  assert.ok(coast.speed > 13 && coast.speed < 16, 'gentle coast-down');
  const dead = run('pickup', drive(1), 120, { power: 0 });
  assert.equal(dead.speed, 0, 'disabled engine cannot drive');
});

test('F093 Ackermann steers the inner front wheel more than the outer', () => {
  const inner = ackermannAngle(2.9, .85, .4);
  const outer = ackermannAngle(2.9, -.85, .4);
  assert.ok(inner > .4 && outer < .4 && inner > outer);
  assert.ok(Math.abs(ackermannAngle(2.9, -.85, -.4)) > Math.abs(ackermannAngle(2.9, .85, -.4)), 'right turn: right wheel is inner');
  assert.equal(ackermannAngle(2.9, .85, 0), 0);
  const { state } = run('minivan', drive(0, 0, 1), 30, { vz: 6 });
  const [left, right] = state.wheels;
  assert.ok(left.steerAngle > right.steerAngle && right.steerAngle > 0);
  assert.equal(state.wheels[2].steerAngle, 0, 'rear wheels do not steer');
});

test('F093 front drive pushes wide under power, rear drive rotates', () => {
  const fwd = run('minivan', drive(1, 0, .7), 120, { vz: 14 });
  const rwd = run('pickup', drive(1, 0, .7), 120, { vz: 14 });
  assert.ok(rwd.state.yawRate > fwd.state.yawRate * 1.25,
    `rwd ${rwd.state.yawRate} vs fwd ${fwd.state.yawRate}`);
  assert.ok(Math.abs(rwd.lateral) > Math.abs(fwd.lateral) * 1.8,
    'rear-drive car drifts nose-in, front-drive car plows');
  assert.ok(rwd.state.drivenSlip > 0, 'driven rear wheels exceed grip under power');
});

test('F093 load transfers to the front under braking and outside in corners', () => {
  const braking = run('pickup', drive(0, 1), 20, { vz: 18 }).state;
  const front = braking.wheels[0].load + braking.wheels[1].load;
  const rear = braking.wheels[2].load + braking.wheels[3].load;
  assert.ok(front > rear * 1.5, `braking load front ${front} rear ${rear}`);
  const cornering = run('pickup', drive(0, 0, .6), 90, { vz: 12 }).state;
  const left = cornering.wheels[0].load + cornering.wheels[2].load;
  const right = cornering.wheels[1].load + cornering.wheels[3].load;
  assert.ok(right > left * 1.08, `left turn loads the right side ${right} vs ${left}`);
  const total = cornering.wheels.reduce((sum, wheel) => sum + wheel.load, 0);
  assert.ok(Math.abs(total - masses.pickup * 9.81) < masses.pickup * 9.81 * .12,
    'loads still sum to roughly the vehicle weight');
});

test('F093 surface grip and wet asphalt change braking and cornering', () => {
  const grass = () => ({ traction: { longitudinal: .56, lateral: .48 }, height: 0 });
  const wet = () => ({ traction: { longitudinal: .88, lateral: .83 }, height: 0 });
  const dryBrake = run('pickup', drive(0, 1), 90, { vz: 18 });
  const grassBrake = run('pickup', drive(0, 1), 90, { vz: 18, sample: grass });
  const wetBrake = run('pickup', drive(0, 1), 90, { vz: 18, sample: wet });
  assert.ok(grassBrake.speed > dryBrake.speed + 3, 'grass braking is much longer');
  assert.ok(wetBrake.speed > dryBrake.speed, 'wet asphalt braking is longer');
  const dryTurn = run('pickup', drive(0, 0, .6), 90, { vz: 12 });
  const grassTurn = run('pickup', drive(0, 0, .6), 90, { vz: 12, sample: grass });
  assert.ok(Math.abs(grassTurn.lateral) > Math.abs(dryTurn.lateral),
    'grass cornering slides more');
});

test('F093 mounting a 14 cm curb lifts that corner, loads the wheel and costs speed', () => {
  // Curb on the left half-plane only: left wheels ride up, right stay down.
  const curbAt = (height) => (x) => ({
    traction: { longitudinal: .96, lateral: .94 }, height: x > .4 ? height : 0,
  });
  const flat = run('minivan', drive(1), 90, { vz: 6 });
  const mounted = run('minivan', drive(1), 90, { vz: 6, sample: curbAt(.14) });
  const halfCurb = run('minivan', drive(1), 90, { vz: 6, sample: curbAt(.07) });
  assert.ok(mounted.state.roll > .02, `body rolls toward the road, got ${mounted.state.roll}`);
  assert.ok(mounted.state.heave > .03 && mounted.state.heave < .11, 'partial heave');
  assert.ok(mounted.state.wheels[0].load > mounted.state.wheels[1].load,
    'curb-side wheel carries more load');
  assert.ok(mounted.speed < halfCurb.speed,
    `doubled curb costs more climbing energy (${mounted.speed} vs ${halfCurb.speed})`);
  assert.ok(mounted.speed > 3, 'a slow car can still mount the 14 cm curb');
  const both = run('minivan', drive(0), 90, {
    vz: 6, sample: () => ({ traction: { longitudinal: .96, lateral: .94 }, height: .14 }),
  });
  assert.ok(both.state.heave > .12, 'whole car on the sidewalk heaves a curb height');
  assert.ok(flat.speed > 6, 'flat reference accelerates');
});

test('F093 entering adopts body motion without a jump and invalid time is inert', () => {
  const state = createWheelVehicle('pickup', { massKg: 1950, wheelbase: 3.2 }, 1.7);
  resetWheelVehicle(state, { vx: 3, vz: 9, yawRate: .2 }, .7);
  assert.equal(state.vx, 3);
  assert.equal(state.vz, 9);
  assert.equal(state.yaw, .7);
  const before = { ...state };
  stepWheelVehicle(state, drive(1), Number.NaN, { x: 0, z: 0 }, asphalt);
  assert.equal(state.vx, before.vx);
  assert.equal(state.yaw, before.yaw);
  // Deterministic: identical runs agree exactly.
  const a = run('pickup', drive(1, 0, .5), 240, { vz: 10 }).state;
  const b = run('pickup', drive(1, 0, .5), 240, { vz: 10 }).state;
  assert.equal(a.vx, b.vx);
  assert.equal(a.yaw, b.yaw);
});

test('F093 body rolls outward, dives under braking and squats under power', () => {
  // Pitch > 0 is nose up, roll > 0 lifts the left side. The visual
  // spring-damper must lean outward in corners (not into them), dive
  // nose-down under braking and squat nose-up under power, visibly but
  // within a few degrees (owner feedback 2026-12-17).
  const left = run('minivan', drive(0, 0, .6), 90, { vz: 12 }).state;
  assert.ok(left.roll > .05 && left.roll < .11, `left turn rolls outward, got ${left.roll}`);
  const right = run('minivan', drive(0, 0, -.6), 90, { vz: 12 }).state;
  assert.ok(right.roll < -.05 && right.roll > -.11, `right turn rolls outward, got ${right.roll}`);
  const braking = run('minivan', drive(0, 1), 30, { vz: 18 }).state;
  assert.ok(braking.pitch < -.03 && braking.pitch > -.09,
    `braking dives nose down, got ${braking.pitch}`);
  const launching = run('minivan', drive(1), 60).state;
  assert.ok(launching.pitch > .012 && launching.pitch < .06,
    `power squats the rear, got ${launching.pitch}`);
  // The tall van rolls more than the minivan in the same corner.
  const van = run('delivery-van', drive(0, 0, .6), 90, { vz: 12 }).state;
  assert.ok(van.roll > left.roll, `van roll ${van.roll} exceeds minivan ${left.roll}`);
  // The bike banks through its own lean model, not the body roll.
  const bike = run('sport-bike', drive(0, 0, .6), 90, { vz: 12 }).state;
  assert.equal(bike.roll, 0);
  // After the brake releases, the body settles back near level.
  const settled = run('minivan', drive(0, 1), 30, { vz: 18 });
  let { x, z } = settled;
  for (let i = 0; i < 180; i++) {
    stepWheelVehicle(settled.state, drive(), dt, { x, z }, asphalt);
    x += settled.state.vx * dt;
    z += settled.state.vz * dt;
  }
  assert.ok(Math.abs(settled.state.pitch) < .01,
    `body settles level, got ${settled.state.pitch}`);
});

test('F149 profile-object form matches the id form; twoWheel builds a bicycle', () => {
  const byId = run('pickup', drive(1, 0, .3), 180);
  const state = createWheelVehicle(WHEEL_PROFILES.pickup, { massKg: 1950, wheelbase: 2.9 }, 1.7);
  resetWheelVehicle(state, { vx: 0, vz: 0, yawRate: 0 }, 0);
  let x = 0, z = 0;
  for (let i = 0; i < 180; i++) {
    stepWheelVehicle(state, drive(1, 0, .3), dt, { x, z }, asphalt);
    x += state.vx * dt; z += state.vz * dt;
  }
  assert.equal(state.vx, byId.state.vx);
  assert.equal(state.vz, byId.state.vz);
  assert.equal(state.yaw, byId.state.yaw);
  assert.equal(x, byId.x);
  assert.equal(z, byId.z);
  // Unknown ids keep the original minivan fallback.
  assert.equal(createWheelVehicle('nope', { massKg: 1750, wheelbase: 2.9 }, 1.7).profile,
    WHEEL_PROFILES.minivan);
  const bike = createWheelVehicle(WHEEL_PROFILES.bicycle, { massKg: 90, wheelbase: 1.05 }, 0,
    { twoWheel: true });
  assert.equal(bike.wheels.length, 2);
  assert.equal(bike.track, 0);
  resetWheelVehicle(bike, { vx: 0, vz: 0, yawRate: 0 }, 0);
  let bx = 0, bz = 0;
  for (let i = 0; i < 360; i++) {
    stepWheelVehicle(bike, drive(1), dt, { x: bx, z: bz }, asphalt);
    bx += bike.vx * dt; bz += bike.vz * dt;
  }
  const speed = Math.hypot(bike.vx, bike.vz);
  assert.ok(speed > 4 && speed <= 9.5, `bicycle pedals to ${speed} m/s`);
  assert.ok(bz > 15, `bicycle travelled ${bz} m`);
});

test('F149 new catalog profiles exist and heavy kinds stay drivable', () => {
  for (const id of ['police-cruiser', 'compact-sedan', 'sports-coupe', 'supercar',
    'food-truck', 'garbage-truck', 'city-bus', 'cargo-forklift', 'motor-scooter', 'bicycle'])
    assert.ok(WHEEL_PROFILES[id], id);
  const masses = { 'city-bus': 11000, 'garbage-truck': 14000, 'cargo-forklift': 3500, supercar: 1400 };
  for (const [id, massKg] of Object.entries(masses)) {
    const state = createWheelVehicle(WHEEL_PROFILES[id], { massKg, wheelbase: 4 }, 2);
    resetWheelVehicle(state, { vx: 0, vz: 0, yawRate: 0 }, 0);
    for (let i = 0; i < 360; i++) stepWheelVehicle(state, drive(1), dt, { x: 0, z: 0 }, asphalt);
    const speed = Math.hypot(state.vx, state.vz);
    assert.ok(speed > 3 && speed <= WHEEL_PROFILES[id].topSpeed + .5, `${id} ${speed} m/s`);
  }
});
