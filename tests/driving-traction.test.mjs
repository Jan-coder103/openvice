import test from 'node:test';
import assert from 'node:assert/strict';
import { initialDrivingState, stepDriving } from '../src/vehicles/driving.ts';
import { surfaceWithParking, tractionForSurface } from '../src/vehicles/driving-traction.ts';
import { createParkingPlan } from '../src/world/parking.ts';
import { sampleIsland, surfaceAt } from '../src/world/island.ts';

const dt = 1 / 60;
const asphalt = surfaceAt({ x: -180, z: sampleIsland(-180).spine + 6 });
const dirt = surfaceAt({ x: -181, z: -9 });
const road = tractionForSurface(asphalt);
const loose = tractionForSurface(dirt);

function measure(controls, traction, initial, stopAtZero = false) {
  let state = initial;
  let distance = 0;
  let lateral = 0;
  for (let frame = 0; frame < 60 * (stopAtZero ? 8 : 1); frame++) {
    state = stepDriving(state, controls, dt, traction);
    lateral = state.vx * Math.cos(state.yaw) - state.vz * Math.sin(state.yaw);
    const forward = state.vx * Math.sin(state.yaw) + state.vz * Math.cos(state.yaw);
    if (stopAtZero && forward <= .35) break;
    distance += Math.hypot(state.vx, state.vz) * dt;
  }
  return { state, distance, slip: Math.abs(lateral) };
}

test('F028 authored dirt and asphalt produce different grip in the same fixed-step maneuvers', () => {
  assert.equal(asphalt, 'asphalt');
  assert.equal(dirt, 'dirt');
  assert(loose.longitudinal < road.longitudinal && loose.lateral < road.lateral);
  const initial = { ...initialDrivingState(0), vz: 14, steer: .8 };
  const accel = { throttle: 1, brake: 0, steer: 0 };
  const asphaltLaunch = measure(accel, road, initialDrivingState(0));
  const dirtLaunch = measure(accel, loose, initialDrivingState(0));
  assert(dirtLaunch.state.vz < .8 * asphaltLaunch.state.vz);
  const turn = { throttle: 1, brake: 0, steer: .8 };
  const asphaltTurn = measure(turn, road, initial);
  const dirtTurn = measure(turn, loose, initial);
  assert(dirtTurn.slip > asphaltTurn.slip + .4);
  assert(dirtTurn.state.yaw < asphaltTurn.state.yaw);
  const brake = { throttle: 0, brake: 1, steer: 0 };
  assert(measure(brake, loose, initial, true).distance > 1.4 * measure(brake, road, initial, true).distance);
});

test('F028 parked cars start on a paved bay without reclassifying nearby dirt', () => {
  const site = createParkingPlan('island-v1').sites[0];
  const [x, , z] = site.pose.position;
  assert.equal(surfaceAt({ x,z }), 'grass');
  assert.equal(surfaceWithParking({ x,z }, [site], surfaceAt), 'asphalt');
  assert.equal(surfaceWithParking({ x:-181,z:-9 }, [site], surfaceAt), 'dirt');
});

test('F073 equal-speed wet asphalt braking takes modestly longer; drying and other surfaces keep the baseline', () => {
  const start = {...initialDrivingState(0),vz:14};
  const brake = {throttle:0, brake:1, steer:0};
  const dry = measure(brake, tractionForSurface('asphalt'), start, true).distance;
  const drying = measure(brake, tractionForSurface('asphalt',.5), start, true).distance;
  const wet = measure(brake, tractionForSurface('asphalt',1), start, true).distance;
  assert.ok(dry < drying && drying < wet);
  assert.ok(wet / dry > 1.07 && wet / dry < 1.17);
  for (const surface of ['concrete','dirt','grass','sand','wood','water'])
    assert.equal(tractionForSurface(surface,1), tractionForSurface(surface));
  assert.equal(tractionForSurface('asphalt',0),road);
  assert.equal(tractionForSurface('asphalt',NaN),road);
  assert.ok(tractionForSurface('asphalt',1).lateral < tractionForSurface('asphalt',.5).lateral);
});
