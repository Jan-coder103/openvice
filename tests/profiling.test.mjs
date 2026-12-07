import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BENCHMARK_ROUTE_STEPS, createFrameProfiler, routeMovement, summarizeMilliseconds,
} from '../src/profiling/index.ts';

const measurements = { backend: 'webgl2', width: 900, height: 480,
  pixelRatio: 1.5, steps: 2, backlogSeconds: 0.02 };

function createFixture(mode) {
  let now = 0;
  const profiler = createFrameProfiler(mode, () => now);
  const tick = (time, movementSamples = 0, viewport = measurements) => {
    now = time;
    profiler.startFrame();
    const movement = Array.from({ length: movementSamples }, () => profiler.getMovement());
    assert.equal(profiler.measure('streaming', () => { now += 1; return 123; }), 123);
    profiler.measure('simulation', () => { now += 2; });
    profiler.measure('render', () => { now += 3; });
    profiler.endFrame(viewport);
    return movement;
  };
  return { profiler, tick };
}

test('manual profiling is off until toggled and records observed frame intervals and per-system CPU time', () => {
  const { profiler, tick } = createFixture('1');
  tick(0);
  assert.equal(profiler.phase(), 'idle');
  assert.equal(profiler.report(), null);
  assert.equal(profiler.getMovement(), null);
  profiler.start();
  tick(20);
  tick(40);
  tick(80);
  profiler.stop();
  const report = profiler.report();
  assert.equal(report.mode, 'manual');
  assert.equal(report.observedFps, 33.333);
  assert.deepEqual(report.intervalsMs, { samples: 2, mean: 30, median: 20, p95: 40, p99: 40, max: 40 });
  assert.equal(report.over60FpsBudget, 2);
  assert.equal(report.over30FpsBudget, 1);
  assert.equal(report.cpuFrameWorkMs.mean, 6);
  assert.equal(report.cpuSystemsMs.streaming.mean, 1);
  assert.equal(report.cpuSystemsMs.simulation.mean, 2);
  assert.equal(report.cpuSystemsMs.renderSubmission.mean, 3);
  assert.equal(report.simulationSteps, 6);
  assert.equal(report.maxBacklogMs, 20);
  profiler.start();
  assert.equal(profiler.phase(), 'recording');
  assert.equal(profiler.report(), null);
});

test('benchmark warms up then measures four fixed-step legs and a neutral settle period', () => {
  const { profiler, tick } = createFixture('benchmark');
  const idle = routeMovement(BENCHMARK_ROUTE_STEPS);
  assert.deepEqual(tick(0, 3), [idle, idle, idle]);
  assert.deepEqual(tick(1799, 1), [idle]);
  for (let i = 0; i < BENCHMARK_ROUTE_STEPS / 2; i++) {
    assert.deepEqual(tick(1800 + i * 33, 2), [routeMovement(i * 2), routeMovement(i * 2 + 1)]);
  }
  assert.equal(profiler.phase(), 'complete');
  const report = profiler.report();
  assert.equal(report.mode, 'main-foundation-route-v1');
  assert.equal(report.routeSteps, 360);
  assert.equal(report.simulationSteps, 360);
  assert.equal(report.intervalsMs.samples, 179);
  assert.deepEqual([0, 75, 150, 225].map(step => Object.keys(routeMovement(step)).find(key => routeMovement(step)[key])),
    ['moveRight', 'moveDown', 'moveLeft', 'moveUp']);
  assert.deepEqual(routeMovement(300), idle);
  assert.equal(profiler.getMovement(), null);
});

test('lost focus, changed drawing buffer and route timeout invalidate evidence', () => {
  const interrupted = createFixture('benchmark');
  interrupted.tick(0, 1);
  interrupted.profiler.cancel('blur');
  assert.equal(interrupted.profiler.reason(), 'blur');
  assert.equal(interrupted.profiler.report(), null);
  assert.equal(interrupted.profiler.getMovement(), null);

  const resized = createFixture('1');
  resized.profiler.start();
  resized.tick(10, 0, { ...measurements, drawingBuffer: { width: 1350, height: 720 } });
  resized.tick(20, 0, { ...measurements, drawingBuffer: { width: 1800, height: 960 } });
  assert.equal(resized.profiler.phase(), 'cancelled');
  assert.match(resized.profiler.reason(), /Viewport/);
  assert.equal(resized.profiler.report(), null);

  const slow = createFixture('benchmark');
  slow.tick(0);
  slow.tick(1800, 1);
  slow.tick(31801, 1);
  assert.equal(slow.profiler.phase(), 'cancelled');
  assert.match(slow.profiler.reason(), /route did not finish/i);
  assert.equal(slow.profiler.getMovement(), null);
  assert.equal(summarizeMilliseconds([]), null);
});
