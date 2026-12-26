import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTimeHardwareAdapter, createGpuTiming, gpuTimingDiagnostics } from '../src/rendering/gpu-timing.ts';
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
    cpuMs: { physics: .6 }, triangles: 1000, drawCalls: 10, quality: 'balanced', gpuMs: { mainMs: 2, shadowPassMs: null },
    fixedSteps: null, stepBacklogMs: null, stepCapHit: false, pipelineCalls: 0, materialBuilds: 0,
    otherSubmissionMs: null, renderCounters: null, renderCounterDeltas: null, shadowRefreshRequest: null, state: null, counts: null });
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


test('GPU timers fail closed on fallback and software adapters, not on masked vendors', () => {
  assert.equal(canTimeHardwareAdapter(undefined), false);
  // Firefox masks the vendor on real hardware; that alone must not block timing.
  assert.equal(canTimeHardwareAdapter({ isFallbackAdapter: false }), true);
  assert.equal(canTimeHardwareAdapter({ vendor: '', architecture: '', isFallbackAdapter: false }), true);
  assert.equal(canTimeHardwareAdapter({ vendor: 'intel' }), false);
  assert.equal(canTimeHardwareAdapter({ vendor: 'google', architecture: 'swiftshader', isFallbackAdapter: true }), false);
  assert.equal(canTimeHardwareAdapter({ vendor: 'amd', architecture: 'llvmpipe', isFallbackAdapter: false }), false);
  assert.equal(canTimeHardwareAdapter({ vendor: 'intel', architecture: 'gen-9', isFallbackAdapter: false }), true);
});

test('GPU timing diagnostics name the exact gate that failed', () => {
  const masked = { vendor: '', architecture: '', isFallbackAdapter: false };
  assert.deepEqual(gpuTimingDiagnostics(masked, true, true, ['timestamp-query', 'bgra8unorm-storage']), {
    available: true, reason: 'available',
    adapter: { vendor: null, architecture: null, device: null, description: null, isFallbackAdapter: false },
    features: ['bgra8unorm-storage', 'timestamp-query'], timestampQuery: true,
  });
  assert.equal(gpuTimingDiagnostics(undefined, true, true).reason, 'adapter-info-missing');
  assert.equal(gpuTimingDiagnostics({ isFallbackAdapter: true }, true, true).reason, 'fallback-adapter');
  assert.equal(gpuTimingDiagnostics({ vendor: 'google', architecture: 'swiftshader', isFallbackAdapter: false }, true, true).reason, 'software-adapter');
  assert.equal(gpuTimingDiagnostics(masked, false, true).reason, 'timestamp-query-missing');
  assert.equal(gpuTimingDiagnostics(masked, true, false).reason, 'timestamp-api-missing');
  assert.equal(gpuTimingDiagnostics(masked, true, true, [], false).reason, 'not-webgpu');
});

test('trace report carries GPU timing diagnostics and queue completion samples', () => {
  const diagnostics = gpuTimingDiagnostics({ vendor: 'intel', architecture: 'gen-9', isFallbackAdapter: false },
    true, true, ['timestamp-query']);
  const trace = createPerformanceTrace('webgpu', true, () => 0, diagnostics);
  trace.start();
  trace.beginFrame(0, 'high');
  trace.gpuSink()({ mainMs: 4, shadowPassMs: 1.5, queueDoneMs: 9.25 });
  trace.endFrame(100, 5);
  trace.stop();
  const report = trace.report();
  assert.equal(report.gpuTiming.status, 'sampled');
  assert.equal(report.gpuTiming.reason, 'available');
  assert.equal(report.gpuTiming.adapter.vendor, 'intel');
  assert.deepEqual(report.gpuTiming.features, ['timestamp-query']);
  assert.equal(report.gpuTiming.timestampQuery, true);
  assert.equal(report.frames[0].gpuMs.queueDoneMs, 9.25);
});

