import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BENCHMARK_ROUTE_STEPS, routeMovement, summarizeMilliseconds,
} from '../src/profiling/index.ts';

test('route movement walks four fixed-step legs then settles idle', () => {
  assert.equal(BENCHMARK_ROUTE_STEPS, 360);
  assert.deepEqual([0, 75, 150, 225].map(step => Object.keys(routeMovement(step)).find(key => routeMovement(step)[key])),
    ['moveRight', 'moveDown', 'moveLeft', 'moveUp']);
  assert.deepEqual(routeMovement(300), { moveUp: false, moveDown: false, moveLeft: false, moveRight: false });
  assert.deepEqual(routeMovement(BENCHMARK_ROUTE_STEPS), routeMovement(300));
});

test('millisecond summaries report the frame tail', () => {
  assert.equal(summarizeMilliseconds([]), null);
  assert.deepEqual(summarizeMilliseconds([40, 20]),
    { samples: 2, mean: 30, median: 20, p95: 40, p99: 40, max: 40 });
});
