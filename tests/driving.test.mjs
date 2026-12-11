import test from 'node:test';
import assert from 'node:assert/strict';
import { initialDrivingState, stepDriving } from '../src/vehicles/driving.ts';

const dt = 1 / 60;
const input = (throttle = 0, brake = 0, steer = 0) => ({ throttle, brake, steer });
const run = (start, controls, steps, traction, tuning) => {
  let state = start;
  for (let frame = 0; frame < steps; frame++) state = stepDriving(state, controls, dt, traction, tuning);
  return state;
};
const slip = s => Math.abs(s.vx * Math.cos(s.yaw) - s.vz * Math.sin(s.yaw));

test('F027 acceleration and steering build gradually, weight matters, and releasing throttle coasts', () => {
  const start = initialDrivingState(0);
  const beginning = run(start, input(1), 1);
  const light = run(start, input(1), 90, undefined, { massKg: 1250, wheelbase: 2.7 });
  const heavy = run(start, input(1), 90, undefined, { massKg: 2100, wheelbase: 2.7 });
  const coast = run(light, input(), 60);
  assert(beginning.vz > 0 && beginning.vz < .2);
  assert(light.vz > heavy.vz + 2);
  assert(coast.vz > light.vz / 2 && coast.vz < light.vz);
  const turning = run(light, input(0, 0, 1), 1);
  assert(turning.steer > 0 && turning.steer < .2);
  assert(turning.yaw > 0 && turning.yaw < .01);
});

test('F027 brake slows the forward car before reverse, and throttle then cancels reverse', () => {
  const moving = { ...initialDrivingState(0), vz: 12 };
  const braking = run(moving, input(0, 1), 30);
  const reversing = run(braking, input(0, 1), 180);
  assert(braking.vz > 0 && braking.vz < 8);
  assert(reversing.vz <= -3 && reversing.vz >= -8.8);
  assert(run(reversing, input(1), 120).vz > 0);
});

test('F027 high speed and braking limit turning while power induces rotation and side-slip', () => {
  const start = { ...initialDrivingState(0), vz: 14, steer: .8 };
  const coasting = run(start, input(0, 0, .8), 60);
  const braking = run(start, input(0, 1, .8), 60);
  const powered = run(start, input(1, 0, .8), 60);
  assert(braking.yaw < coasting.yaw * .6);
  assert(powered.yaw > coasting.yaw * 1.25);
  assert(slip(powered) > 2 * slip(coasting));
  const moderate = run({ ...start, vz: 12 }, input(0, 0, .8), 18);
  const fast = run({ ...start, vz: 28 }, input(0, 0, .8), 18);
  assert(fast.yawRate < moderate.yawRate);
});

test('F027 collision-resolved velocity is authoritative and invalid time cannot advance driving', () => {
  const state = run(initialDrivingState(0), input(1, 0, 1), 60);
  const stoppedByPhysics = { ...state, vx: 0, vz: 0 };
  const held = run(stoppedByPhysics, input(1, 0, 1), 1);
  assert(Math.hypot(held.vx, held.vz) < .2);
  assert.equal(stepDriving(state, input(1), Infinity), state);
  assert.equal(stepDriving(state, input(1), -1), state);
});

test('playtest car tuning adds modest grip and low-speed turning and caps reverse 10% higher', () => {
  for (const tuning of [{massKg:1150,wheelbase:2.4},{massKg:1700,wheelbase:2.8},{massKg:2050,wheelbase:3.3}]) {
    const initial = {...initialDrivingState(0), vx: 2, vz: 5, steer: 1};
    const turning = run(initial, input(0,0,1), 1, undefined, tuning);
    const oldRate = (5 - (.23 + .0045 * 5 ** 2) * dt) / tuning.wheelbase
      * Math.tan(.52) / (1 + (5 / 13) ** 2) * (1 - Math.exp(-6 * 1500 / tuning.massKg * dt));
    assert(turning.yawRate > oldRate * 1.08 && turning.yawRate < oldRate * 1.13);
    const oldBrake = 5 - (.23 + .0045 * 5 ** 2 + 14700 / tuning.massKg) * dt;
    assert(run({...initial,vx:0,steer:0}, input(0,1), 1, undefined, tuning).vz < oldBrake);
    assert.equal(run(initialDrivingState(0), input(0,1), 720, undefined, tuning).vz, -8.8);
  }
});
