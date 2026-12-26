import test from 'node:test';
import assert from 'node:assert/strict';
import { initialDrivingState, stepDriving } from '../src/vehicles/driving.ts';
import { sampleWheelGround, surfaceWithParking, tractionForSurface } from '../src/vehicles/driving-traction.ts';
import { createParkingPlan } from '../src/world/parking.ts';
import { sampleIsland, surfaceAt, curbHeightAt, CURB_HEIGHT } from '../src/world/island.ts';

import { createWheelVehicle, resetWheelVehicle, stepWheelVehicle } from '../src/vehicles/wheel-physics.ts';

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

// Keep the pre-A1 caller as an independent behavioral oracle.
function oldWheelSample(point, parking, ground, curb, wet) {
  const surface = surfaceWithParking(point, parking, ground);
  return { traction: tractionForSurface(surface, wet),
    height: surface === 'asphalt' && ground(point) === 'concrete' ? 0 : curb(point) };
}

test('#161 wheel sampler preserves pad winding, exact boundaries, curb and wetness while querying base once', () => {
  const pad = [{x:0,z:0},{x:2,z:0},{x:2,z:2},{x:0,z:2}];
  const points = [
    [{x:1,z:1},true], [{x:0,z:1},true], [{x:2,z:2},true],
    [{x:-1e-10,z:1},true], [{x:-1e-5,z:1},false], [{x:3,z:1},false],
  ];
  for (const shape of [pad, [...pad].reverse(), []]) for (const [point, inside] of points) {
    const sites = [{pad: shape}];
    const painted = shape.length >= 3 && inside;
    for (const base of ['asphalt', 'concrete', 'dirt', 'grass', 'sand', 'wood', 'water']) {
      let calls = 0, curbs = 0;
      const ground = () => { calls++; return base; };
      const curb = () => { curbs++; return CURB_HEIGHT; };
      assert.equal(surfaceWithParking(point, sites, ground), painted ? 'asphalt' : base);
      assert.equal(calls, painted ? 0 : 1, 'non-wheel callers retain the pad short-circuit');
      for (const wet of [0,.5,1,NaN]) {
        const expected = oldWheelSample(point, sites, ground, curb, wet);
        calls = curbs = 0;
        const actual = sampleWheelGround(point, sites, ground, curb, wet);
        assert.deepEqual(actual, expected);
        assert.equal(calls, 1, 'exactly one base query per contact');
        assert.equal(curbs, painted && base === 'concrete' ? 0 : 1);
        assert.equal(actual.height, painted && base === 'concrete' ? 0 : CURB_HEIGHT);
      }
    }
  }
});

test('#161 ordinary asphalt uses eight terrain queries for four wheels instead of twelve', () => {
  const state = createWheelVehicle('pickup', { massKg:1950, wheelbase:2.9 }, 1.7);
  const input = { throttle:1, brake:0, steer:0 };
  const counts = [];
  for (const sample of [oldWheelSample, sampleWheelGround]) {
    let calls = 0, curbs = 0;
    resetWheelVehicle(state, { vx:0, vz:0, yawRate:0 }, 0);
    stepWheelVehicle(state, input, dt, {x:0,z:0}, (x,z) => sample({x,z}, [],
      () => { calls++; return 'asphalt'; }, () => { curbs++; return 0; }, .5));
    counts.push([calls,curbs]);
  }
  assert.deepEqual(counts, [[8,4],[4,4]]);
});

test('#161 actual authored wheel contacts preserve fixed-step traction and body response', () => {
  const parking = createParkingPlan('island-v1').sites;
  const [siteX,,siteZ] = parking[0].pose.position;
  const start = () => createWheelVehicle('pickup',{massKg:1950,wheelbase:2.9},1.7);
  const a = start(), b = start();
  for (const state of [a,b]) resetWheelVehicle(state,{vx:5,vz:0,yawRate:0},Math.PI/2);
  // Prescribed contact positions cross road, curb, grass, parking and dirt.
  for (let i=0;i<120;i++) {
    const position = i<60 ? {x:-180+i*.2,z:sampleIsland(-180+i*.2).spine+5+i*.16}
      : {x:siteX+(i-90)*.12,z:siteZ};
    const input = {throttle:i<80?1:0,brake:i>=80?1:0,steer:Math.sin(i*.05)*.5};
    const wet = i<60?0:.8;
    stepWheelVehicle(a,input,dt,position,(x,z)=>oldWheelSample({x,z},parking,surfaceAt,curbHeightAt,wet));
    stepWheelVehicle(b,input,dt,position,(x,z)=>sampleWheelGround({x,z},parking,surfaceAt,curbHeightAt,wet));
    assert.deepEqual(b,a,'wheel state at step '+i);
  }
});
