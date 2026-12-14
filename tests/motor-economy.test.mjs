import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGarage } from '../src/gameplay/workshop.ts';
import { createWallet } from '../src/gameplay/wallet.ts';
import { decodeProgress } from '../src/gameplay/local-save.ts';
import { FULL_TANK, consumeFuel } from '../src/gameplay/fuel.ts';

test('a purchased car starts full and its checked-out fuel and title survive a reload', () => {
  const wallet = createWallet(200);
  const garage = createGarage(wallet.spend);
  assert.equal(garage.purchase('pickup'), true);
  assert.equal(wallet.snapshot().balance, 0);
  assert.equal(garage.retrieve(car => (car.fuel ?? FULL_TANK) === FULL_TANK), true);
  const fuel = consumeFuel(FULL_TANK, 1000);
  assert.equal(garage.updateDealerCheckout({ integrity: .85, paint: 'coral', fuel }), true);
  const raw = JSON.stringify({ version: 1, balance: wallet.snapshot().balance, place: null,
    completedDeliveries: [], vehicleDeliveries: 0, garage: garage.persistentSlot() });
  const checkpoint = decodeProgress(raw);
  assert.equal(checkpoint.garage.source, 'dealer:pickup');
  assert.equal(checkpoint.garage.fuel, fuel);
  const resumed = createGarage(createWallet(checkpoint.balance).spend);
  assert.equal(resumed.store(checkpoint.garage.source, checkpoint.garage), true);
  assert.equal(resumed.retrieve(car => car.fuel === fuel && car.integrity === .85), true);
  assert.equal(resumed.retrieve(() => assert.fail('Duplicated owned car')), false);
  resumed.releaseCheckout();
  assert.equal(resumed.snapshot().checkedOut, false);
  assert.equal(resumed.persistentSlot().fuel, fuel);
});
