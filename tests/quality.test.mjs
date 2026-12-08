import test from 'node:test';
import assert from 'node:assert/strict';
import { createQualityController, parseQualityMode } from '../src/quality/index.ts';

function runner(mode) {
  const controller = createQualityController(mode);
  let time = 0;
  controller.sample(time);
  return { controller, feed(dt, ms) {
    for (let i = 0; i < Math.ceil(ms / dt); i++) controller.sample(time += dt);
    return controller.getTier();
  } };
}

test('sustained load steps down and only sustained headroom recovers one tier at a time', () => {
  const { feed } = runner();
  assert.equal(feed(28, 1000), 'high');
  assert.equal(feed(28, 1200), 'balanced');
  assert.equal(feed(28, 3100), 'low');
  assert.equal(feed(20, 8000), 'low'); // hysteresis range
  assert.equal(feed(16.7, 5200), 'balanced');
  assert.equal(feed(16.7, 5200), 'high');
});

test('a failed recovery holds off the next increase on an unchanged workload', () => {
  const { feed } = runner();
  assert.equal(feed(32, 2300), 'balanced');
  assert.equal(feed(16.7, 6500), 'high');
  assert.equal(feed(32, 3300), 'balanced');
  // Five fast windows alone would normally trigger a retry.
  assert.equal(feed(16.7, 10000), 'balanced');
  assert.equal(feed(16.7, 2500), 'high');
  assert.equal(feed(32, 3500), 'balanced');
  // Repeated failed recoveries back off further.
  assert.equal(feed(16.7, 20000), 'balanced');
  assert.equal(feed(16.7, 5000), 'high');
});

test('a paused tab, invalid cadence and a manual override do not trigger automatic changes', () => {
  const { controller, feed } = runner();
  assert.equal(feed(32, 1250), 'high');
  assert.equal(feed(1000, 1000), 'high');
  assert.equal(feed(32, 1200), 'high');
  controller.reset();
  controller.sample(Number.NaN);
  assert.equal(feed(32, 1200), 'high');
  assert.equal(controller.setMode('balanced'), 'balanced');
  assert.equal(feed(50, 20000), 'balanced');
  assert.equal(feed(16, 20000), 'balanced');
  assert.equal(controller.setMode('low'), 'low');
  assert.equal(controller.setMode('auto'), 'low');
  assert.equal(feed(16, 1500), 'low');
  assert.equal(parseQualityMode('balanced'), 'balanced');
  assert.equal(parseQualityMode('unknown'), undefined);
});
