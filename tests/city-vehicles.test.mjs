import test from 'node:test';
import assert from 'node:assert/strict';
import { vehicleDefinitionFor } from '../src/vehicles/definitions.ts';
import {
  canEnterCityVehicle, canExitCityVehicle, cityBoatPoseValid,
  cityEmergencyFuelQuote, cityLandingHeight, citySurfaceTraction,
  cityWaterLevelMatches,
  cityTerrainDatum, cityVehicleExitCandidates, cityVehicleFootprintPoints,
  cityVehicleHalfExtents, cityVehicleSeat, cityVehicleTheftReport,
} from '../src/editor/city-vehicles.ts';

const def = id => vehicleDefinitionFor(id);
const enter = (id, state) => canEnterCityVehicle(def(id), {
  distance: 1, swimming: false, speed: 0, grounded: true, exploded: false,
  ...state,
});

test('F149 city vehicle body/seat geometry per kind', () => {
  // Cars keep the full footprint, two-wheelers the narrow proxy.
  assert.deepEqual(cityVehicleHalfExtents(def('minivan'),
    { width: 2.4, height: 1.8, length: 5 }), { x: 1.2, y: .9, z: 2.5 });
  assert.equal(cityVehicleHalfExtents(def('sport-bike'),
    { width: .97, height: 1.38, length: 2.1 }).x, .34);
  assert.equal(cityVehicleHalfExtents(def('bicycle'),
    { width: .64, height: 1.04, length: 1.69 }).x, .32);
  // Hull slabs, not cabins; rescue ship taller but still bounded.
  assert.equal(cityVehicleHalfExtents(def('fishing-boat'),
    { width: 2.36, height: 2.85, length: 6.84 }).y, .46);
  assert.equal(cityVehicleHalfExtents(def('jet-ski'),
    { width: 1.18, height: .97, length: 2.96 }).y, .3);
  assert.equal(cityVehicleHalfExtents(def('rescue-ship'),
    { width: 4.81, height: 8.85, length: 17.46 }).y, 1.4);
  // Helicopter fuselage/skids, never the rotor disc.
  const heli = cityVehicleHalfExtents(def('helicopter'),
    { width: 7.97, height: 3.89, length: 11.4 });
  assert.equal(heli.x, 2.4);
  assert.equal(heli.z, 5.4);
  // Seat from the definition: left seat in a car, saddle on a bike.
  const car = cityVehicleSeat(def('minivan'), { x: 10, y: .25, z: 20, yaw: 0 });
  assert.ok(Math.abs(car.x - 9.63) < 1e-9 && Math.abs(car.z - 20.55) < 1e-9);
  assert.equal(car.riding, false);
  const bike = cityVehicleSeat(def('bicycle'), { x: 0, y: 0, z: 0, yaw: Math.PI / 2 });
  assert.equal(bike.riding, true);
  assert.ok(Math.abs(bike.x + .21) < 1e-9, 'saddle behind centre, facing +X');
  // Exit candidates: sides first, clear of the body.
  const exits = cityVehicleExitCandidates(def('minivan'),
    { width: 2.4, height: 1.8, length: 5 }, { x: 0, y: 0, z: 0, yaw: 0 });
  assert.equal(exits.length, 4);
  assert.ok(Math.abs(exits[0].x) > 1.9 && Math.abs(exits[1].x) > 1.9);
  assert.ok(exits[0].x < 0 && exits[1].x > 0);
  const points = cityVehicleFootprintPoints({ x: 0, z: 0, yaw: 0 }, { x: 1, z: 2 });
  assert.equal(points.length, 5);
});

test('F149 city enter gates per kind', () => {
  assert.equal(enter('minivan', { distance: 3.4 }), true);
  assert.equal(enter('minivan', { distance: 3.41 }), false);
  assert.equal(enter('bicycle', { distance: 1.8 }), true);
  assert.equal(enter('bicycle', { distance: 2.5 }), false, 'small reach');
  assert.equal(enter('minivan', { exploded: true }), false, 'wreck');
  assert.equal(enter('minivan', { speed: .9 }), false, 'rolling car');
  assert.equal(enter('minivan', { swimming: true }), false);
  assert.equal(enter('minivan', { swimming: true, vehicleInWater: true }), true,
    'sunk car re-boarded from swimming');
  // Boat/jet-ski: dock on foot, hull side from swimming, stopped only.
  assert.equal(enter('fishing-boat', { distance: 3.4 }), true);
  assert.equal(enter('fishing-boat', { swimming: true, distance: 9 }), false);
  assert.equal(enter('fishing-boat',
    { swimming: true, distance: 9, nearBoardSpot: true }), true);
  assert.equal(enter('jet-ski', { swimming: true, distance: 2.4 }), true);
  assert.equal(enter('fishing-boat', { speed: .5 }), false);
  // Helicopter: landed, on foot, within its larger reach only.
  assert.equal(enter('helicopter', { distance: 4.6 }), true);
  assert.equal(enter('helicopter', { grounded: false }), false);
  assert.equal(enter('helicopter', { swimming: true }), false);
  assert.equal(enter('helicopter', { speed: .6 }), false);
  assert.equal(enter('light-plane', {}), false, 'plane unavailable');
});

