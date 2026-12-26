import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPassAccounting, measureRender } from '../src/rendering/render-timing.ts';
import { createWebGlTiming } from '../src/rendering/webgl-timing.ts';

test('main and shadow submission exclude nested passes and matrix traversal', () => {
  let now = 0;
  const measured = [];
  const passes = createPassAccounting((kind, ms) => measured.push([kind, ms]), () => now);
  passes.begin('main-pass-submission');
  now = 2; passes.matrices(2);
  now = 5; passes.begin('shadow-pass-submission');
  now = 6; passes.matrices(1);
  now = 8; passes.end();
  now = 9; passes.begin(null);
  now = 10; passes.end();
  now = 12; passes.end();
  assert.deepEqual(measured, [
    ['scene-matrices', 2], ['scene-matrices', 1], ['shadow-pass-submission', 2], ['main-pass-submission', 6],
  ]);
});

test('recording hooks restore originals even if render throws', () => {
  const calls = [];
  const world = Object.create({ updateMatrixWorld() { assert.equal(this, world); calls.push('matrix'); } });
  const backend = Object.create({
    createProgram(value) { assert.equal(this, backend); return value; },
    createRenderPipeline() { return this.createProgram('nested'); },
  });
  const oldInspector = {};
  const renderer = { inspector: oldInspector, backend, info: { render: { drawCalls: 0 } }, debug: { onNodeBuilderCreated: null } };
  const crash = new Error('test render failure');
  const trace = { cpuElapsed: kind => calls.push(kind), cpu: kind => calls.push(kind),
    pipelineCall: () => calls.push('pipeline-call') };
  assert.throws(() => measureRender(renderer, world, trace, true, () => {
    renderer.inspector.beginRender('main', world, {}, null);
    world.updateMatrixWorld(true);
    assert.equal(backend.createRenderPipeline(), 'nested');
    throw crash;
  }), error => error === crash);
  assert.equal(renderer.inspector, oldInspector);
  assert.equal(Object.hasOwn(world, 'updateMatrixWorld'), false);
  assert.equal(Object.hasOwn(backend, 'createProgram'), false);
  assert.equal(Object.hasOwn(backend, 'createRenderPipeline'), false);
  assert.deepEqual(calls, ['matrix', 'scene-matrices', 'pipeline-call', 'shader-pipeline-submit']);
});

function browserQueries({ supported = true } = {}) {
  const calls = [];
  const state = { ready: false, disjoint: false, lost: false, active: null };
  let id = 0;
  const gl = {
    QUERY_RESULT_AVAILABLE: 1, QUERY_RESULT: 2, CURRENT_QUERY: 3,
    getExtension(name) { calls.push(name); return supported ? { TIME_ELAPSED_EXT: 4, GPU_DISJOINT_EXT: 5 } : null; },
    isContextLost: () => state.lost,
    getQueryParameter(query, name) {
      calls.push(name === 1 ? 'poll' : 'read');
      assert.notEqual(query, state.active);
      if (name === 1) return state.ready;
      assert.equal(state.ready && !state.disjoint, true);
      return 2_500_000;
    },
    getParameter: () => state.disjoint,
    getQuery: () => state.active,
    createQuery: () => ++id,
    beginQuery(_target, query) { assert.equal(state.active, null); state.active = query; calls.push('begin'); },
    endQuery() { assert.notEqual(state.active, null); state.active = null; calls.push('end'); },
    deleteQuery() { calls.push('delete'); },
  };
  return { gl, calls, state };
}

test('WebGL timer is lazy, does not read unfinished results and stores milliseconds on the original frame', () => {
  const { gl, calls, state } = browserQueries();
  const timer = createWebGlTiming(gl);
  const samples = [], available = [];
  const save = n => ms => samples.push([n, ms]);
  timer.idle();
  assert.deepEqual(calls, []);
  timer.render(save(1), () => calls.push('render'), v => available.push(v));
  assert.deepEqual(calls, ['EXT_disjoint_timer_query_webgl2', 'begin', 'render', 'end']);
  timer.render(save(2), () => {}, () => {});
  assert.equal(calls.at(-1), 'poll');
  state.ready = true;
  timer.render(save(3), () => {}, () => {});
  assert.deepEqual(samples, [[1, 2.5]]);
  assert.deepEqual(available, [true]);
  timer.dispose();
  assert.equal(calls.filter(s => s === 'delete').length, 1);
});

