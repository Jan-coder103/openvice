import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleInstance, UNDAMAGED_VEHICLE } from '../src/vehicles/index.ts';

const pose = { position: [1, 0, 3], yaw: Math.PI };
const definition = medium => ({ id: medium + '-fixture', model: medium + '-model', medium,
  size: [2, 1, 4], seats: [{ id: 'driver', role: 'driver' }, { id: 'passenger', role: 'passenger' }] });

test('land, water and air reuse the same exclusive seats and release contract', () => {
  for (const medium of ['land', 'water', 'air']) {
    const vehicle = createVehicleInstance('instance', definition(medium), pose);
    assert.deepEqual(vehicle.snapshot(), {
      id: 'instance', definition: medium + '-fixture', medium, pose, state: 'active', occupants: {}, damage: UNDAMAGED_VEHICLE,
    });
    assert(vehicle.occupy('driver', 'player'));
    assert.equal(vehicle.occupy('driver', 'other'), false);
    assert.equal(vehicle.occupy('passenger', 'player'), false);
    assert.equal(vehicle.occupy('unknown', 'other'), false);
    assert(vehicle.occupy('passenger', 'other'));
    assert.equal(vehicle.tryRelease(), false);
    assert.equal(vehicle.vacate('driver', 'other'), false);
    assert(vehicle.vacate('driver', 'player'));
    assert.equal(vehicle.tryRelease(), false);
    assert(vehicle.vacate('passenger', 'other'));
    assert(vehicle.tryRelease());
    assert(vehicle.tryRelease());
    assert.equal(vehicle.snapshot().state, 'released');
    assert.equal(vehicle.occupy('driver', 'player'), false);
  }
});

test('vehicle sessions validate data, copy spawn poses, and can explicitly tear down occupants', () => {
  const position = [1, 2, 3];
  const vehicle = createVehicleInstance('a', definition('land'), { position, yaw: 0 });
  position[0] = 100;
  assert.equal(vehicle.snapshot().pose.position[0], 1);
  assert(vehicle.occupy('driver', 'a'));
  const state = vehicle.snapshot();
  state.occupants.driver = 'forged';
  assert.equal(vehicle.snapshot().occupants.driver, 'a');
  vehicle.dispose();
  assert.deepEqual(vehicle.snapshot().occupants, {});
  assert.throws(() => createVehicleInstance('a', { ...definition('water'), size: [1,0,2] }, pose));
  assert.throws(() => createVehicleInstance('a', { ...definition('air'), seats: [] }, pose));
});
