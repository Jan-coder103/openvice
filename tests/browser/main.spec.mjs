import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';

async function requireMainScene(page, testInfo) {
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed') {
    const unavailable = await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2');
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      if (gl) return false;
      if (new URLSearchParams(location.search).get('backend') === 'webgl2') return true;
      try { return !await navigator.gpu?.requestAdapter({ featureLevel: 'compatibility' }); }
      catch { return true; }
    });
    if (unavailable) {
      await testInfo.attach('main-scene-blocker', { body: 'No usable requested graphics backend on this host.', contentType: 'text/plain' });
      test.skip(true, 'Graphics backend unavailable; see main-scene-blocker.');
    }
  }
  await expect(status).toHaveAttribute('data-state', 'running');
}

test('registered model bytes and shipping credits survive the production build', async ({ request }) => {
  const response = await request.get('/models/manifest.json');
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest.models).toHaveLength(107);
  const credits = await request.get('/models/ATTRIBUTION.txt');
  expect(credits.ok()).toBe(true);
  const attribution = await credits.text();
  for (const model of manifest.models) {
    const response = await request.get(`/${model.path}`);
    expect(response.ok(), model.path).toBe(true);
    const bytes = await response.body();
    expect(bytes.length).toBe(model.bytes);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(model.sha256);
    expect(attribution).toContain(`${model.path}\n${model.attribution}\n`);
  }
});

for (const failure of ['http', 'unapproved']) {
  test(`main startup fails safely for ${failure} asset metadata`, async ({ page }) => {
    await page.route('**/models/manifest.json', async route => {
      if (failure === 'http') await route.fulfill({ status: 503, body: 'Unavailable' });
      else {
        const response = await route.fetch();
        const manifest = await response.json();
        manifest.models[0].redistribution.status = 'pending';
        await route.fulfill({ json: manifest });
      }
    });
    await page.goto('/');
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'error');
    await expect(page.locator('#asset-status')).toHaveCount(0);
    await expect(page.locator('#status')).toContainText('Startup failed.');
  });
}

test('main startup reports an unavailable physics binary', async ({ page }) => {
  await page.route('**/assets/rapier_wasm3d_bg-*.wasm', route => route.abort());
  await page.goto('/?backend=webgl2');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('#status')).toContainText('Startup failed.');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'failed');
  await expect(page.locator('#world-view canvas')).toHaveCount(0);
});

test('physics binary initializes without a streaming MIME type', async ({ page }, testInfo) => {
  await page.route('**/assets/rapier_wasm3d_bg-*.wasm', async route => {
    const response = await route.fetch();
    await route.fulfill({ status: response.status(), contentType: 'application/octet-stream', body: await response.body() });
  });
  await page.goto('/?backend=webgl2');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready');
  await requireMainScene(page, testInfo);
});

test('unavailable GPU reports probe failure while startup remains ready', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'gpu', { value: undefined });
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : getContext.call(this, type, ...args);
    };
  });
  await page.goto('/?smoke=auto');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('#backend-smoke')).toHaveAttribute('data-state', 'failed');
  await expect(page.locator('#backend-smoke')).not.toBeEmpty();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'failed');
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const mode of ['auto', 'webgl2']) {
  test(`main page backend smoke: ${mode}`, async ({ page, browser }, testInfo) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // Independent capability evidence distinguishes host limitations from render regressions.
    await page.goto(`/?smoke=${mode}&backend=${mode}`);
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready');
    const capabilities = await page.evaluate(async () => {
      let adapter = null;
      let adapterError = null;
      try { adapter = await navigator.gpu?.requestAdapter({ featureLevel: 'compatibility' }); }
      catch (error) { adapterError = String(error); }
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2');
      const debug = gl?.getExtension('WEBGL_debug_renderer_info');
      const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      return {
        webgpuAPI: Boolean(navigator.gpu), webgpuAdapter: Boolean(adapter), adapterError,
        adapterInfo: adapter ? { vendor: adapter.info.vendor, device: adapter.info.device,
          description: adapter.info.description, architecture: adapter.info.architecture } : null,
        webgl2: Boolean(gl), webglRenderer: renderer, userAgent: navigator.userAgent,
      };
    });
    const output = page.locator('#backend-smoke');
    await expect(output).toHaveAttribute('data-state', /^(passed|failed)$/);
    const state = await output.getAttribute('data-state');
    const detail = await output.textContent();
    const unavailable = !capabilities.webgl2 && (mode === 'webgl2' || !capabilities.webgpuAdapter);
    const evidence = { browser: testInfo.project.name, version: browser.version(), mode,
      capabilities, state, detail, blocked: unavailable };
    console.log(JSON.stringify(evidence));
    await testInfo.attach('backend-evidence', {
      body: JSON.stringify(evidence, null, 2), contentType: 'application/json',
    });
    expect(errors).toEqual([]);
    if (unavailable) {
      expect(state).toBe('failed');
      test.skip(true, 'Host exposes no usable backend; see backend-evidence attachment.');
    }
    expect(state, detail).toBe('passed');
    const result = JSON.parse(detail);
    expect(result.backend).toBe(mode === 'webgl2' || !capabilities.webgpuAdapter ? 'webgl2' : 'webgpu');
    expect(result.drawCalls).toBeGreaterThan(0);
    expect(result.pixel).toHaveLength(4);
    expect(result.pixel[0]).toBeGreaterThan(240);
    expect(result.pixel[1]).toBeLessThan(10);
    expect(result.pixel[2]).toBeLessThan(10);
    expect(result.pixel[3]).toBe(255);
    await expect(page.locator('#world-view canvas')).toHaveCount(1);
    if (mode === 'webgl2') await expect(page.locator('#scene-status')).toHaveAttribute('data-backend', 'webgl2');
  });
}