test('F149 city exit gates per kind', () => {
  const exit = (id, state) => canExitCityVehicle(def(id),
    { speed: 0, yawRate: 0, grounded: true, ...state });
  assert.equal(exit('minivan', { speed: .85, yawRate: .35 }), true);
  assert.equal(exit('minivan', { speed: .86 }), false);
  assert.equal(exit('minivan', { yawRate: .36 }), false);
  assert.equal(exit('fishing-boat', { speed: .45, yawRate: .15 }), true);
  assert.equal(exit('fishing-boat', { speed: .46 }), false);
  assert.equal(exit('jet-ski', { yawRate: .16 }), false);
  assert.equal(exit('helicopter', {}), true);
  assert.equal(exit('helicopter', { grounded: false }), false, 'no mid-air exit');
  assert.equal(exit('bicycle', { speed: .5 }), true);
});

test('F149 city theft semantics match the original', () => {
  assert.equal(cityVehicleTheftReport(def('minivan'), 'static', true, true),
    'witnessed-theft');
  assert.equal(cityVehicleTheftReport(def('minivan'), 'static', true, false), null);
  assert.equal(cityVehicleTheftReport(def('fishing-boat'), 'static', true, true),
    'witnessed-theft');
  assert.equal(cityVehicleTheftReport(def('helicopter'), 'static', true, false),
    'aircraft-theft', 'heli theft needs no witness');
  assert.equal(cityVehicleTheftReport(def('helicopter'), 'vehicle-spawn', true, true),
    null, 'author spawn exempt');
  assert.equal(cityVehicleTheftReport(def('minivan'), 'vehicle-spawn', true, true), null);
  assert.equal(cityVehicleTheftReport(def('minivan'), 'static', false, true), null,
    're-entry is not theft again');
});

test('F149 city water and landing validation', () => {
  const half = { x: 1.18, z: 3.42 };
  assert.equal(cityBoatPoseValid({ x: 0, z: 0, half, extentHalf: 256,
    water: [true, true, true, true, true] }), true);
  assert.equal(cityBoatPoseValid({ x: 0, z: 0, half, extentHalf: 256,
    water: [true, true, false, true, true] }), false, 'corner aground');
  assert.equal(cityBoatPoseValid({ x: 254, z: 0, half, extentHalf: 256,
    water: [true, true, true, true, true] }), false, 'extent is the water limit');
  assert.equal(cityBoatPoseValid({ x: 0, z: 0, half, extentHalf: 256,
    water: [] }), false);
  // Landing: flat dry footprint rests on the highest sample + datum.
  assert.equal(cityLandingHeight([10, 10.1, 9.9, 10, 10]), 10.18);
  assert.equal(cityLandingHeight([10, null, 10]), null, 'water/void sample');
  assert.equal(cityLandingHeight([10, 10.6, 10]), null, 'too steep');
  assert.equal(cityLandingHeight([64, 64, 64]), 64.08, 'terrain-relative');
  assert.equal(cityTerrainDatum([null, 12, 30], 0), 30);
  assert.equal(cityTerrainDatum([null], 7), 7);
});

test('F149 city traction and stranded emergency fuel', () => {
  assert.equal(citySurfaceTraction('water', 0).longitudinal, 0);
  assert.equal(citySurfaceTraction('sand', 0, 'bed').longitudinal, 0, 'submerged bed cannot power a land car');
  assert.ok(citySurfaceTraction('asphalt', 1).longitudinal
    < citySurfaceTraction('asphalt', 0).longitudinal, 'wet asphalt grips less');
  assert.ok(citySurfaceTraction('sand', 0).longitudinal
    < citySurfaceTraction('dirt', 0).longitudinal);
  assert.deepEqual(citySurfaceTraction('unknown-kind', 0),
    citySurfaceTraction('concrete', 0));
  // Emergency minimum: paid portion when possible, free when broke.
  assert.deepEqual(cityEmergencyFuelQuote(def('minivan'), 0, 100, 0),
    { price: 3, filledTo: .08 });
  assert.deepEqual(cityEmergencyFuelQuote(def('minivan'), 0, 0, 0),
    { price: 0, filledTo: .08 });
  assert.deepEqual(cityEmergencyFuelQuote(def('helicopter'), .02, 2, .1),
    { price: 0, filledTo: .08 });
  assert.equal(cityEmergencyFuelQuote(def('minivan'), .5, 100, 0), null,
    'not stranded');
  assert.equal(cityEmergencyFuelQuote(def('minivan'), 0, 100, 2), null,
    'still rolling');
  assert.equal(cityEmergencyFuelQuote(def('bicycle'), 0, 0, 0), null,
    'bicycle has no tank');
});