test('WebGL timer drops disjoint, unavailable and stopped samples and preserves rendering', () => {
  const { gl, calls, state } = browserQueries();
  const timer = createWebGlTiming(gl);
  const noSample = () => assert.fail('Unexpected GPU sample');
  let renders = 0;
  const submit = () => { renders++; };
  timer.render(noSample, submit, () => {});
  state.disjoint = true;
  state.ready = true;
  timer.render(noSample, submit, () => {});
  assert.equal(calls.includes('read'), false);
  state.disjoint = false;
  for (let i = 0; i < 7; i++) timer.render(noSample, submit, () => {});
  timer.idle();
  assert.equal(calls.filter(s => s === 'delete').length, 2);
  assert.equal(renders, 9);
  const unsupported = browserQueries({ supported: false });
  createWebGlTiming(unsupported.gl).render(noSample, submit, ok => assert.equal(ok, false));
  assert.deepEqual(unsupported.calls, ['EXT_disjoint_timer_query_webgl2']);
  assert.equal(renders, 10);
});

test('material hook preserves the previous callback, times actual builds and restores builder methods', () => {
  const calls = [], events = [], passDraws = [];
  const previous = function (builder, ro) { calls.push([this, builder, ro]); };
  const renderer = { backend: {}, inspector: {}, info: { render: { drawCalls: 5 } }, debug: { onNodeBuilderCreated: previous } };
  const world = { updateMatrixWorld() {} };
  const trace = { cpuElapsed() {}, passDrawCalls: (pass, draws) => passDraws.push([pass, draws]), span: () => ({ start: performance.now(), generation: 1 }),
    materialBuild: (span, end, build) => events.push({ ...build, duration: end - span.start }) };
  const object = { id: 2, type: 'Mesh', name: 'deck', userData: { traceAssetId: 'pier', traceSubjectId: 'pier:1' } };
  const ro = { object, initialCacheKey: 123 };
  const material = { id: 3, type: 'MeshStandardNodeMaterial', name: 'wood', version: 1 };
  const original = function () { assert.equal(this.material, material); this.objectSpecific = true; return this; };
  const builder = Object.create({ build: original });
  const failure = new Error('node builder failed');
  const failingBuilder = { build() { throw failure; }, material };
  measureRender(renderer, world, trace, true, () => {
    renderer.inspector.beginRender('main', world, {}, null);
    renderer.debug.onNodeBuilderCreated(builder, ro);
    assert.deepEqual(calls, [[renderer.debug, builder, ro]]);
    assert.equal(events.length, 0);
    builder.material = material;
    assert.equal(builder.build(), builder);
    renderer.info.render.drawCalls += 3;
    renderer.inspector.beginRender('shadow', { name: 'Shadow Map / sun' }, {}, { depthTexture: { name: 'Shadow / Depth' } });
    renderer.debug.onNodeBuilderCreated(failingBuilder, ro);
    assert.throws(() => failingBuilder.build(), error => error === failure);
    renderer.info.render.drawCalls += 11;
    renderer.inspector.finishRender();
    renderer.info.render.drawCalls += 7;
    renderer.inspector.finishRender();
  });
  assert.deepEqual(passDraws, [['shadow', 11], ['main', 10]]);
  assert.equal(renderer.debug.onNodeBuilderCreated, previous);
  assert.equal(Object.hasOwn(builder, 'build'), false);
  assert.deepEqual(events.map(({ duration, ...build }) => {
    assert.ok(duration >= 0);
    return build;
  }), ['main', 'shadow'].map((pass, i) => ({
    pass, cacheKey: 123, objectId: 2, objectType: 'Mesh', objectName: 'deck', subjectId: 'pier:1', assetId: 'pier',
    materialId: 3, materialType: 'MeshStandardNodeMaterial', materialName: 'wood', materialVersion: 1,
    objectSpecific: i ? null : true, failed: Boolean(i),
  })));
});
