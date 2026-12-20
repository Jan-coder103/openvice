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

test('F115 jet ski rental charges once, cannot stack and returns without refund', async () => {
  const { applyJetSkiAction } = await import('../src/gameplay/marina-charter.ts');
  const wallet = createWallet(MARINA_PRICES.jetSkiRent * 2);
  assert.deepEqual(applyJetSkiAction(false, 'rent-jet-ski', wallet.spend), { ok: true, rented: true });
  assert.equal(wallet.snapshot().balance, MARINA_PRICES.jetSkiRent);
  assert.deepEqual(applyJetSkiAction(true, 'rent-jet-ski', wallet.spend), { ok: false, reason: 'unavailable' });
  const noSpend = () => { throw Error('Return must not touch the wallet'); };
  assert.deepEqual(applyJetSkiAction(true, 'return-jet-ski', noSpend), { ok: true, rented: false });
  assert.deepEqual(applyJetSkiAction(false, 'return-jet-ski', noSpend), { ok: false, reason: 'unavailable' });
  const poor = createWallet(MARINA_PRICES.jetSkiRent - 1);
  assert.deepEqual(applyJetSkiAction(false, 'rent-jet-ski', poor.spend), { ok: false, reason: 'unaffordable' });
  assert.equal(poor.snapshot().balance, MARINA_PRICES.jetSkiRent - 1);
});
