import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gutterVertices, createRainPuddles, PUDDLE_RADIUS } from '../src/rendering/rain-puddles.ts';
import { boulevardGutterCenter, BOULEVARD_HALF_WIDTH, sampleIsland } from '../src/world/island.ts';
import { eastRoadCenter } from '../src/world/east-island.ts';

test('F073 gutter projection follows the authored boulevard on both islands', () => {
  const anchors = [[216, sampleIsland(216).spine], [278, sampleIsland(278).spine], [650, eastRoadCenter(650)], [1130, eastRoadCenter(1130)]];
  for (const [x, center] of anchors) {
    assert.ok(Math.abs(center - boulevardGutterCenter(x)) < 1e-8);
    const points = new Float32Array([x, 0, center - BOULEVARD_HALF_WIDTH, x, 0, center + BOULEVARD_HALF_WIDTH]);
    const [south, north] = gutterVertices(points);
    assert.ok(Math.abs(south + BOULEVARD_HALF_WIDTH) < .00004);
    assert.ok(Math.abs(north - BOULEVARD_HALF_WIDTH) < .00004);
  }
  assert.ok(Math.abs(boulevardGutterCenter(280.0001) - boulevardGutterCenter(279.9999)) < .001);
});

test('F073 puddle diagnostics clear when dry and limit their reach by graphics tier', () => {
  const layer = createRainPuddles();
  const focus = { x: 280, z: 0 };
  assert.equal(layer.snapshot().opacity, 0);
  for (const tier of Object.keys(PUDDLE_RADIUS)) {
    layer.update({ opacity: .5, seed: 2 }, focus, 31.5, tier, false);
    assert.deepEqual(layer.snapshot(), { opacity: .5, seed: 2, radius: PUDDLE_RADIUS[tier] });
  }
  layer.update({ opacity: 0, seed: 0 }, focus, 33, 'low', false);
  assert.equal(layer.snapshot().opacity, 0);
  assert.equal(layer.snapshot().seed, 0);
});