// Check shared lifecycle logic once per browser. The smoke above exercises both
// backend selections, and the context-loss case below exercises forced WebGL 2.
test('main application reloads, resizes and cleans up scene resources', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?inspect=1');
  const status = page.locator('#scene-status');
  const snapshot = () => page.locator('#scene-diagnostics').evaluate(output => JSON.parse(output.textContent));
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt === 1) await page.reload();
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'ready');
    await expect(page.locator('#status')).toContainText('Three.js r187 · Rapier 0.21.0');
    await expect(page.locator('#asset-status')).toHaveText('Asset registry ready · 107 reviewed models');
    await expect(page.locator('#backend-smoke')).toHaveCount(0);
    await requireMainScene(page, testInfo);
    await expect(page.locator('#world-view canvas')).toHaveCount(1);
  }
  await expect.poll(async () => (await snapshot()).frames).toBeGreaterThan(2);
  const first = await snapshot();
  expect(first.gpuBytes).toBeGreaterThan(0);
  expect(first.physics.bodies).toBe(5 + first.terrainTiles + first.parkedHullCount + first.shorelineBarrierCount + first.interactiveProps.length);
  expect(first.physics.characters).toBe(1);
  expect(first.physics.colliders).toBe(5 + first.terrainTiles + first.parkedHullCount + first.shorelineBarrierCount + first.interactiveProps.length + first.treeColliderCount);
  expect(first.world).toMatchObject({ worldId: 'main-exterior', revision: 6, disposed: false,
    playerTile: { id: 'main-exterior@6:-1,0' } });
  await expect.poll(async () => (await snapshot()).physics.steps).toBeGreaterThan(0);
  await page.setViewportSize({ width: 800, height: 650 });
  await expect.poll(async () => (await snapshot()).width).not.toBe(first.width);
  const resized = await snapshot();
  expect(resized.camera.aspect).toBe(resized.width / resized.height);
  expect(resized.camera.fov).toBe(first.camera.fov);
  expect(resized.camera.rotation).toEqual(first.camera.rotation);
  const canvas = await page.locator('#world-view canvas').evaluate(element => ({ width: element.width, height: element.height }));
  expect(canvas.width).toBe(Math.floor(resized.width * resized.pixelRatio));
  expect(canvas.height).toBe(Math.floor(resized.height * resized.pixelRatio));
  for (let cycle = 0; cycle < 3; cycle += 1) {
    await page.getByRole('button', { name: 'Stop scene' }).click();
    await expect(status).toHaveAttribute('data-state', 'stopped');
    await expect(page.locator('canvas')).toHaveCount(0);
    const stopped = await snapshot();
    expect(stopped.disposed).toBe(true);
    expect(stopped.player.disposed).toBe(true);
    expect(stopped.player.pose).toBeNull();
    expect(stopped.world).toEqual({ worldId: 'main-exterior', revision: 6, disposed: true, playerTile: null });
    expect(stopped.gpuBytes).toBe(0);
    expect(stopped.terrainTiles).toBe(0);
    expect(stopped.streaming).toMatchObject({ disposed: true, resident: 0, pendingLoads: 0, requested: 0 });
    expect(stopped.physics).toMatchObject({ bodies: 0, colliders: 0, characters: 0, disposed: true });
    expect(Object.values(stopped.input).every(value => value === false)).toBe(true);
    // Pump browser frames instead of a wall-clock sleep; disposed snapshots stay unchanged.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await snapshot()).toEqual(stopped);
    await page.getByRole('button', { name: 'Start scene' }).click();
    await expect(status).toHaveAttribute('data-state', 'running');
    await expect.poll(async () => (await snapshot()).frames).toBeGreaterThan(2);
    await expect(page.locator('canvas')).toHaveCount(1);
    expect((await snapshot()).world).toEqual(first.world);
  }
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  await expect(status).toHaveAttribute('data-state', 'stopped');
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(status).toHaveAttribute('data-state', 'running');
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
  await testInfo.attach('main-scene-evidence', { body: JSON.stringify({ first, resized, final: await snapshot() }, null, 2), contentType: 'application/json' });
});

test('context loss stops rendering and allows a clean restart', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?backend=webgl2&inspect=1');
  await requireMainScene(page, testInfo);
  const supported = await page.locator('canvas').evaluate(canvas => {
    const extension = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    extension?.loseContext();
    return Boolean(extension);
  });
  test.skip(!supported, 'Context-loss extension unavailable on this host.');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'failed');
  await expect(page.locator('canvas')).toHaveCount(0);
  const disposed = await page.locator('#scene-diagnostics').evaluate(output => JSON.parse(output.textContent));
  expect(disposed.disposed).toBe(true);
  expect(disposed.gpuBytes).toBe(0);
  expect(disposed.world).toEqual({ worldId: 'main-exterior', revision: 6, disposed: true, playerTile: null });
  expect(disposed.physics).toMatchObject({ bodies: 0, colliders: 0, characters: 0, disposed: true });
  await page.getByRole('button', { name: 'Start scene' }).click();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running');
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('stop during delayed backend initialization cannot publish a stale scene', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'gpu', { value: {
      requestAdapter: () => new Promise(resolve => { window.releaseAdapter = () => resolve(null); }),
    } });
  });
  await page.goto('/?inspect=1');
  await expect.poll(() => page.evaluate(() => typeof window.releaseAdapter)).toBe('function');
  await page.getByRole('button', { name: 'Stop scene' }).click();
  await page.evaluate(() => window.releaseAdapter());
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'stopped');
  await expect(page.locator('canvas')).toHaveCount(0);
  // A deliberately rejected WebGPU adapter falls back to WebGL 2. On
  // graphics-less hosts there is no session to publish or dispose, so waiting
  // for diagnostics would time out despite a successful cancellation.
  const hasFallback = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  });
  const diagnostics = page.locator('#scene-diagnostics');
  if (!hasFallback) {
    await expect(diagnostics).toHaveCount(0);
    return;
  }
  const snapshot = await diagnostics.evaluate(output => JSON.parse(output.textContent));
  expect(snapshot.disposed).toBe(true);
  expect(snapshot.gpuBytes).toBe(0);
  expect(snapshot.world).toEqual({ worldId: 'main-exterior', revision: 6, disposed: true, playerTile: null });
  expect(snapshot.physics).toMatchObject({ bodies: 0, colliders: 0, characters: 0, disposed: true });
});

