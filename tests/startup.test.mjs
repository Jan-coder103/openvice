import assert from 'node:assert/strict';
import test from 'node:test';
import { initializeApplication } from '../src/core/index.ts';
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
