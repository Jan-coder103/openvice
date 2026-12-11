import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTimeHardwareAdapter } from '../src/rendering/gpu-timing.ts';
import { createPerformanceTrace, frameSummary, TRACE_LIMITS } from '../src/profiling/trace.ts';

test('detailed trace correlates CPU, elapsed model events, GPU, and next presentation interval without summing them', () => {
  let now = 100;
  const trace = createPerformanceTrace('webgpu', true, () => now);
  assert.equal(trace.span(), undefined);
  trace.start();
  const download = trace.span();
  trace.beginFrame(90, 'high');
  const gpu = trace.gpuSink();
  trace.collisionWait(true); trace.collisionWait(true);
  now += .6;
  trace.cpu('physics', 100);
  trace.endFrame(1000, 10, 'balanced');
  now += 42;
  trace.beginFrame(132, 'balanced');
  trace.collisionWait(false);
  trace.event('vegetation-download', 'palm', download);
  trace.endFrame(1010, 11);
  trace.stop();
  gpu({ mainMs: 2, shadowPassMs: null });
  const result = trace.report();
  assert.equal(result.intervalsMs.p99, 42);
  assert.equal(result.intervalsMs.over33_3ms, 1);
  assert.deepEqual(result.frames[0], { index: 0, startMs: 0, nextFrameMs: 42, collisionWait: true,
    cpuMs: { physics: .6 }, triangles: 1000, drawCalls: 10, quality: 'balanced', gpuMs: { mainMs: 2, shadowPassMs: null } });
  assert.equal(result.frames[1].nextFrameMs, null);
  assert.equal(result.events.filter(event => event.kind === 'collision-wait').length, 1);
  assert.deepEqual(result.events[1], { kind: 'vegetation-download', id: 'palm', startMs: 0, durationMs: 42.6 });
});

test('trace bounds retention and recording duration and excludes pause and stale asynchronous completion', () => {
  let now = 0;
  const trace = createPerformanceTrace('webgl2', false, () => now);
  trace.start();
  const stale = trace.span();
  trace.beginFrame(0, 'low');
  trace.gap();
  now = 10;
  trace.start();
  trace.event('building-decode', 'old', stale);
  trace.beginFrame(0, 'low');
  trace.gap();
  trace.beginFrame(8_000, 'low');
  for (let i = 0; i < TRACE_LIMITS.events + 1; i++) trace.event('chunk-unload', '1');
  now += TRACE_LIMITS.milliseconds;
  trace.beginFrame(8_050, 'low');
  const report = trace.report();
  assert.equal(trace.active(), false);
  assert.equal(report.gpuTiming.status, 'unavailable');
  assert.equal(report.frames[0].nextFrameMs, null);
  assert.equal(report.frames[1].nextFrameMs, 50);
  assert.equal(report.events.length, TRACE_LIMITS.events);
  assert.equal(report.droppedEvents, 1);
  assert.ok(report.events.every(event => event.kind === 'chunk-unload'));
  assert.equal(frameSummary([1000 / 60, 16.7, 1000 / 30, 33.4]).over16_7ms, 3);
  assert.equal(frameSummary([1000 / 60, 16.7, 1000 / 30, 33.4]).over33_3ms, 1);
});


test('GPU timers fail closed on software and unclassified adapters', () => {
  assert.equal(canTimeHardwareAdapter(undefined), false);
  assert.equal(canTimeHardwareAdapter({ isFallbackAdapter: false }), false);
  assert.equal(canTimeHardwareAdapter({ vendor: 'intel' }), false);
  assert.equal(canTimeHardwareAdapter({ vendor: 'google', architecture: 'swiftshader', isFallbackAdapter: true }), false);
  assert.equal(canTimeHardwareAdapter({ vendor: 'amd', architecture: 'llvmpipe', isFallbackAdapter: false }), false);
  assert.equal(canTimeHardwareAdapter({ vendor: 'intel', architecture: 'gen-9', isFallbackAdapter: false }), true);
});