// Controlled timestamps exercise the real composition root, and real player.
test('main-world physics and walking agree at 30 and 60 rendered FPS', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 640, height: 480 });
  const trajectories = [];
  for (const fps of [30, 60]) {
    await page.addInitScript(() => {
      let id = 0;
      const pending = new Map();
      window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
      window.cancelAnimationFrame = key => pending.delete(key);
      window.advanceMainFrame = time => {
        const callbacks = [...pending.values()];
        pending.clear();
        for (const callback of callbacks) callback(time);
      };
    });
    await page.goto('/?inspect=1&backend=webgl2');
    await requireMainScene(page, testInfo);
    const samples = await page.evaluate(fps => {
      const samples = [];
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
      for (let frame = 0; frame <= fps * 3; frame += 1) {
        window.advanceMainFrame(frame * 1000 / fps);
        if (frame % (fps / 2) === 0) samples.push(JSON.parse(document.querySelector('#scene-diagnostics').textContent));
      }
      return samples;
    }, fps);
    expect(samples.at(-1).physics.steps).toBe(180);
    expect(samples[0].player.pose.position.x).toBe(-4);
    expect(samples[0].player.pose.position.z).toBe(5);
    expect(samples[1].player.pose.position.z).toBeLessThan(3.1);
    expect(samples[0].groundDirections).toEqual({ right: { x: 1, z: 0 }, up: { x: 0, z: -1 } });
    expect(samples.at(-1).player.pose.position.x).toBeCloseTo(-4, 2);
    expect(samples.at(-1).player.pose.position.z).toBeCloseTo(-7, 2);
    expect(samples.at(-1).player.pose.position.y).toBeCloseTo(0.9, 2);
    expect(samples.at(-1).player.pose.position.z).toBeLessThan(samples.at(-2).player.pose.position.z);
    for (const sample of samples) {
      expect(sample.camera.target).toEqual(sample.player.renderedPose.position);
      expect(sample.camera.fov).toBe(30);
      expect(sample.camera.rotation).toEqual(samples[0].camera.rotation);
      expect(sample.camera.position.x).toBe(sample.camera.target.x);
      expect(sample.camera.position.y - sample.camera.target.y).toBeCloseTo(50 * Math.sin(55 * Math.PI / 180), 10);
      expect(sample.camera.position.z - sample.camera.target.z).toBeCloseTo(50 * Math.cos(55 * Math.PI / 180), 10);
      expect(sample).not.toHaveProperty('marker');
      expect(sample).not.toHaveProperty('renderedMarker');
      expect(sample.physics).toMatchObject({ bodies: 5 + sample.terrainTiles + sample.parkedHullCount + sample.shorelineBarrierCount + sample.interactiveProps.length, colliders: 5 + sample.terrainTiles + sample.parkedHullCount + sample.shorelineBarrierCount + sample.interactiveProps.length + sample.treeColliderCount, characters: 1, disposed: false });
    }
    trajectories.push(samples.map(sample => ({ player: sample.player, camera: sample.camera, world: sample.world, steps: sample.physics.steps })));
    await page.getByRole('button', { name: 'Stop scene' }).click();
    await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'stopped');
    const stopped = await page.locator('#scene-diagnostics').evaluate(output => JSON.parse(output.textContent));
    expect(stopped.physics).toMatchObject({ bodies: 0, colliders: 0, characters: 0, disposed: true });
  }
  expect(trajectories[0]).toEqual(trajectories[1]);
  await testInfo.attach('physics-fps-evidence', { body: JSON.stringify(trajectories, null, 2), contentType: 'application/json' });
});

// R027/R035: logical input on the production page; walking remains F008.
test('main-world input maps held actions and cleans keyboard ownership', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 640, height: 480 });
  await page.goto('/?inspect=1&backend=webgl2');
  await requireMainScene(page, testInfo);
  const snapshot = () => page.locator('#scene-diagnostics').evaluate(output => JSON.parse(output.textContent).input);
  const neutral = { moveUp: false, moveDown: false, moveLeft: false, moveRight: false, sprint: false };
  await expect.poll(snapshot).toEqual(neutral);
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyD');
  await expect.poll(snapshot).toEqual({ ...neutral, moveUp: true, moveRight: true });
  const diagonal = await snapshot();
  await page.keyboard.down('KeyS');
  await expect.poll(snapshot).toEqual({ ...diagonal, moveDown: true });
  await page.keyboard.up('KeyW');
  await expect.poll(snapshot).toEqual({ ...neutral, moveDown: true, moveRight: true });
  await page.keyboard.up('KeyS');
  await page.keyboard.up('KeyD');
  await expect.poll(snapshot).toEqual(neutral);

  await page.keyboard.down('KeyW');
  await expect.poll(snapshot).toEqual({ ...neutral, moveUp: true });
  await page.evaluate(() => {
    const editor = document.createElement('textarea');
    editor.id = 'input-test-editor';
    document.body.append(editor);
    editor.focus();
  });
  await expect.poll(snapshot).toEqual(neutral);
  await page.keyboard.up('KeyW');
  await page.keyboard.type('wasd');
  await expect(page.locator('#input-test-editor')).toHaveValue('wasd');
  await expect.poll(snapshot).toEqual(neutral);
  await page.locator('#input-test-editor').evaluate(editor => editor.remove());

  const shortcut = await page.evaluate(() => {
    const event = new KeyboardEvent('keydown', { code: 'KeyW', ctrlKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(shortcut).toBe(false);
  await expect.poll(snapshot).toEqual(neutral);
  await page.keyboard.down('KeyA');
  await expect.poll(snapshot).toEqual({ ...neutral, moveLeft: true });
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(snapshot).toEqual(neutral);
  await page.keyboard.up('KeyA');

  await page.keyboard.down('KeyD');
  await expect.poll(snapshot).toEqual({ ...neutral, moveRight: true });
  await page.getByRole('button', { name: 'Stop scene' }).click();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'stopped');
  expect(await snapshot()).toEqual(neutral);
  const cancelledAfterStop = await page.evaluate(() => {
    const event = new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true, cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(cancelledAfterStop).toBe(false);
  await page.keyboard.up('KeyD');
  await page.getByRole('button', { name: 'Start scene' }).click();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running');
  await expect.poll(snapshot).toEqual(neutral);
  await page.keyboard.down('KeyW');
  await expect.poll(snapshot).toEqual({ ...neutral, moveUp: true });
  await page.keyboard.up('KeyW');
  await expect.poll(snapshot).toEqual(neutral);
  await testInfo.attach('input-evidence', { body: JSON.stringify({ diagonal, stopped: neutral, restarted: await snapshot(), shortcutCancelled: shortcut, cancelledAfterStop }), contentType: 'application/json' });
});

// R005/R048: cross the real main world's x=0 seam and return without changing geometry.
test('main-world tile identity agrees across crossings, frame rates and restart', async ({ page }, testInfo) => {
  // Four production sessions and 360 controlled draws can be slow on software fallback.
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 640, height: 480 });
  const trajectories = [];
  for (const fps of [30, 60]) {
    await page.addInitScript(() => {
      let id = 0;
      const pending = new Map();
      window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
      window.cancelAnimationFrame = key => pending.delete(key);
      window.advanceMainFrame = time => {
        const callbacks = [...pending.values()];
        pending.clear();
        for (const callback of callbacks) callback(time);
      };
    });
    await page.goto('/?inspect=1&backend=webgl2');
    await requireMainScene(page, testInfo);
    const samples = await page.evaluate(fps => {
      const samples = [];
      const sample = () => {
        const state = JSON.parse(document.querySelector('#scene-diagnostics').textContent);
        samples.push({ world: state.world, position: state.player.pose.position, steps: state.physics.steps });
      };
      window.advanceMainFrame(0);
      sample();
      for (const [segment, code] of ['KeyD', 'KeyA'].entries()) {
        window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
        for (let frame = 1; frame <= fps * 2; frame++) {
          window.advanceMainFrame((segment * fps * 2 + frame) * 1000 / fps);
          if (frame % (fps / 2) === 0) sample();
        }
        window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
      }
      return samples;
    }, fps);
    expect(samples.at(-1).steps).toBe(240);
    expect(samples.at(-1).position.x).toBeCloseTo(-4, 2);
    expect(samples.at(-1).position.z).toBeCloseTo(5, 2);
    expect(samples[4].position.x).toBeCloseTo(4, 2);
    const ids = new Set(samples.map(sample => sample.world.playerTile.id));
    expect([...ids].sort()).toEqual(['main-exterior@6:-1,0', 'main-exterior@6:0,0']);
    for (const sample of samples) {
      expect(sample.world).toMatchObject({ worldId: 'main-exterior', revision: 6, disposed: false });
      const tile = sample.world.playerTile;
      expect(tile.coordinates).toEqual({ x: Math.floor(sample.position.x / 20), z: Math.floor(sample.position.z / 20) });
      expect(sample.position.x).toBeGreaterThanOrEqual(tile.bounds.min.x);
      expect(sample.position.x).toBeLessThan(tile.bounds.max.x);
      expect(sample.position.z).toBeGreaterThanOrEqual(tile.bounds.min.z);
      expect(sample.position.z).toBeLessThan(tile.bounds.max.z);
    }
    expect(samples.at(-1).world).toEqual(samples[0].world);
    trajectories.push(samples);
    await page.getByRole('button', { name: 'Stop scene' }).click();
    await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'stopped');
    const stopped = await page.locator('#scene-diagnostics').evaluate(output => JSON.parse(output.textContent));
    expect(stopped.world).toEqual({ worldId: 'main-exterior', revision: 6, disposed: true, playerTile: null });
    await page.getByRole('button', { name: 'Start scene' }).click();
    await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running');
    await page.evaluate(() => window.advanceMainFrame(0));
    const restarted = await page.locator('#scene-diagnostics').evaluate(output => JSON.parse(output.textContent));
    expect(restarted.world).toEqual(samples[0].world);
  }
  expect(trajectories[0]).toEqual(trajectories[1]);
  await testInfo.attach('world-identity-evidence', { body: JSON.stringify(trajectories, null, 2), contentType: 'application/json' });
});

