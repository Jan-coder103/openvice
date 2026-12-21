import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarket, marketSchedule, sampleMarketCast, MARKET_ITEMS, MARKET_VENDORS }
  from '../src/gameplay/market.ts';
import { insideMarketFootprint, MARKET, MARKET_STALLS, MARKET_TRUCKS }
  from '../src/world/market.ts';
import { CIVIC } from '../src/world/civic-square.ts';

test('F120: Saturday market, dawn and day only, weekly cycle', () => {
  assert.deepEqual(marketSchedule(0, 'dawn'),
    { weekday: 'Saturday', marketDay: true, open: true, nextMarketInDays: 0 });
  assert.equal(marketSchedule(0, 'day').open, true);
  assert.equal(marketSchedule(0, 'dusk').open, false);
  assert.equal(marketSchedule(0, 'night').open, false);
  assert.deepEqual(marketSchedule(1, 'day'),
    { weekday: 'Sunday', marketDay: false, open: false, nextMarketInDays: 6 });
  assert.equal(marketSchedule(6, 'day').nextMarketInDays, 1);
  assert.equal(marketSchedule(7, 'day').open, true);
  assert.equal(marketSchedule(-3, 'day').weekday, 'Saturday');
});

test('F120: stalls and trucks fit the square, fountain stays clear', () => {
  assert.equal(MARKET_STALLS.length, 4);
  assert.equal(MARKET_TRUCKS.length, 3);
  assert.equal(MARKET_STALLS.filter(stall => stall.kind === 'fruit').length, 2);
  assert.equal(MARKET_STALLS.filter(stall => stall.kind === 'fish').length, 2);
  for (const site of [...MARKET_STALLS, ...MARKET_TRUCKS]) {
    assert.ok(site.bounds.min.x >= CIVIC.plaza.l, site.id);
    assert.ok(site.bounds.max.x <= CIVIC.plaza.r, site.id);
    assert.ok(site.bounds.min.z >= CIVIC.plaza.n, site.id);
    assert.ok(site.bounds.max.z <= CIVIC.plaza.s, site.id);
    assert.equal(insideMarketFootprint(site.counter), false, site.id);
    assert.equal(insideMarketFootprint(site.center), true, site.id);
  }
  assert.equal(insideMarketFootprint(CIVIC.fountain), false);
  assert.equal(insideMarketFootprint(MARKET.preview), false);
});

test('F120: every vendor sells two healing items', () => {
  assert.equal(MARKET_VENDORS.length, 7);
  for (const vendor of MARKET_VENDORS) {
    assert.equal(vendor.items.length, 2, vendor.id);
    for (const item of vendor.items) {
      assert.ok(item.price > 0 && item.heal > 0, item.id);
    }
  }
  assert.equal(new Set(MARKET_ITEMS.map(item => item.id)).size, MARKET_ITEMS.length);
});

test('F120: buying spends, heals, and refuses full health or empty wallet', () => {
  let cash = 20, healed = 0;
  const market = createMarket(
    amount => cash >= amount ? (cash -= amount, true) : false,
    amount => healed += amount);
  const result = market.buy('burger', { current: 50, max: 100 });
  assert.equal(result.ok, true);
  assert.equal(cash, 9);
  assert.equal(healed, 35);
  assert.deepEqual(market.buy('burger', { current: 100, max: 100 }),
    { ok: false, reason: 'full' });
  assert.deepEqual(market.buy('catch-of-the-day', { current: 50, max: 100 }),
    { ok: false, reason: 'unaffordable' });
  assert.deepEqual(market.buy('nope', { current: 50, max: 100 }),
    { ok: false, reason: 'unknown' });
  assert.equal(cash, 9);
});

test('F120: cast has seven vendors and six browsing visitors', () => {
  const cast = sampleMarketCast(12.5);
  assert.equal(cast.length, 13);
  assert.equal(cast.filter(actor => actor.vendor).length, 7);
  assert.equal(new Set(cast.map(actor => actor.id)).size, 13);
  for (const actor of cast) {
    assert.ok(actor.pose.x >= MARKET.bounds.min.x - 1, actor.id);
    assert.ok(actor.pose.x <= MARKET.bounds.max.x + 1, actor.id);
  }
});
