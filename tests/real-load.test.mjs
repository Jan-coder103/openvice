import test from 'node:test';
import assert from 'node:assert/strict';
import { realLoadMetrics } from '../src/profiling/real-load.ts';

test('real-load metrics lead with the frame tail and keep missing GPU samples missing', () => {
  const frame = (nextFrameMs, extra = {}) => ({ nextFrameMs, cpuMs: { traffic: 1, streaming: 2 },
    gpuMs: null, drawCalls: 100, triangles: 50000, materialBuilds: 0, collisionWait: false, ...extra });
  const metrics = realLoadMetrics({
    frames: [frame(16), frame(17, { gpuMs: { mainMs: 10, shadowPassMs: 1 }, materialBuilds: 2 }),
      frame(40, { collisionWait: true }), frame(null)],
    events: [{ kind: 'chunk-activate' }, { kind: 'chunk-unload' }],
    droppedEvents: 3,
  });
  assert.equal(metrics.frames, 4);
  assert.equal(metrics.intervalsMs.p95, 40);
  assert.equal(metrics.intervalsMs.max, 40);
  assert.equal(metrics.over16_7ms, 2);
  assert.equal(metrics.over33_3ms, 1);
  assert.equal(metrics.gpuMainMs.median, 10);
  assert.equal(metrics.gpuShadowMs.samples, 1);
  assert.equal(metrics.cpuMs.traffic.mean, 1);
  assert.equal(metrics.cpuMs['render-sync'], null);
  assert.equal(metrics.materialBuilds, 2);
  assert.equal(metrics.collisionWaitFrames, 1);
  assert.equal(metrics.chunkActivations, 1);
  assert.equal(metrics.droppedEvents, 3);
});
