import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyVehicleControllerImpact, createVehicleController, repairVehicleController,
  setVehicleControllerFuel, stepVehicleController, syncVehicleController,
  WRECK_DESPAWN_SECONDS,
} from '../src/vehicles/controller.ts';
import { DAMAGE_TUNING } from '../src/vehicles/damage.ts';
import { fuelStatus } from '../src/gameplay/fuel.ts';

const dt = 1 / 60;
const wet = () => ({ traction: { longitudinal: .72, lateral: .68 }, height: 0 });
const snapshot = s => [s.x, s.y, s.z, s.yaw, s.vx, s.vz, s.yawRate, s.fuel,
  s.damage.integrity, s.accelerationScale];

test('F149 controller parity: same scenario twice, identical trajectory', () => {
  const scenario = () => {
    const car = createVehicleController('codex-sports-coupe', { x: 10, z: -4, yaw: .3 });
    const path = [];
    for (let i = 0; i < 600; i++) {
      const input = { throttle: i < 300 ? 1 : 0, brake: i >= 480 ? 1 : 0,
        steer: Math.sin(i / 90) * .8 };
      stepVehicleController(car, input, dt, { sampleWheel: wet });
      if (i % 60 === 0) path.push(snapshot(car));
    }
    path.push(snapshot(car));
    return path;
  };
  assert.deepEqual(scenario(), scenario());
  // Catalog id, original id and legacy alias are the same controller kind.
  const a = createVehicleController('legacy:minivan', { x: 0, z: 0, yaw: 0 });
  const b = createVehicleController('family-minivan-924de0', { x: 0, z: 0, yaw: 0 });
  for (let i = 0; i < 240; i++) {
    stepVehicleController(a, { throttle: 1, brake: 0, steer: .2 }, dt);
    stepVehicleController(b, { throttle: 1, brake: 0, steer: .2 }, dt);
  }
  assert.deepEqual(snapshot(a), snapshot(b));
});

test('F149 bicycle rides on two wheels and burns no fuel', () => {
  const bike = createVehicleController('city-bicycle-5b67d1', { x: 0, z: 0, yaw: 0 });
  assert.equal(bike.wheels.wheels.length, 2);
  for (let i = 0; i < 360; i++)
    stepVehicleController(bike, { throttle: 1, brake: 0, steer: 0 }, dt);
  const speed = Math.hypot(bike.vx, bike.vz);
  assert.ok(speed > 4 && speed <= 9.5, `bicycle ${speed} m/s`);
  assert.ok(bike.z > 15, `travelled ${bike.z} m`);
  assert.equal(bike.fuel, 1);
  assert.equal(bike.accelerationScale, 1);
  setVehicleControllerFuel(bike, 0);
  assert.equal(bike.fuel, 1, 'tankless kind cannot be emptied');
});

test('F149 empty fuel drops to reserve power, refuel restores it', () => {
  const car = createVehicleController('minivan', { x: 0, z: 0, yaw: 0 }, { fuel: 0 });
  assert.equal(fuelStatus(car.fuel), 'reserve');
  // At speed the reserve limiter cuts power to zero; crawling keeps some.
  syncVehicleController(car, { x: 0, z: 0, yaw: 0, vx: 0, vz: 10, yawRate: 0 });
  stepVehicleController(car, { throttle: 1, brake: 0, steer: 0 }, dt);
  assert.equal(car.accelerationScale, 0);
  syncVehicleController(car, { x: car.x, z: car.z, yaw: 0, vx: 0, vz: 0, yawRate: 0 });
  stepVehicleController(car, { throttle: 1, brake: 0, steer: 0 }, dt);
  assert.ok(car.accelerationScale > 0 && car.accelerationScale < 1,
    `reserve crawl scale ${car.accelerationScale}`);
  setVehicleControllerFuel(car, 1);
  stepVehicleController(car, { throttle: 1, brake: 0, steer: 0 }, dt);
  assert.equal(car.accelerationScale, 1);
  // Driving consumes fuel; fuelEnabled false charges nothing.
  const before = car.fuel;
  for (let i = 0; i < 600; i++)
    stepVehicleController(car, { throttle: 1, brake: 0, steer: 0 }, dt);
  assert.ok(car.fuel < before, 'fuel consumed by distance');
  const frozen = car.fuel;
  for (let i = 0; i < 60; i++)
    stepVehicleController(car, { throttle: 1, brake: 0, steer: 0 }, dt,
      { fuelEnabled: false });
  assert.equal(car.fuel, frozen);
});