// R005/R042: actual main-world ground residency changes during repeated protected travel.
test('main-world terrain streams through repeated travel with bounded collision and cleanup', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 640, height: 480 });
  await page.addInitScript(() => {
    let id = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.advanceMainFrame = time => {
      const callbacks = [...pending.values()]; pending.clear();
      for (const callback of callbacks) callback(time);
    };
  });
  await page.goto('/?inspect=1&backend=webgl2');
  await requireMainScene(page, testInfo);
  const samples = await page.evaluate(() => {
    const samples = [];
    let step = 0;
    const snapshot = () => JSON.parse(document.querySelector('#scene-diagnostics').textContent);
    const sample = () => samples.push(snapshot());
    window.advanceMainFrame(0); sample();
    // Render once per four fixed steps. Keep the same 2,550 physics steps and
    // four east/west legs across x=0 and x=±20; frame-rate parity has its own test.
    for (const [leg, code] of ['KeyD', 'KeyA', 'KeyD', 'KeyA'].entries()) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      const legSteps = leg === 0 ? 390 : 720;
      for (let elapsed = 0; elapsed < legSteps;) {
        const batch = Math.min(4, legSteps - elapsed);
        elapsed += batch;
        step += batch;
        const time = step * 1000 / 60;
        window.advanceMainFrame(time);
        let state = snapshot();
        // Drain collision backpressure at the same timestamp and with the same
        // input before advancing the route or switching directions.
        for (let retry = 0; state.physics.steps < step && retry < 8; retry++) {
          if (!state.streaming.waitingForCollision) throw Error('Lost simulation time without a collision wait.');
          samples.push(state);
          window.advanceMainFrame(time);
          state = snapshot();
        }
        if (state.physics.steps !== step) throw Error('Collision loads did not clear by step ' + step);
        if (elapsed % 32 === 0) samples.push(state);
      }
      window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
      sample();
    }
    return samples;
  });
  for (const state of samples) {
    expect(state.streaming.resident).toBeLessThanOrEqual(64);
    expect(state.streaming.loading).toBeLessThanOrEqual(4);
    expect(state.streaming.requested).toBeLessThanOrEqual(64);
    expect(state.terrainTiles).toBe(state.streaming.active + state.streaming.inactive);
    expect(state.physics.bodies).toBe(5 + state.terrainTiles + state.parkedHullCount + state.shorelineBarrierCount + state.interactiveProps.length);
    expect(state.physics.colliders).toBe(5 + state.terrainTiles + state.parkedHullCount + state.shorelineBarrierCount + state.interactiveProps.length + state.treeColliderCount);
    // Post-frame relevance can protect queued neighbouring cells for future steps.
    // The occupied cell must already be protected and collision-ready.
    expect(state.streaming.tiles.find(tile => tile.id === state.world.playerTile.id))
      .toMatchObject({ protected: true, ready: true });
    expect(state.player.pose.position.y).toBeGreaterThan(0.88);
    expect(state.player.pose.position.y).toBeLessThan(0.94);
  }
  expect(samples.at(-1).physics.steps).toBe(2550);
  expect(Math.max(...samples.map(state => state.player.pose.position.x))).toBeGreaterThan(20);
  expect(Math.min(...samples.map(state => state.player.pose.position.x))).toBeLessThan(-20);
  expect(samples.at(-1).streaming.loaded).toBeGreaterThan(samples[0].streaming.loaded);
  expect(samples.at(-1).streaming.unloaded).toBeGreaterThan(0);
  expect(samples.at(-1).streaming.peakResident).toBeLessThanOrEqual(64);
  await testInfo.attach('streaming-route-evidence', { body: JSON.stringify(samples, null, 2), contentType: 'application/json' });
  await page.getByRole('button', { name: 'Stop scene' }).click();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'stopped');
  const stopped = await page.locator('#scene-diagnostics').evaluate(output => JSON.parse(output.textContent));
  expect(stopped.streaming).toMatchObject({ disposed: true, resident: 0, pendingLoads: 0, requested: 0, loading: 0 });
  expect(stopped.terrainTiles).toBe(0);
  expect(stopped.physics).toMatchObject({ bodies: 0, colliders: 0 });
  expect(stopped.gpuBytes).toBe(0);
});

