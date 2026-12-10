import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleTransfer } from '../src/vehicles/transfer.ts';

const foot = { x: 0, y: 0, z: 0, yaw: Math.PI - .1 };
const seat = { x: 2, y: .2, z: 0, yaw: -Math.PI + .1 };

test('F048 starts at the old avatar and tracks a moving seat on simulation time', () => {
  const visual = createVehicleTransfer();
  assert.equal(visual.sample(0, seat), null);
  visual.begin('enter', 'road', 1, foot);
  assert.deepEqual(visual.sample(1, seat), { ...foot, phase: 'enter', progress: 0 });
  const a = visual.sample(1.25, seat);
  assert.equal(a.x, 1);
  assert.ok(a.y > .2 && a.y < .25);
  const moving = visual.sample(1.25, { ...seat, x: 3 });
  assert.equal(moving.x, 1.5);
  assert.equal(visual.sample(1.5, seat), null);
});

test('F048 quick exit reverses from the visible pose, not the hidden seat', () => {
  const visual = createVehicleTransfer();
  visual.begin('enter', 'boat', 0, foot);
  const inFlight = visual.sample(.18, seat);
  visual.begin('exit','boat',.18,seat);
  const after = visual.sample(.18, foot);
  for (const key of ['x','y','z','yaw']) assert.equal(after[key], inFlight[key]);
  assert.equal(after.phase, 'exit');
  assert.equal(after.progress, 0);
  visual.clear();
  assert.equal(visual.sample(.2, foot), null);
});

test('F048 seam heading takes the short turn at the standing endpoint', () => {
  const visual = createVehicleTransfer();
  visual.begin('exit','air',0,seat);
  const a = visual.sample(.595, { ...foot, x:2 });
  assert.ok(Math.abs(Math.atan2(Math.sin(a.yaw-foot.yaw),Math.cos(a.yaw-foot.yaw))) < .01);
  assert.equal(visual.active(.6), false);
});