test('material builds link to the current frame and distinguish repeated keys from repeated live objects', () => {
  let now = 10;
  const trace = createPerformanceTrace('webgl2', false, () => now);
  const build = { pass: 'main', cacheKey: 42, objectId: 1, objectType: 'Mesh', assetId: 'deck', objectName: null,
    subjectId: 'pier', materialId: 3, materialType: 'MeshBasicMaterial', materialName: null, materialVersion: 0,
    objectSpecific: false, failed: false };
  trace.start();
  const old = trace.span();
  trace.materialBuild(old, ++now, build); // Not in a sampled frame.
  trace.beginFrame(11, 'high');
  const record = value => { const span = trace.span(); trace.materialBuild(span, now += 1.25, value); };
  record(build);
  record({ ...build, objectId: 9, objectSpecific: true });
  record({ ...build, objectId: 9 });
  trace.endFrame(42, 3);
  assert.equal(trace.report().frames[0].materialBuilds, 3);
  assert.deepEqual(trace.report().events.map(e => [e.kind, e.id, e.frameIndex, e.occurrence, e.durationMs]), [
    ['material-build', 'deck', 0, 'first-in-capture', 1.25],
    ['material-build', 'deck', 0, 'different-object', 1.25],
    ['material-build', 'deck', 0, 'same-object', 1.25],
  ]);
  trace.start();
  trace.beginFrame(20, 'high');
  trace.materialBuild(old, now, build);
  for (let i = 0; i <= TRACE_LIMITS.events; i++) record(build);
  trace.stop();
  const report = trace.report();
  assert.equal(report.events.length, TRACE_LIMITS.events);
  assert.equal(report.droppedEvents, 1);
  assert.equal(report.events[0].occurrence, 'first-in-capture');
});

test('trace records fixed steps, backlog, cap hits and a simulation summary', () => {
  let now = 0;
  const trace = createPerformanceTrace('webgl2', false, () => now);
  trace.start();
  trace.beginFrame(0, 'high');
  trace.fixedSteps(1, 2.5, false);
  trace.endFrame(100, 5);
  now += 50;
  trace.beginFrame(50, 'high');
  trace.fixedSteps(8, 41.667, true);
  trace.fixedSteps(Number.NaN, 0, false); // Invalid samples never overwrite a recorded outcome.
  trace.endFrame(100, 5);
  now += 17;
  trace.beginFrame(67, 'high');
  trace.endFrame(100, 5); // Unsampled frames stay null, not zero.
  trace.stop();
  const result = trace.report();
  assert.deepEqual(result.frames.map(f => [f.fixedSteps, f.stepBacklogMs, f.stepCapHit]), [
    [1, 2.5, false], [8, 41.667, true], [null, null, false],
  ]);
  assert.deepEqual(result.simulation, { sampledFrames: 2, totalFixedSteps: 9,
    maxFixedStepsPerFrame: 8, stepCapHitFrames: 1, maxStepBacklogMs: 41.667 });
});

test('trace derives other submission and renderer counter deltas per frame', () => {
  let now = 0;
  const trace = createPerformanceTrace('webgl2', false, () => now);
  const counters = (programs, geometries, textures, gpuBytes) =>
    ({ programs, geometries, textures, attributes: geometries * 2, uniformBuffers: programs, gpuBytes });
  trace.start();
  trace.beginFrame(0, 'high');
  trace.cpuElapsed('render-submission', 20);
  trace.cpuElapsed('main-pass-submission', 9);
  trace.cpuElapsed('shadow-pass-submission', 5);
  trace.cpuElapsed('scene-matrices', 2);
  trace.pipelineCall(); trace.pipelineCall();
  trace.endFrame(100, 5, 'high', counters(10, 40, 12, 1_000));
  now += 17;
  trace.beginFrame(17, 'high');
  trace.cpuElapsed('render-submission', 22.7);
  trace.cpuElapsed('main-pass-submission', 15);
  trace.endFrame(110, 6, 'high', counters(11, 43, 12, 1_400));
  trace.gap();
  now += 17;
  trace.beginFrame(34, 'high');
  trace.endFrame(110, 6, 'high', counters(11, 50, 13, 2_000));
  trace.stop();
  const [first, second, afterGap] = trace.report().frames;
  assert.equal(first.otherSubmissionMs, 4);
  assert.equal(first.pipelineCalls, 2);
  assert.equal(first.renderCounterDeltas, null); // First sampled frame is the baseline.
  assert.equal(second.otherSubmissionMs, 7.7); // Absent shadow/matrix spans count as unattributed.
  assert.deepEqual(second.renderCounterDeltas, { programs: 1, geometries: 3, textures: 0,
    attributes: 6, uniformBuffers: 1, gpuBytes: 400 });
  assert.equal(afterGap.renderCounterDeltas, null); // Gaps reset the baseline.
  assert.equal(afterGap.otherSubmissionMs, null);
});