test('F149 boat teleport stays on the same water level (F146 parity)', () => {
  assert.equal(cityWaterLevelMatches(0, 0), true, 'sea to sea');
  assert.equal(cityWaterLevelMatches(0, .09), true, 'within tolerance');
  assert.equal(cityWaterLevelMatches(0, .1), false, 'tolerance is exclusive');
  assert.equal(cityWaterLevelMatches(3.35, 0), false, 'reservoir stays off-sea');
  assert.equal(cityWaterLevelMatches(0, 3.35), false, 'sea craft stays out');
  assert.equal(cityWaterLevelMatches(NaN, 0), false);
  assert.equal(cityWaterLevelMatches(0, Infinity), false);
});

test('F149 review: reach a low hull from the shore without boarding through a deck', async () => {
  const { cityVehicleReachTarget } = await import('../src/editor/city-vehicles.ts');
  const { initializePhysicsDependency, createPhysicsSimulation } = await import('../src/physics/index.ts');
  await initializePhysicsDependency();
  const physics = createPhysicsSimulation(1 / 60);
  try {
    const pose = { x: 0, y: -.15, z: 0, yaw: 0 };
    const hull = physics.createKinematicBody({ x: 0, y: .15, z: 0 }, { x: .5, y: .3, z: 1.2 }, 0);
    physics.refreshSceneQueries();
    const shore = { x: 2, y: 1.15, z: 0 };
    assert.equal(physics.canReachBody(shore, { x: 0, y: shore.y, z: 0 }, hull), false);
    const target = cityVehicleReachTarget(shore.y, pose, .3);
    assert.ok(target && physics.canReachBody(shore, target, hull));
    assert.equal(cityVehicleReachTarget(4.6, pose, .3), null);
    physics.createCuboid({ kind: 'fixed', position: { x: 1, y: .7, z: 0 }, halfExtents: { x: .1, y: .7, z: 1 } });
    physics.refreshSceneQueries();
    assert.equal(physics.canReachBody(shore, target, hull), false, 'wall still blocks');
  } finally { physics.dispose(); }
});

test('F149 review: bridge driving and saved supports are layer-aware', async () => {
  const { cityDryVehicleSupport } = await import('../src/editor/city-vehicles.ts');
  const deck = { role: 'deck', y: 4.6, kind: 'asphalt', water: false };
  const surface = { role: 'ground', y: .25, kind: 'grass', water: false };
  const water = { role: 'water', y: 0, kind: 'water', water: true };
  const bed = { role: 'bed', y: -2, kind: 'sand', water: false };
  assert.equal(cityDryVehicleSupport([deck, water, bed], 4.64, .85), 4.6);
  assert.equal(cityDryVehicleSupport([deck, water, bed], -.5, .85), null);
  assert.equal(cityDryVehicleSupport([deck, water, bed], -2, .85), null);
  assert.equal(cityDryVehicleSupport([deck, surface, water], .29, .85), .25);
  assert.equal(cityDryVehicleSupport([deck, water, bed], .25, .85), null, 'removed support cannot restore onto a different deck');
});

test('F149 review: invalid hull may not drive across land, collide or cross the extent', async () => {
  const { acceptCityBoatMotion } = await import('../src/editor/city-vehicles.ts');
  const before = { x: 0, y: -.2, z: 0, yaw: 0 };
  const after = { x: .1, y: -.1, z: .1, yaw: .01 };
  assert.equal(acceptCityBoatMotion(before, after, () => false), before);
  assert.equal(acceptCityBoatMotion(before, after, () => true), after);
  const valid = pose => cityBoatPoseValid({ ...pose, half: { x: .5, z: 1 }, extentHalf: 10, water: [pose.x > 5] });
  assert.equal(acceptCityBoatMotion(before, after, valid), before, 'invalid origin is not permission to move');
});
