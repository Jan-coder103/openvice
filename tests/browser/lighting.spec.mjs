import { selectGraphicsQuality } from './quality-settings.mjs';
import { test, expect } from '@playwright/test';

const route = '/?inspect=1&start=props&car=parked:4&backend=webgl2&quality=high';
const shadowless = { enabled: false, mapWidth: 0, mapHeight: 0, texelWidth: 0, texelHeight: 0, window: null };

/** The scene is up and its streamed art, tiles and first simulation steps have settled. */
async function settled(page, advance = async () => {}) {
  await expect.poll(async () => {
    await advance();
    return page.locator('#scene-diagnostics').evaluate(out => {
      const s = JSON.parse(out.textContent);
      return s.physics.steps > 20 && s.streaming.pendingLoads === 0 && !s.streaming.waitingForCollision
        && ![...Object.values(s.vegetation.models), ...Object.values(s.scenery.models), ...Object.values(s.ambient.models),
          ...(s.residents?.art?.models ? Object.values(s.residents.art.models) : [])].includes('loading');
    });
  }, { timeout: 60_000 }).toBe(true);
}

test('F041 renders sun shadows at one camera without changing geometry, placement or collision', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 900, height: 640 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !/404|Failed to load resource/.test(message.text())) errors.push(message.text());
    if (message.type() === 'warning' && /THREE\.|GL_INVALID|feedback loop/i.test(message.text())) errors.push(message.text());
  });
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const status = page.locator('#scene-status');
  const results = [];
  const captures = [];
  for (const original of [true, false]) {
    await page.goto(route + (original ? '&shadows=original' : ''));
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
    if (await status.getAttribute('data-state') === 'failed') {
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
        'No usable WebGL 2 context on this host.');
    }
    await expect(status).toHaveAttribute('data-state', 'running');
    await settled(page);
    await page.locator('#developer-menu summary').click();
    const capture = await page.locator('#world-view').screenshot();
    captures.push(capture.toString('base64'));
    await testInfo.attach(original ? 'original-roadside' : 'shadowed-roadside', { body: capture, contentType: 'image/png' });
    await page.locator('#developer-menu summary').click();
    results.push(await read());
    await page.locator('#stop-scene').click();
    await expect(status).toHaveAttribute('data-state', 'stopped');
    const stopped = await read();
    expect(stopped.gpuBytes).toBe(0);
    expect(stopped.shadows).toEqual(shadowless);
  }
  const [before, after] = results;
  expect(before.shadows).toEqual(shadowless);
  expect(after.shadows.enabled).toBe(true);
  expect(after.shadows.texelWidth).toBeLessThan(0.04);
  expect(after.shadows.texelHeight).toBeLessThan(0.04);
  expect(after.shadows.window.width).toBeGreaterThan(0);
  expect(after.shadows.window.height).toBeGreaterThan(0);
  expect(after.shadows.window.near).toBeGreaterThan(0);
  expect(after.shadows.window.far).toBeGreaterThan(after.shadows.window.near);
  // The pass changes pixels and rendering cost only.
  expect(after.camera).toEqual(before.camera);
  expect(after.lighting).toEqual(before.lighting);
  expect(after.scenery.placed).toEqual(before.scenery.placed);
  // Extra caster tiles may add collision content; nothing already present may vanish.
  expect(after.physics.colliders).toBeGreaterThanOrEqual(before.physics.colliders);
  expect(after.drawCalls).toBeGreaterThan(before.drawCalls);
  expect(after.triangles).toBeGreaterThan(before.triangles);
  // Off-screen casters add tiles nearest first and stay inside the streaming budget.
  expect(after.streaming.resident).toBeGreaterThan(before.streaming.resident);
  expect(after.streaming.peakResident).toBeLessThanOrEqual(64);
  const difference = await page.evaluate(async images => {
    const data = await Promise.all(images.map(async bytes => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + bytes;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, img.width, img.height).data;
    }));
    let changed = 0, darker = 0;
    for (let i = 0; i < data[0].length; i += 4) {
      const delta = (data[1][i] - data[0][i]) + (data[1][i + 1] - data[0][i + 1]) + (data[1][i + 2] - data[0][i + 2]);
      if (Math.abs(delta) > 12) changed++;
      if (delta < -12) darker++;
    }
    return { changed, darker };
  }, captures);
  expect(difference.changed).toBeGreaterThan(3000);
  // Shadows only remove light: nearly every changed pixel got darker.
  expect(difference.darker / difference.changed).toBeGreaterThan(0.97);
  expect(errors).toEqual([]);
});