// The overview has a different camera/mesh path. Other walking checks already
// exercise the regular street and harbor views; only the overview needs a capture.
test('F014 the north-up overview renders the authored island', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 900, height: 680 });
  await page.goto('/?backend=webgl2&inspect=1&overview=1');
  await requireMainScene(page, testInfo);
  await expect.poll(async () => page.locator('#scene-diagnostics')
    .evaluate(el => JSON.parse(el.textContent).drawCalls)).toBeGreaterThan(0);
  const png = testInfo.outputPath('openvice-overview.png');
  await page.locator('#world-view canvas').screenshot({ path: png });
  await testInfo.attach('island-overview', { path: png, contentType: 'image/png' });
});

for (const [side, key, direction] of [['west','KeyA',-1],['east','KeyD',1]]) {
  test(`F014 ${side} bridge is walkable across streamed seams`, async ({ page }, testInfo) => {
    test.setTimeout(75_000);
    await page.setViewportSize({ width: 720, height: 580 });
    await page.addInitScript(() => {
      let id = 0;
      const pending = new Map();
      window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
      window.cancelAnimationFrame = key => pending.delete(key);
      window.advanceMainFrame = time => {
        const callbacks = [...pending.values()];
        pending.clear();
        for (const callback of callbacks) callback(time);
      };
    });
    await page.goto(`/?inspect=1&backend=webgl2&start=${side}`);
    await requireMainScene(page, testInfo);
    const samples = await page.evaluate(([key, frameCount]) => {
      const state = () => JSON.parse(document.querySelector('#scene-diagnostics').textContent);
      window.advanceMainFrame(0);
      const data = [state()];
      window.dispatchEvent(new KeyboardEvent('keydown', { code: key, bubbles: true }));
      // Drive four fixed steps per rendered frame. No teleport, forced physics pose or sleeps.
      for (let frame=1; frame<=frameCount; frame++) {
        window.advanceMainFrame(frame * 1000 / 15);
        if (frame % 27 === 0) data.push(state());
      }
      window.dispatchEvent(new KeyboardEvent('keyup', { code: key, bubbles: true }));
      return data;
    }, [key, side==='east' ? 675 : 243]);
    expect(samples[0].player.pose.position.x * direction).toBe(392);
    expect(samples.at(-1).player.pose.position.x * direction).toBeGreaterThan(side==='east' ? 560 : 455);
    if(side==='west') expect(samples.at(-1).player.pose.position.x * direction).toBeLessThan(458);
    expect(new Set(samples.map(state => state.world.playerTile.id)).size).toBeGreaterThanOrEqual(4);
    for (const state of samples) {
      expect(state.player.pose.position.y).toBeGreaterThan(0.86);
      expect(state.player.pose.position.y).toBeLessThan(0.98);
      expect(state.streaming.resident).toBeLessThanOrEqual(64);
      expect(state.streaming.waitingForCollision).toBe(false);
    }
    await testInfo.attach(`${side}-bridge-walking`, { body: JSON.stringify(samples.map(s=>({
      player: s.player.pose.position, world: s.world.playerTile.id, resident: s.streaming.resident,
      loaded: s.streaming.loaded, unloaded: s.streaming.unloaded,
    }))), contentType: 'application/json' });
  });
}

test('F014 harbor quay stops the walking capsule at the inlet rather than falling through', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 720, height: 580 });
  await page.addInitScript(() => {
    let id = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.advanceMainFrame = time => {
      const callbacks = [...pending.values()];
      pending.clear();
      for (const callback of callbacks) callback(time);
    };
  });
  await page.goto('/?inspect=1&backend=webgl2&start=harbor');
  await requireMainScene(page, testInfo);
  const samples = await page.evaluate(() => {
    const data = [];
    const read = () => JSON.parse(document.querySelector('#scene-diagnostics').textContent);
    window.advanceMainFrame(0);
    data.push(read());
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
    for (let frame=1; frame<=120; frame++) {
      window.advanceMainFrame(frame * 1000 / 15);
      if (frame % 20 === 0) data.push(read());
    }
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
    return data;
  });
  expect(samples[0].player.pose.position.z).toBe(-198);
  const final = samples.at(-1).player.pose.position;
  expect(final.z).toBeLessThan(-217);
  expect(final.z).toBeGreaterThan(-219);
  for (const state of samples) {
    expect(state.player.pose.position.y).toBeGreaterThan(0.86);
    expect(state.player.pose.position.y).toBeLessThan(0.98);
    expect(state.streaming.waitingForCollision).toBe(false);
  }
});

async function districtWalk(page, testInfo, start, key, frames) {
  await page.setViewportSize({ width: 720, height: 580 });
  await page.addInitScript(() => {
    let id = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.advanceMainFrame = time => {
      const callbacks = [...pending.values()];
      pending.clear();
      for (const callback of callbacks) callback(time);
    };
  });
  await page.goto(`/?inspect=1&backend=webgl2&start=${start}`);
  await requireMainScene(page, testInfo);
  const modelPlacement = start === 'dock' ? 'dock:pier-head'
    : start === 'harbor-east-3' ? 'harbor-east-3' : null;
  if (modelPlacement) {
    await expect.poll(() => page.evaluate(() => {
      window.advanceMainFrame(0);
      return JSON.parse(document.querySelector('#scene-diagnostics').textContent).scenery.placed;
    })).toContain(modelPlacement);
  }
  return page.evaluate(({ key, frames }) => {
    const read = () => JSON.parse(document.querySelector('#scene-diagnostics').textContent);
    window.advanceMainFrame(0);
    const start = read();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: key, bubbles: true }));
    for (let frame = 1; frame <= frames; frame++) window.advanceMainFrame(frame * 1000 / 15);
    const first = read();
    // Keep pushing to distinguish a real wall from insufficient movement.
    for (let frame = frames + 1; frame <= frames + 10; frame++) window.advanceMainFrame(frame * 1000 / 15);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: key, bubbles: true }));
    return { start, first, end: read() };
  }, { key, frames });
}

