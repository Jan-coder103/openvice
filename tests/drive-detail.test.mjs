import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDriveDetail } from '../src/profiling/drive-detail.ts';
import { upscalingDriveOrder } from '../src/profiling/resolution.ts';
import { createPerformanceTrace } from '../src/profiling/trace.ts';
import { measureRender } from '../src/rendering/render-timing.ts';

test('route detail bins by simulation step and retains the actual frame behind outliers', () => {
  const frame = (index, step, startMs, nextFrameMs, mainMs) => ({
    index, driveStep: step, startMs, nextFrameMs, gpuMs: { mainMs, shadowPassMs: null }, cpuMs: {},
    submittedMain: { blended: { draws: 1, triangles: 24 } }, passDrawCalls: { main: 1 }, collisionWait: false,
  });
  const a = [
    frame(0, 0, 0, 17, null), frame(1, 60, 17, 200, 17), frame(2, 61, 220, 17, 7),
    frame(3, 480, 237, null, 5),
  ];
  const b = [frame(0, 60, 0, 17, 14), frame(1, 61, 17, 17, null)];
  const detail = buildDriveDetail([
    { scale: 1, frames: a, events: [{ kind: 'chunk-mesh', id: 'tile', startMs: 21, durationMs: 40 }] },
    { scale: .75, frames: b, events: [] },
  ]);
  assert.equal(detail[0].sections.length, 8);
  assert.deepEqual(detail[0].sections.slice(0,3).map(s => s.frames), [2,1,0]);
  assert.equal(detail[0].sections[0].gpuMainMs.samples, 1);
  assert.equal(detail[0].sections[0].submittedMain.blended.triangles.median, 24);
  assert.equal(detail[0].sections[0].fullyAccountedMainFrames, 2);
  assert.equal(detail[0].sections[7].gpuMainMs.median, 5);
  assert.equal(detail[1].sections[1].gpuMainMs, null);
  const slow = detail[0].longestCallbackIntervals[0];
  assert.equal(slow.step, 60);
  assert.equal(slow.nextEntryGapMs, 203);
  assert.deepEqual(slow.events, [{ kind: 'chunk-mesh', id: 'tile', durationMs: 40 }]);
  assert.equal(detail[0].slowestMainGpuFrames[0].frame, 1);
});

test('draw accounting records submitted main groups only and restores the backend hook', () => {
  const world = { name: 'world', updateMatrixWorld() {} };
  const stats = { drawCalls: 0, triangles: 0 };
  const backend = { draw(_obj, triangles) { stats.drawCalls++; stats.triangles += triangles; } };
  const drawBefore = backend.draw;
  const renderer = { backend, info: {render: stats}, inspector: null, debug: {} };
  const trace = createPerformanceTrace('webgpu', false, () => 0);
  const surface = { transparent: false };
  trace.start(); trace.beginFrame(0, 'high'); trace.captureDriveStep(12);
  measureRender(renderer, world, trace, false, () => {
    renderer.inspector.beginRender('output', {}, null, null);
    renderer.inspector.beginRender('main', world, null, null);
    world.name = 'Shadow Map [ Test ]';
    renderer.inspector.beginRender('shadow', world, null, { texture: { name: 'ShadowMap' } });
    backend.draw({ material: surface, object: {} }, 300);
    renderer.inspector.finishRender();
    world.name = 'world';
    backend.draw({ material: surface, object: {} }, 40);
    backend.draw({ material: { transparent: true, blending: 1 }, object: {} }, 4);
    backend.draw({ material: {}, object: { isInstancedMesh: true } }, 60);
    renderer.inspector.finishRender();
    backend.draw({ material: {}, object: {} }, 2);
    renderer.inspector.finishRender();
  }, surface);
  assert.equal(backend.draw, drawBefore);
  assert.equal(renderer.inspector, null);
  assert.deepEqual(trace.report().frames[0].submittedMain, {
    surfaceShader: { draws: 1, triangles: 40 }, blended: { draws: 1, triangles: 4 },
    instanced: { draws: 1, triangles: 60 },
  });
  assert.deepEqual(trace.report().frames[0].passDrawCalls, { main: 3, shadow: 1, other: 1 });
});

test('the driving capture can extend its deadline without changing the trace default', () => {
  let now = 0;
  const trace = createPerformanceTrace('webgl2', false, () => now);
  trace.start(45_000);
  now = 30_000; trace.beginFrame(now, 'high');
  assert.equal(trace.active(), true);
  now = 45_000; trace.beginFrame(now, 'high');
  assert.equal(trace.active(), false);
  trace.start();
  now = 75_000; trace.beginFrame(now, 'high');
  assert.equal(trace.active(), false);
});

test('the upscaling drive measures five mirrored modes and keeps each route group separate', () => {
  const keys = upscalingDriveOrder.map(({scale, fsr}) => [scale, fsr]);
  const variants = [[1,false],[.75,false],[.75,true],[.5,false],[.5,true]];
  assert.deepEqual(keys, [...variants, ...[...variants].reverse()]);
  const detail = buildDriveDetail(upscalingDriveOrder.map(({scale, fsr}, i) => ({
    scale, fsr, events: [],
    frames: [{index: 0, driveStep: 1, startMs: 0, nextFrameMs: 17 + i,
      gpuMs: {mainMs: i + 1}, cpuMs: {}, collisionWait: false}],
  })));
  assert.deepEqual(detail.map(({scale, fsr}) => [scale, fsr]), variants);
  assert.deepEqual(detail.map(entry => entry.sections[0].frames), [2,2,2,2,2]);
  assert.deepEqual(detail.map(entry => entry.sections[0].gpuMainMs.max), [10,9,8,7,6]);
});
