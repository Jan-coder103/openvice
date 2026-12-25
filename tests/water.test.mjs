import test from 'node:test';
import assert from 'node:assert/strict';
import { PHASE_SECONDS, sampleDayNight } from '../src/rendering/day-night.ts';
import { terrainFacing } from '../src/rendering/terrain-light.ts';
import { createWaterLayer, WATER_DETAIL, waterDepthFactor, waterGlitterStrength } from '../src/rendering/water.ts';

const tri = y => new Float32Array([0, y, 0, 4, y, 0, 0, y, 4]);

test('F091 terrain water attribute encodes depth, dry stays zero', () => {
  assert.deepEqual([...terrainFacing(tri(0)).water], [0, 0, 0]);
  assert.deepEqual([...terrainFacing(tri(.5)).water], [0, 0, 0]);
  const shelf = terrainFacing(tri(-.15)).water;
  assert.ok(shelf.every(v => v === 1));
  const shallows = terrainFacing(tri(-.13)).water;
  assert.ok(shallows.every(v => v > .8 && v < .9));
  const harbor = terrainFacing(tri(-.09)).water;
  assert.ok(harbor.every(v => v > .55 && v < .65));
  // F123 pit lake surface is water; dry pit geometry below grade is not.
  assert.ok(terrainFacing(tri(-7)).water.every(v => v > .8 && v < .9));
  assert.deepEqual([...terrainFacing(tri(-7.2)).water], [0, 0, 0]);
  assert.deepEqual([...terrainFacing(tri(-2.4)).water], [0, 0, 0]);
  // A triangle poking above grade is land, never half-water.
  const mixed = new Float32Array([0, -.15, 0, 4, .1, 0, 0, -.15, 4]);
  assert.deepEqual([...terrainFacing(mixed).water], [0, 0, 0]);
});

test('F091 depth ramp is monotonic and bounded', () => {
  assert.equal(waterDepthFactor(0), 0);
  assert.equal(waterDepthFactor(.45), 0);
  assert.equal(waterDepthFactor(1), 1);
  assert.equal(waterDepthFactor(2), 1);
  let previous = 0;
  for (let depth = .45; depth <= 1; depth += .05) {
    const value = waterDepthFactor(depth);
    assert.ok(value >= previous && value <= 1);
    previous = value;
  }
});

test('F091 glitter peaks at low sun, stays subtle at midday and night', () => {
  const [dawn, day, dusk, night] = [0, 1, 2, 3].map(i => sampleDayNight(i * PHASE_SECONDS));
  const strengths = [dawn, day, dusk, night].map(waterGlitterStrength);
  assert.ok(strengths.every(v => v > 0 && v < 1));
  assert.ok(waterGlitterStrength(dawn) > waterGlitterStrength(day));
  assert.ok(waterGlitterStrength(dusk) > waterGlitterStrength(day));
  assert.ok(waterGlitterStrength(night) > waterGlitterStrength(day));
  assert.ok(waterGlitterStrength(day) < .25);
});

test('F091 quality tiers scale detail and rain damps glitter', () => {
  assert.equal(WATER_DETAIL.low, 0);
  assert.ok(WATER_DETAIL.balanced > 0 && WATER_DETAIL.balanced < WATER_DETAIL.high);
  const water = createWaterLayer();
  const day = sampleDayNight(PHASE_SECONDS);
  water.update(day, 10, 'high', 0, false);
  assert.equal(water.snapshot().detail, 1);
  const dryGlitter = water.snapshot().glitter;
  water.update(day, 11, 'low', 1, false);
  assert.equal(water.snapshot().detail, 0);
  assert.equal(water.snapshot().rain, 1);
  assert.ok(water.snapshot().glitter < dryGlitter);
  water.update(day, 12, 'balanced', 5, true);
  assert.equal(water.snapshot().detail, WATER_DETAIL.balanced);
  assert.equal(water.snapshot().rain, 1);
});

test('F091 foam detail packs deterministic breakup and lace into one opaque tile', async () => {
  const { buildOceanDetail } = await import('../src/rendering/ocean-detail.ts');
  const bytes = buildOceanDetail();
  assert.equal(bytes.length, 128 * 128 * 4);
  assert.deepEqual(bytes, buildOceanDetail());
  assert.ok(bytes.some((value, i) => i % 4 === 1 && value === 0));
  assert.ok(bytes.some((value, i) => i % 4 === 1 && value > 218));
  assert.ok(bytes.every((value, i) => i % 4 !== 3 || value === 255));
});

test('F013 ocean flight follows the same authored shoreline at every progress', async () => {
  const { oceanCamera } = await import('../src/profiling/ocean-comparison.ts');
  const { sampleIsland } = await import('../src/world/island.ts');
  const start = oceanCamera(0), midpoint = oceanCamera(.5), end = oceanCamera(1);
  assert.equal(end.x - start.x, 36);
  assert.equal(midpoint.x - start.x, 18);
  for (const point of [start, midpoint, end]) {
    assert.ok(Math.abs(sampleIsland(point.x).ocean - point.z - 3.4) < 1e-9);
  }
  assert.deepEqual(oceanCamera(-10), start);
  assert.deepEqual(oceanCamera(10), end);
});