test('F015 the quay walkway crosses a real streamed tile seam on flat concrete', async ({ page }, testInfo) => {
  const { start, first } = await districtWalk(page, testInfo, 'quay', 'KeyD', 8);
  expect(start.player.groundSurface).toBe('concrete');
  expect(first.player.pose.position.x).toBeGreaterThan(320.1);
  expect(first.world.playerTile.id).not.toBe(start.world.playerTile.id);
  expect(first.player.groundSurface).toBe('concrete');
  expect(first.player.pose.position.y).toBeGreaterThan(.86);
  expect(first.player.pose.position.y).toBeLessThan(.98);
});

test('F016 a streamed landmark wall blocks walking from its entrance', async ({ page }, testInfo) => {
  const { start, first, end } = await districtWalk(page, testInfo, 'supermarket', 'KeyW', 48);
  expect(start.player.groundSurface).toBe('concrete');
  expect(first.player.pose.position.z).toBeLessThan(-120);
  expect(first.player.pose.position.z).toBeGreaterThan(-121.2);
  expect(end.player.pose.position.z).toBeCloseTo(first.player.pose.position.z, 3);
  expect(end.player.pose.position.y).toBeGreaterThan(.86);
});

test('F017 the harbor dock is walkable across tiles and its end rail stops the player', async ({ page }, testInfo) => {
  const { start, first, end } = await districtWalk(page, testInfo, 'dock', 'KeyW', 105);
  expect(start.player.groundSurface).toBe('concrete');
  expect(first.world.playerTile.id).not.toBe(start.world.playerTile.id);
  expect(first.player.groundSurface).toBe('wood');
  expect(first.player.pose.position.z).toBeLessThan(-238);
  expect(first.player.pose.position.z).toBeGreaterThan(-238.5);
  expect(end.player.pose.position.z).toBeCloseTo(first.player.pose.position.z, 3);
  expect(end.player.pose.position.y).toBeGreaterThan(.86);
  expect(end.streaming.waitingForCollision).toBe(false);
});

test('F018 the warm island sun is stable across reload and can be compared at the same harbor camera', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 900, height: 680 });
  // F041: the warm reference keeps its unshadowed grade, so neutral still compares the grade alone.
  const harbor = '/?inspect=1&backend=webgl2&start=dock&shadows=original';
  const inspect = async () => {
    await requireMainScene(page, testInfo);
    const read = () => page.locator('#scene-diagnostics').evaluate(output => JSON.parse(output.textContent));
    await expect.poll(async () => {
      const current = await read();
      return current.frames > 2 && ![...Object.values(current.vegetation.models),
        ...Object.values(current.scenery.models), ...Object.values(current.ambient.models)].includes('loading');
    }).toBe(true);
    return read();
  };
  await page.goto(harbor);
  const warm = await inspect();
  expect(warm.lighting.mode).toBe('warm');
  expect(warm.lighting.elevationDegrees).toBe(22);
  expect(warm.lighting.direction.x).toBeLessThan(0);
  expect(warm.lighting.direction.z).toBeGreaterThan(0);
  await page.reload();
  const reloaded = await inspect();
  expect(reloaded.lighting).toEqual(warm.lighting);
  const warmImage = await page.locator('#world-view canvas').screenshot();
  await page.goto(harbor + '&lighting=neutral');
  const neutral = await inspect();
  expect(neutral.lighting.mode).toBe('neutral');
  expect(neutral.camera.position.x).toBe(warm.camera.position.x);
  expect(neutral.camera.position.z).toBe(warm.camera.position.z);
  expect(neutral.drawCalls).toBe(warm.drawCalls);
  const neutralImage = await page.locator('#world-view canvas').screenshot();
  expect(createHash('sha256').update(warmImage).digest('hex'))
    .not.toBe(createHash('sha256').update(neutralImage).digest('hex'));
});

test('F020 the real plant models load and tear down; missing decoration does not stop play', async ({ page }, testInfo) => {
  const ids = ['palm-tree-a307da', 'bush-8bb596', 'tropical-fern-bush-c70147'];
  const manifest = await (await page.request.get('/models/manifest.json')).json();
  const paths = Object.fromEntries(ids.map(id => [id, manifest.models.find(model => model.id === id).path]));
  const network = [];
  let omitFern = false;
  await page.route('**/models/vegetation/*.glb', async route => {
    const path = new URL(route.request().url()).pathname.slice(1);
    network.push(path);
    if (omitFern && path === paths[ids[2]]) await route.fulfill({ status: 404, body: '' });
    else await route.continue();
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 900, height: 680 });
  await page.goto('/?inspect=1&start=crossing&backend=webgl2');
  await requireMainScene(page, testInfo);
  const read = () => page.locator('#scene-diagnostics').evaluate(output => JSON.parse(output.textContent));
  await expect.poll(async () => {
    const { vegetation } = await read();
    return ids.every(id => vegetation.models[id] === 'ready' && vegetation.instances[id] > 0);
  }).toBe(true);
  const first = await read();
  expect([...network].sort()).toEqual(Object.values(paths).sort());
  expect(first.treeColliderCount).toBe(first.vegetation.instances[ids[0]]);
  expect(first.treeColliderCount).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Stop scene' }).click();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'stopped');
  expect((await read()).vegetation).toEqual({
    models: {}, instances: {}, batches: 0, cachedPrimitives: 0, instanceBufferBytes: 0,
  });

  network.length = 0;
  omitFern = true;
  await page.getByRole('button', { name: 'Start scene' }).click();
  await requireMainScene(page, testInfo);
  await expect.poll(async () => {
    const { vegetation } = await read();
    return ids.map(id => vegetation.models[id]);
  }).toEqual(['ready', 'ready', 'unavailable']);
  const restarted = await read();
  expect(restarted.vegetation.instances).toEqual({
    [ids[0]]: first.vegetation.instances[ids[0]],
    [ids[1]]: first.vegetation.instances[ids[1]],
  });
  expect([...network].sort()).toEqual(Object.values(paths).sort());
  expect(restarted.physics.characters).toBe(1);
  expect(restarted.streaming.waitingForCollision).toBe(false);
  expect(errors).toEqual([]);
});