test('F149 damage weakens, smoking explodes once, wreck expires once', () => {
  const car = createVehicleController('pickup', { x: 0, z: 0, yaw: 0 });
  applyVehicleControllerImpact(car, 2);
  assert.equal(car.damage.integrity, 1, 'small contact ignored');
  applyVehicleControllerImpact(car, 15);
  assert.ok(car.damage.smoking, 'heavy impact smokes');
  assert.ok(car.damage.accelerationScale < 1);
  stepVehicleController(car, { throttle: 1, brake: 0, steer: 0 }, dt);
  assert.equal(car.accelerationScale, car.damage.accelerationScale);
  const events = [];
  const steps = Math.ceil((DAMAGE_TUNING.explosionDelaySeconds
    + WRECK_DESPAWN_SECONDS + 1) / dt);
  for (let i = 0; i < steps; i++)
    events.push(...stepVehicleController(car, { throttle: 0, brake: 0, steer: 0 }, dt));
  assert.deepEqual(events, ['exploded', 'wreck-expired']);
  assert.equal(car.damage.exploded, true);
  assert.equal(car.accelerationScale, 0);
  repairVehicleController(car);
  assert.equal(car.damage.integrity, 1);
  assert.equal(car.smokingSeconds, 0);
});

test('F149 boat, jet ski and helicopter dispatch through the controller', () => {
  const boat = createVehicleController('small-fishing-boat-4ac0e3', { x: 0, z: 0, yaw: 0 });
  const ski = createVehicleController('codex-jet-ski', { x: 0, z: 0, yaw: 0 });
  for (let i = 0; i < 600; i++) {
    stepVehicleController(boat, { throttle: 1, brake: 0, steer: 0 }, dt);
    stepVehicleController(ski, { throttle: 1, brake: 0, steer: 0 }, dt);
  }
  assert.ok(boat.z > 40, `boat travelled ${boat.z} m`);
  assert.ok(Math.hypot(ski.vx, ski.vz) > Math.hypot(boat.vx, boat.vz), 'jet ski is faster');
  // Damage weakens thrust: a smoking boat accelerates slower.
  const hurt = createVehicleController('fishing-boat', { x: 0, z: 0, yaw: 0 },
    { integrity: .3 });
  const sound = createVehicleController('fishing-boat', { x: 0, z: 0, yaw: 0 });
  for (let i = 0; i < 300; i++) {
    stepVehicleController(hurt, { throttle: 1, brake: 0, steer: 0 }, dt);
    stepVehicleController(sound, { throttle: 1, brake: 0, steer: 0 }, dt);
  }
  assert.ok(hurt.z < sound.z, 'damaged boat lags');

  const flight = { landingAt: () => 60, canMoveTo: () => true, groundY: () => 60 };
  const heli = createVehicleController('helicopter-9d1986', { x: 0, y: 60, z: 0, yaw: 0 });
  for (let i = 0; i < 600; i++)
    stepVehicleController(heli, { throttle: 0, brake: 0, steer: 0, lift: 1 }, dt, { flight });
  assert.equal(heli.y, 84, 'terrain-relative ceiling through the controller');
  for (let i = 0; i < 600; i++)
    stepVehicleController(heli, { throttle: 0, brake: 0, steer: 0, lift: -1 }, dt, { flight });
  assert.equal(heli.grounded, true);
  assert.equal(heli.y, 60);
  assert.throws(() => stepVehicleController(heli,
    { throttle: 0, brake: 0, steer: 0, lift: 1 }, dt), /flight environment/);
});

test('F149 unavailable plane and unknown kinds are rejected', () => {
  assert.throws(() => createVehicleController('light-plane', { x: 0, z: 0, yaw: 0 }), /#205/);
  assert.throws(() => createVehicleController('bench', { x: 0, z: 0, yaw: 0 }), /Unknown/);
});

test('F149 review: disabled water craft cannot propel themselves backwards', () => {
  for (const id of ['fishing-boat', 'jet-ski', 'rescue-ship']) {
    const boat = createVehicleController(id, { x: 0, z: 0, yaw: 0 }, { integrity: 0 });
    for (let i = 0; i < 180; i++) stepVehicleController(boat, { throttle: 0, brake: 1, steer: 0 }, dt);
    assert.equal(Math.hypot(boat.x, boat.z), 0, id);
    assert.equal(boat.fuel, 1);
    const healthy = createVehicleController(id, { x: 0, z: 0, yaw: 0 });
    for (let i = 0; i < 180; i++) stepVehicleController(healthy, { throttle: 0, brake: 1, steer: 0 }, dt);
    assert.ok(healthy.z < -1, id + ' still reverses normally');
  }
});