test('shadow refresh summary counts observed pass frames, not unfulfilled timed requests', () => {
  const trace = createPerformanceTrace('webgl2', false, () => 0);
  trace.start();
  for (const [index, reason, submitted] of [
    [0, 'invalidated-or-refit', true], [1, 'interval-only', true],
    [2, null, true], [3, 'interval-only', false], [4, null, false],
  ]) {
    trace.beginFrame(index * 16, 'high');
    if (reason) trace.shadowRefresh(reason);
    if (submitted) trace.cpuElapsed('shadow-pass-submission', 0);
    trace.endFrame(1, 1);
  }
  assert.deepEqual(trace.report().shadowRefreshes,
    { framesWithShadowPass: 3, invalidatedOrRefit: 1, intervalOnly: 1, noTimedRequest: 1 });
  assert.equal(trace.report().frames[3].shadowRefreshRequest, 'interval-only');
  assert.equal(trace.report().frames[4].shadowRefreshRequest, null);
});

test('F013 WebGPU timing separates nested world, shadow and reconstruction passes', async () => {
  const world = { name: 'world' }, quad = { name: 'quad' }, shadow = { name: 'Shadow Map / sun' };
  const values = { world: 8, shadow: .5, output: .2, easu: 1.1, rcas: .7 };
  for (const [ids, expected] of [[['output', 'easu', 'rcas'], 2], [['output', 'easu', 'missing'], null], [[], 0]]) {
    const parent = { beginRender() {}, finishRender() {} };
    const renderer = { backend: {
      device: { adapterInfo: { isFallbackAdapter: false } },
      hasTimestampQuery: id => id in values,
      getTimestamp: id => values[id],
    }, inspector: parent, hasFeature: () => true, resolveTimestampsAsync: async () => 10.5 };
    const clock = createGpuTiming(renderer, true);
    const sample = await new Promise(resolve => clock.render(world, () => {
      for (const id of ids) renderer.inspector.beginRender(id, quad, null, null);
      renderer.inspector.beginRender('world', world, null, null);
      renderer.inspector.beginRender('shadow', shadow, null, { depthTexture: { name: 'Shadow / Depth' } });
    }, () => resolve, true));
    assert.deepEqual(sample, { mainMs: 8, mainPasses: 1, shadowPassMs: .5, postProcessMs: expected, postPasses: ids.length, queueDoneMs: null });
    assert.equal(renderer.inspector, parent);
    assert.equal(renderer.backend.trackTimestamp, false);
    clock.dispose();
  }
});

test('schema 2 trace carries build/device/flags context and per-frame feature state', () => {
  const trace = createPerformanceTrace('webgpu', true, () => 0);
  const context = { build: '1.2.3', userAgent: 'TestBrowser/1',
    device: { platform: 'TestOS', hardwareConcurrency: 8, deviceMemoryGb: 8,
      maxTouchPoints: 5, screenWidth: 2400, screenHeight: 1080, devicePixelRatio: 2.625 },
    flags: { backend: 'webgpu', bubble: true, wireframe: false } };
  trace.captureContext(context);
  trace.captureContext({ ...context, build: 'ignored' }); // First capture wins.
  trace.start();
  trace.beginFrame(0, 'high');
  trace.frameState({ wireframe: true,
    bubble: { enabled: true, occluded: true, strength: .98765 },
    tracks: { tier: 'high', feetSpawned: 12, tyresSpawned: 340 },
    ssr: 'active', weather: { precipitation: .5, asphaltWetness: .25 },
    phase: 'day', position: { x: 10.12345, y: 1, z: -20 }, seated: false, driving: true });
  trace.endFrame(100, 5);
  trace.beginFrame(17, 'high');
  trace.endFrame(100, 5); // Unsampled state stays null, not a stale copy.
  trace.stop();
  const report = trace.report();
  assert.equal(report.schema, 2);
  assert.deepEqual(report.context, context);
  assert.deepEqual(report.frames[0].state, { wireframe: true,
    bubble: { enabled: true, occluded: true, strength: .988 },
    tracks: { tier: 'high', feetSpawned: 12, tyresSpawned: 340 },
    ssr: 'active', weather: { precipitation: .5, asphaltWetness: .25 },
    phase: 'day', position: { x: 10.123, y: 1, z: -20 }, seated: false, driving: true });
  assert.equal(report.frames[1].state, null);
});

test('honest spans separate traffic, residents/police, streaming, render-sync and HUD', () => {
  const trace = createPerformanceTrace('webgl2', false, () => 0);
  trace.start(); trace.beginFrame(0, 'high');
  trace.cpuElapsed('view-preparation', 10);
  trace.cpuElapsed('traffic', 3);
  trace.cpuElapsed('residents-police', 2);
  trace.cpuElapsed('residents-police', 1); // Police call accumulates.
  trace.cpuElapsed('streaming', 2.5);
  trace.cpuElapsed('render-sync', 4);
  trace.cpuElapsed('hud-minimap', .5);
  trace.endFrame(100, 5); trace.stop();
  assert.deepEqual(trace.report().frames[0].cpuMs, { 'view-preparation': 10, traffic: 3,
    'residents-police': 3, streaming: 2.5, 'render-sync': 4, 'hud-minimap': .5 });
});

