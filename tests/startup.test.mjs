import assert from 'node:assert/strict';
import test from 'node:test';
import { initializeApplication, startFrameLoop, createSessionLifecycle } from '../src/core/index.ts';
import { createStartupView } from '../src/ui/index.ts';

test('startup checks rendering before initializing physics and returns plain versions', async () => {
  const calls = [];
  const versions = await initializeApplication({
    checkRendering: () => { calls.push('rendering'); return '187'; },
    initializePhysics: async () => { calls.push('physics'); return '0.21.0'; },
  });
  assert.deepEqual(calls, ['rendering', 'physics']);
  assert.deepEqual(versions, { rendering: '187', physics: '0.21.0' });
});

test('frame loop has one pending frame and ignores cancelled callbacks', () => {
  const callbacks = new Map();
  const frames = [];
  let nextId = 0;
  const loop = startFrameLoop({
    requestFrame: callback => { callbacks.set(++nextId, callback); return nextId; },
    cancelFrame: id => callbacks.delete(id),
    render: time => frames.push(time),
    onError: error => { throw error; },
  });
  assert.equal(callbacks.size, 1);
  const tick = callbacks.get(1);
  callbacks.delete(1);
  tick(16);
  assert.deepEqual(frames, [16]);
  assert.equal(callbacks.size, 1);
  const cancelled = callbacks.get(2);
  loop.stop();
  loop.stop();
  cancelled(32);
  assert.deepEqual(frames, [16]);
  assert.equal(callbacks.size, 0);
});

test('render failure stops scheduling before reporting the original error', () => {
  let tick;
  let requests = 0;
  const failure = new Error('render failed');
  const errors = [];
  startFrameLoop({
    requestFrame: callback => { tick = callback; return ++requests; },
    cancelFrame: () => {},
    render: () => { throw failure; },
    onError: error => errors.push(error),
  });
  tick(16);
  assert.equal(requests, 1);
  assert.deepEqual(errors, [failure]);
});

test('stop invalidates in-flight creation and disposes before another start', async () => {
  let release;
  let creations = 0;
  const calls = [];
  const lifecycle = createSessionLifecycle(async () => {
    const id = ++creations;
    if (id === 1) await new Promise(resolve => { release = resolve; });
    return { id, dispose: async () => { calls.push(`dispose ${id}`); } };
  });
  const first = lifecycle.start();
  await Promise.resolve();
  const stopped = lifecycle.stop();
  const second = lifecycle.start();
  release();
  assert.equal(await first, undefined);
  await stopped;
  assert.equal((await second).id, 2);
  assert.deepEqual(calls, ['dispose 1']);
  assert.equal((await lifecycle.start()).id, 2);
  await lifecycle.dispose();
  await lifecycle.dispose();
  assert.deepEqual(calls, ['dispose 1', 'dispose 2']);
  assert.equal(await lifecycle.start(), undefined);
});

test('failed creation does not poison later lifecycle starts', async () => {
  let attempts = 0;
  const lifecycle = createSessionLifecycle(async () => {
    if (++attempts === 1) throw new Error('init failed');
    return { dispose: async () => {} };
  });
  await assert.rejects(lifecycle.start(), /init failed/);
  assert.ok(await lifecycle.start());
  await lifecycle.dispose();
});

test('a renderer failure aborts startup before physics initialization', async () => {
  const failure = new Error('Renderer export unavailable');
  let physicsCalled = false;
  await assert.rejects(initializeApplication({
    checkRendering: () => { throw failure; },
    initializePhysics: async () => { physicsCalled = true; return 'unused'; },
  }), error => error === failure);
  assert.equal(physicsCalled, false);
});

test('physics initialization failures reach the caller', async () => {
  const failure = new Error('WASM unavailable');
  await assert.rejects(initializeApplication({
    checkRendering: () => '187',
    initializePhysics: async () => { throw failure; },
  }), error => error === failure);
});

test('startup view replaces readiness with a safe failure message', () => {
  // Minimal borrowed-element fixture; real DOM startup is checked in the main page.
  const status = { dataset: {}, textContent: '' };
  const view = createStartupView(status);
  view.showReady({ rendering: '187', physics: '0.21.0' });
  assert.equal(status.dataset.state, 'ready');
  assert.equal(status.textContent, 'Dependencies ready · Three.js r187 · Rapier 0.21.0');
  view.showFailure();
  assert.equal(status.dataset.state, 'error');
  assert.equal(status.textContent, 'Startup failed. Reload the page or check the browser console.');
});

test('replace drains a pending creation unpublished on stop (pagehide/HMR)', async () => {
  let release;
  const calls = [];
  const lifecycle = createSessionLifecycle(async () => ({ dispose: async () => {} }));
  const pending = lifecycle.replace(async () => {
    await new Promise(resolve => { release = resolve; });
    return { id: 'stale', dispose: async () => { calls.push('dispose stale'); } };
  });
  await Promise.resolve();
  await Promise.resolve();
  const stopped = lifecycle.stop();
  release();
  assert.equal(await pending, undefined, 'stale candidate never publishes');
  await stopped;
  assert.deepEqual(calls, ['dispose stale']);
  // A later transition still works after the drain.
  const next = await lifecycle.replace(async () =>
    ({ id: 'next', dispose: async () => { calls.push('dispose next'); } }));
  assert.equal(next.id, 'next');
  await lifecycle.dispose();
  assert.deepEqual(calls, ['dispose stale', 'dispose next']);
});

test('repeated replace transitions serialize dispose before create', async () => {
  const calls = [];
  const lifecycle = createSessionLifecycle(async () => ({ dispose: async () => {} }));
  const make = id => async () => {
    calls.push('create ' + id);
    return { id, dispose: async () => { calls.push('dispose ' + id); } };
  };
  const first = lifecycle.replace(make('editor'));
  const second = lifecycle.replace(make('play'));
  const third = lifecycle.replace(make('editor-2'));
  assert.equal(await first, undefined);
  assert.equal(await second, undefined);
  assert.equal((await third).id, 'editor-2');
  // Superseded transitions never even create their candidate.
  assert.deepEqual(calls, ['create editor-2']);
  // A published session is disposed before the next candidate is made.
  await lifecycle.replace(make('play-2'));
  assert.deepEqual(calls, ['create editor-2', 'dispose editor-2', 'create play-2']);
  await lifecycle.dispose();
});

test('failed replace leaves no session and does not poison later starts', async () => {
  const calls = [];
  const lifecycle = createSessionLifecycle(async () => ({ dispose: async () => {} }));
  await lifecycle.replace(async () =>
    ({ id: 'old', dispose: async () => { calls.push('dispose old'); } }));
  await assert.rejects(
    lifecycle.replace(async () => { throw Error('map load failed'); }),
    /map load failed/);
  assert.deepEqual(calls, ['dispose old'], 'previous session was released');
  const recovered = await lifecycle.replace(async () =>
    ({ id: 'recovered', dispose: async () => {} }));
  assert.equal(recovered.id, 'recovered');
  await lifecycle.dispose();
});
