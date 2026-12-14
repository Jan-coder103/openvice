import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyMarinaAction, isMarinaCharter, MARINA_PRICES } from '../src/gameplay/marina-charter.ts';
import { createWallet } from '../src/gameplay/wallet.ts';

test('F084 only persists an owned or rented charter', () => {
  assert.equal(isMarinaCharter('owned'), true);
  assert.equal(isMarinaCharter('rented'), true);
  for (const invalid of [undefined, null, '', 'rental', 0, true, { charter: 'owned' }]) {
    assert.equal(isMarinaCharter(invalid), false);
  }
});

test('F084 private ownership charges once and survives refused actions', () => {
  const wallet = createWallet(MARINA_PRICES.buy * 2);
  assert.deepEqual(applyMarinaAction(null, 'buy', wallet.spend), { ok: true, charter: 'owned' });
  assert.equal(wallet.snapshot().balance, MARINA_PRICES.buy);
  for (const action of ['buy', 'rent', 'return']) {
    assert.deepEqual(applyMarinaAction('owned', action, wallet.spend), { ok: false, reason: 'unavailable' });
  }
  assert.equal(wallet.snapshot().balance, MARINA_PRICES.buy);
});

test('F084 a rental charges once, cannot be stacked and returns without a refund', () => {
  const wallet = createWallet(MARINA_PRICES.buy + MARINA_PRICES.rent);
  assert.deepEqual(applyMarinaAction(null, 'rent', wallet.spend), { ok: true, charter: 'rented' });
  for (const action of ['buy', 'rent']) {
    assert.deepEqual(applyMarinaAction('rented', action, wallet.spend), { ok: false, reason: 'unavailable' });
  }
  const noSpend = () => { throw Error('Return must not touch the wallet'); };
  assert.deepEqual(applyMarinaAction('rented', 'return', noSpend), { ok: true, charter: null });
  assert.deepEqual(applyMarinaAction(null, 'return', noSpend), { ok: false, reason: 'unavailable' });
  assert.equal(wallet.snapshot().balance, MARINA_PRICES.buy);
});

test('F084 insufficient funds cannot allocate the berth', () => {
  const wallet = createWallet(MARINA_PRICES.rent - 1);
  for (const action of ['buy', 'rent']) {
    assert.deepEqual(applyMarinaAction(null, action, wallet.spend), { ok: false, reason: 'unaffordable' });
  }
  assert.equal(wallet.snapshot().balance, MARINA_PRICES.rent - 1);
});
