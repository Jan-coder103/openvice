import assert from 'node:assert/strict';
import test from 'node:test';
import { createGoldenPalms, GOLDEN_PALMS, GOLDEN_PALM_RANGE, GOLDEN_PALM_REWARD }
  from '../src/gameplay/golden-palms.ts';
import { isInsideBuildingSolid, surfaceAt } from '../src/world/island.ts';

test('F119: twenty palms, ten per island, reachable and separated', () => {
  assert.equal(GOLDEN_PALMS.length, 20);
  assert.equal(new Set(GOLDEN_PALMS.map(site => site.id)).size, 20);
  assert.equal(GOLDEN_PALMS.filter(site => site.x < 400).length, 10);
  assert.equal(GOLDEN_PALMS.filter(site => site.x >= 560).length, 10);
  for (const site of GOLDEN_PALMS) {
    assert.notEqual(surfaceAt(site), 'water', site.id);
    assert.equal(isInsideBuildingSolid(site, .35), false, site.id);
  }
  for (let i = 0; i < GOLDEN_PALMS.length; i++)
    for (let j = i + 1; j < GOLDEN_PALMS.length; j++)
      assert.ok(Math.hypot(GOLDEN_PALMS[i].x - GOLDEN_PALMS[j].x,
        GOLDEN_PALMS[i].z - GOLDEN_PALMS[j].z) > 20);
});

test('F119: walk-through collection pays once and counts up', () => {
  const rewards = [];
  const palms = createGoldenPalms(reward => { rewards.push(reward); return true; });
  const site = GOLDEN_PALMS[0];
  assert.equal(palms.collect({ x: site.x + GOLDEN_PALM_RANGE + .1, z: site.z }), null);
  assert.equal(palms.collect(site)?.id, site.id);
  assert.equal(palms.collect(site), null);
  assert.deepEqual(rewards, [{ id: `golden-palm:${site.id}`,
    amount: GOLDEN_PALM_REWARD, label: 'Golden palm · 1/20' }]);
  assert.deepEqual(palms.snapshot(),
    { collected: [site.id], count: 1, total: 20 });
});

test('F119: restored IDs hide palms, unknown IDs are dropped', () => {
  const palms = createGoldenPalms(() => true,
    [GOLDEN_PALMS[1].id, 'no-such-palm', GOLDEN_PALMS[1].id]);
  assert.equal(palms.snapshot().count, 1);
  assert.equal(palms.collect(GOLDEN_PALMS[1]), null);
});

test('F119: failed credit does not mark the palm collected', () => {
  const palms = createGoldenPalms(() => false);
  assert.equal(palms.collect(GOLDEN_PALMS[2]), null);
  assert.equal(palms.snapshot().count, 0);
});
