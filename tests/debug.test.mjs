import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFrameMeter } from '../src/debug/index.ts';

test('R023 frame meter counts delivered intervals, not draws or sample endpoints', () => {
  const meter = createFrameMeter();
  for (let time = 0; time < 250; time += 25) assert.equal(meter(time), undefined);
  assert.deepEqual(meter(250), { fps: 40, frameMs: 25 });
  for (let time = 300; time < 500; time += 50) assert.equal(meter(time), undefined);
  assert.deepEqual(meter(500), { fps: 20, frameMs: 50 });
});

test('R023 frame meter resets on invalid clock ordering without reporting bogus FPS', () => {
  const meter = createFrameMeter(100);
  assert.equal(meter(300), undefined);
  assert.equal(meter(NaN), undefined);
  assert.equal(meter(250), undefined);
  assert.deepEqual(meter(350), { fps: 10, frameMs: 100 });
});