test('main-world pawn stops at the actual missing-art palm and can walk around it', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 640, height: 480 });
  await page.route('**/palm-tree-a307da.glb', route => route.fulfill({ status: 404 }));
  await page.addInitScript(() => {
    let key = 0;
    const pending = new Map();
    window.requestAnimationFrame = fn => { pending.set(++key, fn); return key; };
    window.cancelAnimationFrame = id => pending.delete(id);
    window.stepGame = ms => {
      const current = [...pending.values()];
      pending.clear();
      current.forEach(fn => fn(ms));
    };
  });
  await page.goto('/?inspect=1&backend=webgl2&quality=low');
  await requireMainScene(page, testInfo);
  await expect.poll(() => page.evaluate(() => {
    window.stepGame(performance.now());
    return JSON.parse(document.querySelector('#scene-diagnostics').textContent).vegetation.models['palm-tree-a307da'];
  })).toBe('unavailable');
  const { checkpoints, peakY } = await page.evaluate(() => {
    let now = performance.now() + 200;
    const read = () => JSON.parse(document.querySelector('#scene-diagnostics').textContent).player.pose.position;
    let peakY = read().y;
    const move = (code, frames) => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let i = 0; i < frames; i++) {
        window.stepGame(now += 8000 / 60);
        peakY = Math.max(peakY, read().y);
      }
      window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
      return read();
    };
    // Approach the nearest authored grove from the normal spawn, then walk around its trunk.
    const checkpoints = [read(), move('KeyA', 8), move('KeyS', 32), move('KeyD', 6), move('KeyS', 14)];
    return { checkpoints, peakY };
  });
  expect(peakY).toBeLessThan(1);
  expect(checkpoints[2].z).toBeGreaterThan(20.8);
  expect(checkpoints[2].z).toBeLessThan(21.65);
  expect(checkpoints[4].z).toBeGreaterThan(24);
});

test('F021 quay patrol reuses models, bounds instance buffers on return, and releases on stop', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 900, height: 680 });
  await page.addInitScript(() => {
    let id = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.advanceMainFrame = time => {
      const callbacks = [...pending.values()]; pending.clear();
      for (const callback of callbacks) callback(time);
    };
  });
  const requests = [];
  page.on('request', request => {
    if (/\/models\/vegetation\/.*\.glb$/.test(request.url())) requests.push(request.url());
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?inspect=1&backend=webgl2&start=quay&scenery=original');
  await requireMainScene(page, testInfo);
  await expect.poll(() => page.evaluate(() => {
    window.advanceMainFrame(performance.now());
    const { vegetation } = JSON.parse(document.querySelector('#scene-diagnostics').textContent);
    return Object.values(vegetation.models).filter(state => state === 'ready').length;
  })).toBe(3);
  const samples = await page.evaluate(() => {
    let time = performance.now() + 200;
    const read = () => {
      const { player, vegetation, streaming, world, drawCalls, triangles, gpuBytes } =
        JSON.parse(document.querySelector('#scene-diagnostics').textContent);
      return { position: player.pose.position, vegetation, world: world.playerTile.id,
        drawCalls, triangles, gpuBytes, loaded: streaming.loaded, unloaded: streaming.unloaded,
        resident: streaming.resident, waiting: streaming.waitingForCollision };
    };
    const route = [read()];
    // Two returns to each end. Actual player input/collision; one rendered
    // update per eight fixed steps. These are counts, not frame timings.
    for (const code of ['KeyD', 'KeyA', 'KeyD', 'KeyA']) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let frame = 1; frame <= 105; frame++) {
        time += 8000 / 60;
        window.advanceMainFrame(time);
        if (frame % 15 === 0) route.push(read());
      }
      window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    }
    return route;
  });
  expect(requests).toHaveLength(3);
  expect(new Set(requests).size).toBe(3);
  expect(samples[7].position.x - samples[0].position.x).toBeGreaterThan(35);
  expect(samples[7].world).not.toBe(samples[0].world);
  expect(samples[28].unloaded).toBeGreaterThan(0);
  expect(samples[28].loaded).toBeGreaterThan(samples[0].loaded);
  let batchedMultiple = false;
  for (const { position, vegetation, resident, waiting } of samples) {
    const sites = Object.values(vegetation.instances).reduce((a, n) => a + n, 0);
    expect(vegetation.cachedPrimitives).toBe(3);
    expect(vegetation.instanceBufferBytes).toBe(sites * 64);
    expect(vegetation.batches).toBeLessThanOrEqual(sites);
    expect(vegetation.batches).toBeLessThanOrEqual(resident * 3);
    expect(resident).toBeLessThanOrEqual(64);
    expect(waiting).toBe(false);
    expect(position.y).toBeGreaterThan(.86);
    batchedMultiple ||= vegetation.batches < sites;
  }
  expect(batchedMultiple).toBe(true);
  for (const [first, second] of [[samples[7], samples[21]], [samples[14], samples[28]]]) {
    expect(second.world).toBe(first.world);
    expect(second.vegetation).toEqual(first.vegetation);
    // A small renderer cache can persist across frames; it must not grow
    // in proportion to every batch evicted and recreated on the same route.
    expect(second.gpuBytes).toBeLessThanOrEqual(first.gpuBytes + 16 * 1024);
  }
  await testInfo.attach('quay-resource-route', { body: JSON.stringify(samples, null, 2), contentType: 'application/json' });
  await page.locator('#stop-scene').click();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'stopped');
  const stopped = await page.locator('#scene-diagnostics').evaluate(output => JSON.parse(output.textContent));
  expect(stopped.vegetation).toEqual({ models: {}, instances: {}, batches: 0, cachedPrimitives: 0, instanceBufferBytes: 0 });
  expect(stopped.gpuBytes).toBe(0);
  expect(errors).toEqual([]);
});