test('F041 the shadow window follows the player and quality tiers switch the pass off and on', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 600 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'warning' && /THREE\.|GL_INVALID|feedback loop/i.test(message.text())) errors.push(message.text());
  });
  await page.addInitScript(() => {
    const pending = new Map();
    let id = 0, time = 0;
    window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.stepShadowView = (count, code) => {
      if (code) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let frame = 0; frame < count; frame++) {
        const callbacks = [...pending.values()];
        pending.clear();
        time += 1000 / 15;
        for (const callback of callbacks) callback(time);
      }
      if (code) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
  });
  await page.goto('/?inspect=1&start=props&car=parked:4&backend=webgl2');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'No WebGL 2 context available on this host.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const advance = (n, key) => page.evaluate(([n, key]) => window.stepShadowView(n, key), [n, key]);
  await settled(page, () => advance(3));
  await advance(4);
  const start = await read();
  expect(start.shadows.enabled).toBe(true);
  await advance(60, 'KeyW');
  const north = await read();
  await advance(45, 'KeyD');
  const east = await read();
  const moved = (from, to) => ({ x: to.player.pose.position.x - from.player.pose.position.x,
    z: to.player.pose.position.z - from.player.pose.position.z });
  const followed = (from, to) => ({ x: to.shadows.window.centre.x - from.shadows.window.centre.x,
    z: to.shadows.window.centre.z - from.shadows.window.centre.z });
  expect(moved(start, north).z).toBeLessThan(-3);
  expect(moved(north, east).x).toBeGreaterThan(2);
  for (const [from, to] of [[start, north], [north, east]]) {
    // The window follows the visible ground, not the player exactly: its centre rides on
    // whole texels and the frustum's ground intersection shifts as the camera advances.
    expect(followed(from, to).x).toBeCloseTo(moved(from, to).x, 0);
    expect(followed(from, to).z).toBeCloseTo(moved(from, to).z, 0);
    expect(to.shadows.window.width).toBe(start.shadows.window.width);
    expect(to.shadows.window.height).toBe(start.shadows.window.height);
    expect(to.streaming.peakResident).toBeLessThanOrEqual(64);
  }
  // Balanced and Low shed the pass; collision and simulation never depend on it.
  const colliders = east.physics.colliders;
  const shadowed = east.drawCalls;
  await selectGraphicsQuality(page, 'balanced');
  await advance(4);
  expect((await read()).shadows.enabled).toBe(false);
  expect((await read()).drawCalls).toBeLessThan(shadowed);
  expect((await read()).physics.colliders).toBe(colliders);
  await selectGraphicsQuality(page, 'low');
  await advance(4);
  expect((await read()).shadows.enabled).toBe(false);
  await selectGraphicsQuality(page, 'high');
  await advance(4);
  const restored = await read();
  expect(restored.shadows.enabled).toBe(true);
  expect(restored.drawCalls).toBeGreaterThan(0);
  expect(restored.physics.colliders).toBe(colliders);
  await page.getByRole('button', { name: 'Stop scene' }).click();
  await expect(status).toHaveAttribute('data-state', 'stopped');
  expect((await read()).gpuBytes).toBe(0);
  expect(errors).toEqual([]);
});
