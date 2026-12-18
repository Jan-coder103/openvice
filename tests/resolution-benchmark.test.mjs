import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolutionMetrics } from '../src/profiling/resolution.ts';

test('resolution metrics keep sparse GPU timings separate from CPU and interval data', () => {
  const summary = resolutionMetrics([
    { nextFrameMs: 17, gpuMs: { mainMs: 19, shadowPassMs: 1 }, cpuMs: { 'render-submission': 5 } },
    { nextFrameMs: 33, gpuMs: null, cpuMs: { 'render-submission': 7 } },
    { nextFrameMs: null, gpuMs: { mainMs: null, shadowPassMs: null }, cpuMs: { 'render-submission': 4 } },
  ]);
  assert.equal(summary.frames, 3);
  assert.equal(summary.fps, 40);
  assert.equal(summary.intervalsAtLeast25MsPct, 50);
  assert.equal(summary.intervalsMs.p95, 33);
  assert.equal(summary.gpuMainMs.samples, 1);
  assert.equal(summary.gpuMainMs.median, 19);
  assert.equal(summary.gpuShadowMs.median, 1);
  assert.equal(summary.gpuWholeRenderMs, null);
  assert.equal(summary.cpuSubmissionMs.samples, 3);
  assert.equal(resolutionMetrics([]).fps, null);
});