test('wireframe GPU timing sums face and line world passes', async () => {
  const world = { name: 'world' }, shadow = { name: 'Shadow Map [ sun ]' };
  const values = { faces: 6, lines: 2.5, shadow: .5 };
  const renderer = { backend: {
    device: { adapterInfo: { isFallbackAdapter: false } },
    hasTimestampQuery: id => id in values,
    getTimestamp: id => values[id],
  }, inspector: { beginRender() {}, finishRender() {} }, hasFeature: () => true,
  resolveTimestampsAsync: async () => 9 };
  const clock = createGpuTiming(renderer, true);
  const sample = await new Promise(resolve => clock.render(world, () => {
    renderer.inspector.beginRender('shadow', shadow, null, { texture: { name: 'ShadowMap' } });
    renderer.inspector.beginRender('faces', world, null, null);
    renderer.inspector.beginRender('lines', world, null, null);
  }, () => resolve));
  assert.deepEqual(sample, { mainMs: 8.5, mainPasses: 2, shadowPassMs: .5, queueDoneMs: null });
  clock.dispose();
});

test('draw groups sample every 8th frame, drive benches every frame', () => {
  const trace = createPerformanceTrace('webgpu', true, () => 0);
  trace.start();
  for (let i = 0; i < 10; i++) {
    trace.beginFrame(i * 17, 'high');
    assert.equal(trace.drawGroupsActive(), i % 8 === 0, `frame ${i}`);
    if (trace.drawGroupsActive()) trace.setSubmittedMain({ surfaceShader: { draws: 3, triangles: 900 } });
    trace.endFrame(1000, 10);
  }
  trace.beginFrame(200, 'high'); trace.captureDriveStep(1);
  assert.equal(trace.drawGroupsActive(), true);
  trace.setSubmittedMain({ instanced: { draws: 2, triangles: 40 } });
  trace.endFrame(1000, 10); trace.stop();
  const frames = trace.report().frames;
  assert.deepEqual(frames[0].submittedMain, { surfaceShader: { draws: 3, triangles: 900 } });
  assert.equal(frames[1].submittedMain, undefined);
  assert.deepEqual(frames[8].submittedMain, { surfaceShader: { draws: 3, triangles: 900 } });
  assert.deepEqual(frames[10].submittedMain, { instanced: { draws: 2, triangles: 40 } });
});

test('1 Hz load counters attach to sampled frames only', () => {
  const trace = createPerformanceTrace('webgpu', true, () => 0);
  trace.start(); trace.beginFrame(0, 'high');
  trace.frameCounts({ activeTiles: 16, residents: 15, trafficVehicles: 10, marketCast: 13, tracksActive: 120 });
  trace.endFrame(100, 5);
  trace.beginFrame(17, 'high'); trace.endFrame(100, 5); trace.stop();
  const frames = trace.report().frames;
  assert.deepEqual(frames[0].counts, { activeTiles: 16, residents: 15, trafficVehicles: 10, marketCast: 13, tracksActive: 120 });
  assert.equal(frames[1].counts, null);
});

test('audio span accumulates inside simulation', () => {
  const trace = createPerformanceTrace('webgl2', false, () => 0);
  trace.start(); trace.beginFrame(0, 'high');
  trace.cpuElapsed('simulation', 5);
  trace.cpuElapsed('audio', .4);
  trace.cpuElapsed('audio', .2);
  trace.endFrame(100, 5); trace.stop();
  assert.deepEqual(trace.report().frames[0].cpuMs, { simulation: 5, audio: .6 });
});

test('benchmark cutoff records the last callback gap without recording settling work', () => {
  let now = 0;
  const trace = createPerformanceTrace('webgl2', false, () => now);
  trace.start();
  trace.beginFrame(2500, 'high');
  now = 17;
  trace.beginFrame(2517, 'high');
  now = 367;
  trace.stopAtCallback(2867);
  assert.equal(trace.active(), false);
  assert.equal(trace.report().frames.length, 2);
  assert.equal(trace.report().frames[1].nextFrameMs, 350);
  assert.equal(trace.report().intervalsMs.max, 350);
});
