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

test('the driving benchmark controller corrects lane offset and regulates speed', async () => {
  const { resolutionDriveControls, DRIVE_TARGET_MPS, DRIVE_LANE_OFFSET } = await import('../src/profiling/resolution-route.ts');
  const { eastRoadCenter } = await import('../src/world/east-island.ts');
  const x = 1176, center = eastRoadCenter(x) + DRIVE_LANE_OFFSET;
  const fromRest = resolutionDriveControls(x, center, Math.PI / 2, 0);
  assert.equal(fromRest.throttle, 1);
  assert.equal(fromRest.brake, 0);
  assert.ok(resolutionDriveControls(x, center + 2, Math.PI / 2, DRIVE_TARGET_MPS).steer > 0);
  assert.ok(resolutionDriveControls(x, center - 2, Math.PI / 2, DRIVE_TARGET_MPS).steer < 0);
  const tooFast = resolutionDriveControls(x, center, Math.PI / 2, DRIVE_TARGET_MPS + 3);
  assert.ok(tooFast.brake > 0);
  assert.equal(tooFast.throttle, 0);
});

test('ground comparison is a mirrored full-resolution 20 second Downtown route', async () => {
  const { groundDriveOrder } = await import('../src/profiling/resolution.ts');
  const { GROUND_DRIVE_STEPS, GROUND_DRIVE_TARGET_MPS, groundDriveCar, driveLaneError } = await import('../src/profiling/resolution-route.ts');
  assert.deepEqual(groundDriveOrder.map(v => v.ground), ['original', 'maps', 'optimized', 'optimized', 'maps', 'original']);
  assert.ok(groundDriveOrder.every(v => v.scale === 1 && !v.fsr));
  assert.equal(GROUND_DRIVE_STEPS / 60, 20);
  assert.ok(driveLaneError(groundDriveCar.x, groundDriveCar.z) < 1e-10);
  assert.ok(groundDriveCar.x + GROUND_DRIVE_STEPS / 60 * GROUND_DRIVE_TARGET_MPS < 1316);
});


test('ground export keeps raw timing and sparse backend GPU samples without render counters', async () => {
  const { groundFrameSamples } = await import('../src/profiling/resolution.ts');
  const f = { index: 4, startMs: 120, nextFrameMs: 33, gpuMs: { renderMs: 21 },
    cpuMs: {'render-submission': 8, simulation: 3}, fixedSteps: 2, collisionWait: false, renderCounters: { objects: 4 } };
  assert.deepEqual(groundFrameSamples([f]), [{ index: 4, startMs: 120, nextFrameMs: 33, gpuMs: { renderMs: 21 },
    cpuSubmissionMs: 8, fixedSteps: 2, collisionWait: false }]);
});
