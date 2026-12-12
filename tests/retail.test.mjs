import assert from 'node:assert/strict';
import test from 'node:test';
import { createRetailClock, sampleRetail, createRetailCast } from '../src/gameplay/retail.ts';
import { MARKET_RETAIL, CAFE_RETAIL } from '../src/gameplay/island-retail.ts';
import { getIslandInterior } from '../src/world/island-interiors.ts';
import { isInsideBuildingSolid, surfaceAt } from '../src/world/island.ts';

function verifyRoute(site, room) {
  for (const route of site.routes) for (const leg of route) {
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const point = { x: leg.from.x + (leg.to.x - leg.from.x) * t, z: leg.from.z + (leg.to.z - leg.from.z) * t };
      if (leg.zone === 'exterior') {
        assert.ok(['concrete', 'grass'].includes(surfaceAt(point)), JSON.stringify(point));
        assert.equal(isInsideBuildingSolid(point, .22), false, JSON.stringify(point));
      } else {
        for (const box of room.boxes) {
          if (!box.solid || box.position.y <= 0) continue;
          // The seated pose is intentionally aligned to the chair.
          if (leg.activity === 'sit' && box.halfExtents.y < .28 || (leg.activity === 'carry' && box.halfExtents.y === .235 && point.z === box.position.z)) continue;
          const hits = Math.abs(point.x - box.position.x) < box.halfExtents.x + .21
            && Math.abs(point.z - box.position.z) < box.halfExtents.z + .21;
          assert.equal(hits, false, JSON.stringify({ point, box, leg }));
        }
      }
    }
  }
}

test('supermarket shopper crosses the portal both ways with one stable identity and clear aisle routes', () => {
  const site = MARKET_RETAIL;
  verifyRoute(site, getIslandInterior(site.id));
  const first = site.routes[0][0].seconds;
  const last = site.routes[0].slice(0, -1).reduce((sum, leg) => sum + leg.seconds, 0);
  const shopper = (t, zone) => sampleRetail(site, t, zone).find(actor => actor.id.endsWith(':customer'));
  assert.equal(shopper(first - .01, 'exterior').id, shopper(first + .01, 'interior').id);
  assert.equal(shopper(first - .01, 'interior'), undefined);
  assert.equal(shopper(first + .01, 'exterior'), undefined);
  assert.equal(shopper(last - .01, 'interior').id, shopper(last + .01, 'exterior').id);
  const clock = createRetailClock();
  clock.advance(site.id, first + .1);
  clock.advance(undefined, 20);
  assert.equal(clock.seconds(site.id), first + .1);
});

test('retail cast removes absent actors and releases remaining figures exactly once', () => {
  const live = new Set(), gone = [];
  const cast = createRetailCast({ addResident(id) {
    assert.equal(live.has(id), false);
    live.add(id);
    return { move() {}, dispose() { assert.ok(live.delete(id)); gone.push(id); } };
  } });
  cast.update(sampleRetail(MARKET_RETAIL, 1, 'exterior'));
  cast.update(sampleRetail(MARKET_RETAIL, 1, 'exterior'));
  assert.equal(live.size, 1);
  cast.update([]);
  cast.dispose();
  assert.equal(live.size, 0);
  assert.deepEqual(gone, ['supermarket:customer']);
});

test('café alternates a counter order followed by sitting or taking a cup outside', () => {
  const café = CAFE_RETAIL;
  verifyRoute(café, getIslandInterior(café.id));
  const inside = new Set(), outside = new Set();
  for (let t = 0; t < 55; t += .2) {
    const interior = sampleRetail(café, t, 'interior');
    const exterior = sampleRetail(café, t, 'exterior');
    assert.equal(interior[0].activity, 'staff');
    assert.ok(interior.length + exterior.length <= 2);
    for (const actor of interior) inside.add(actor.activity);
    for (const actor of exterior) if (actor.pose.retailDrink) outside.add(actor.activity);
  }
  assert.ok(inside.has('order') && inside.has('sit'));
  assert.ok(outside.has('carry'));
});