test('F066 installed island models keep the original door and dock collision; failed assets keep fallback', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 900, height: 680 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const read = () => page.locator('#scene-diagnostics').evaluate(output => JSON.parse(output.textContent));
  const visit = async (start, ids) => {
    await page.goto(`/?inspect=1&backend=webgl2&start=${start}`);
    await requireMainScene(page, testInfo);
    await expect.poll(async () => {
      const { scenery } = await read();
      return ids.every(id => scenery.placed.includes(id)) && !Object.values(scenery.models).includes('loading');
    }).toBe(true);
    return read();
  };
  const shop = await visit('harbor-east-3', ['harbor-east-3', 'harbor-east-4']);
  expect(shop.scenery.fallbackPieces).toBe(0);
  expect(shop.scenery.models).toMatchObject({
    'single-storey-ranch-house-3880ea': 'ready', 'one-storey-shop-row-83c958': 'ready',
  });
  const dock = await visit('dock', ['dock:pier-head', 'dock:boardwalk-3', 'dock:tide-gauge', 'dock:catch']);
  await page.reload();
  await requireMainScene(page, testInfo);
  await expect.poll(async () => (await read()).scenery.placed).toEqual(dock.scenery.placed);
  expect((await read()).scenery.models).toEqual(dock.scenery.models);
  await visit('fuel-station', ['fuel-station:pump-0', 'fuel-station:pump-1']);
  await visit('beach', ['beach:chair-0', 'beach:chair-1', 'beach:chair-2']);

  await page.route('**/single-storey-ranch-house-3880ea.glb', route => route.fulfill({ status: 404 }));
  await page.goto('/?inspect=1&backend=webgl2&start=harbor-east-3');
  await requireMainScene(page, testInfo);
  await expect.poll(async () => (await read()).scenery.models['single-storey-ranch-house-3880ea']).toBe('unavailable');
  const fallback = await read();
  expect(fallback.scenery.placed).not.toContain('harbor-east-4');
  expect(fallback.scenery.fallbackPieces).toBeGreaterThan(0);
  expect(fallback.physics.colliders).toBe(5 + fallback.terrainTiles + fallback.parkedHullCount + fallback.shorelineBarrierCount + fallback.interactiveProps.length + fallback.treeColliderCount);
  expect(errors).toEqual([]);
  await page.getByRole('button', { name: 'Stop scene' }).click();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'stopped');
  expect((await read()).scenery).toEqual({ models: {}, placed: [], fallbackPieces: 0 });
  expect((await read()).gpuBytes).toBe(0);

  const walked = await districtWalk(page, testInfo, 'harbor-east-3', 'KeyS', 40);
  expect(walked.first.scenery.placed).toContain('harbor-east-3');
  expect(walked.first.player.pose.position.z - walked.start.player.pose.position.z).toBeGreaterThan(1.5);
  expect(walked.first.player.pose.position.z).toBeGreaterThan(-200);
  expect(walked.first.player.pose.position.z).toBeLessThan(-198.8);
  expect(walked.end.player.pose.position.z).toBeCloseTo(walked.first.player.pose.position.z, 3);
});

test('F022 adaptive quality sheds detail, lowers resolution, and recovers without changing the world', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 720, height: 600 });
  await page.addInitScript(() => {
    let next = 0, time = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++next, callback); return next; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.feedQualityFrames = (dt, ms) => {
      for (let i = 0; i < Math.ceil(ms / dt); i++) {
        time += dt;
        const callbacks = [...pending.values()];
        pending.clear();
        for (const callback of callbacks) callback(time);
      }
    };
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?inspect=1&start=quay&backend=webgl2&quality=auto');
  await requireMainScene(page, testInfo);
  const control = page.getByRole('combobox', { name: 'Graphics quality' });
  const active = page.locator('#graphics-quality');
  const read = () => page.locator('#scene-diagnostics').evaluate(output => JSON.parse(output.textContent));
  const advance = (dt, ms) => page.evaluate(([dt, ms]) => window.feedQualityFrames(dt, ms), [dt, ms]);
  await expect(control).toHaveValue('auto');
  await expect(active).toHaveAttribute('data-tier', 'high');
  await expect.poll(async () => {
    await advance(16, 16);
    return (await read()).scenery.placed;
  }).toContain('dock:catch');
  const high = await read();

  await advance(50, 2200);
  await expect(active).toHaveAttribute('data-tier', 'balanced');
  const balanced = await read();
  expect(balanced.pixelRatio).toBe(high.pixelRatio);
  expect(balanced.scenery.placed).not.toContain('dock:catch');
  expect(balanced.scenery.placed).toContain('dock:pier-head');

  await advance(50, 3100);
  await expect(active).toHaveAttribute('data-tier', 'low');
  const low = await read();
  expect(low.pixelRatio).toBeCloseTo(high.pixelRatio * .75);
  const buffer = await page.locator('#world-view canvas').evaluate(canvas => ({ width: canvas.width, height: canvas.height }));
  expect(buffer).toEqual({ width: Math.floor(high.width * low.pixelRatio), height: Math.floor(high.height * low.pixelRatio) });
  expect(low.width).toBe(high.width);
  expect(low.height).toBe(high.height);
  expect(low.camera.aspect).toBe(high.camera.aspect);
  expect(low.world.playerTile).toEqual(high.world.playerTile);
  expect(low.physics.colliders).toBe(high.physics.colliders);
  expect(low.player.groundSurface).toBe(high.player.groundSurface);
  expect(low.scenery.placed).toContain('dock:boardwalk-3');

  await advance(18, 6400);
  await expect(active).toHaveAttribute('data-tier', 'balanced');
  // Pure tests cover the second automatic recovery and failed-upgrade
  // cooldowns; verify the manual override and visible restore here.
  await control.selectOption('high');
  await advance(18, 18);
  await expect(active).toHaveAttribute('data-tier', 'high');
  expect((await read()).scenery.placed).toContain('dock:catch');

  await control.selectOption('low');
  await advance(50, 450);
  await expect(active).toHaveAttribute('data-tier', 'low');
  await page.getByRole('button', { name: 'Stop scene' }).click();
  await expect(control).toHaveCount(0);
  await page.getByRole('button', { name: 'Start scene' }).click();
  await requireMainScene(page, testInfo);
  await expect(control).toHaveValue('low');
  await expect(active).toHaveAttribute('data-tier', 'low');
  expect(errors).toEqual([]);
});
