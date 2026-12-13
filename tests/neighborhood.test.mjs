import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrangeSpill } from '../src/gameplay/oranges.ts';
import { ORANGE_SITE, ORANGE_FRUIT } from '../src/world/neighborhood-sites.ts';
import { ISLAND_TILE_SIZE, surfaceAt } from '../src/world/island.ts';

test('spilled oranges stay on the supermarket approach; helping is optional and cannot be repeated', () => {
  for (const point of [ORANGE_SITE.position, ...ORANGE_FRUIT]) {
    assert.equal(surfaceAt(point), 'concrete');
    assert.equal(Math.floor(point.x / ISLAND_TILE_SIZE), Math.floor(ORANGE_SITE.position.x / ISLAND_TILE_SIZE));
    assert.equal(Math.floor(point.z / ISLAND_TILE_SIZE), Math.floor(ORANGE_SITE.position.z / ISLAND_TILE_SIZE));
  }
  const last = ORANGE_FRUIT.at(-1), recipient = ORANGE_FRUIT.at(-2);
  const spill = createOrangeSpill();
  assert.equal(spill.sample().fruits.filter(f => f.shown).length, 6);
  assert.equal(spill.interact(last), false);
  spill.advance(9);
  assert.equal(spill.sample().fruits.filter(f => f.shown).length, 1);
  assert.equal(spill.action(last), 'pickup');
  assert.equal(spill.interact(last), true);
  assert.equal(spill.sample().phase, 'carried');
  assert.equal(spill.interact(recipient), true);
  assert.equal(spill.sample().phase, 'returned');
  assert.equal(spill.thanks(recipient), true);
  assert.equal(spill.interact(last), false);
  const skipped = createOrangeSpill();
  skipped.advance(22);
  assert.equal(skipped.interact(last), false);
  assert.equal(skipped.sample().phase, 'finished');
  assert.equal(skipped.sample().fruits.some(f => f.shown), false);
});

test('the angler lifts a fish out of the bay while the watcher stays on the pier', async () => {
  const { sampleAngler } = await import('../src/gameplay/angler.ts');
  const { ANGLER_POINT, ANGLER_WATER, ANGLER_WATCH, ANGLER_WATCH_START } = await import('../src/world/neighborhood-sites.ts');
  for (const point of [ANGLER_POINT, ANGLER_WATCH, ANGLER_WATCH_START]) assert.equal(surfaceAt(point), 'wood');
  assert.equal(surfaceAt(ANGLER_WATER), 'water');
  const before = sampleAngler(0), after = sampleAngler(5), end = sampleAngler(10);
  assert.equal(before.fish.shown, false);
  assert.ok(after.fish.shown && after.fish.y > 1);
  assert.ok(after.fish.z > before.fish.z);
  assert.equal(after.watcher.motion, 'idle');
  assert.deepEqual(end.watcher.x, before.watcher.x);
  assert.equal(end.fish.shown, false);
});
