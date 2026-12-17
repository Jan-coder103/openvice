import { selectGraphicsQuality } from './quality-settings.mjs';
import { test, expect } from '@playwright/test';

test('F023 real litter loads near the dock, unloads on walking away, and honors graphics quality', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 600 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const requests = [];
  page.on('request', request => {
    if (request.url().includes('/models/props/small/')) requests.push(request.url());
  });
  await page.addInitScript(() => {
    const pending = new Map();
    let id = 0, time = 0;
    window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.stepAmbientView = (count, code) => {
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
  await page.goto('/?inspect=1&start=dock&backend=webgl2');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      return Boolean(gl);
    }), 'No WebGL 2 context available on this host.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  const diagnostics = page.locator('#scene-diagnostics');
  const read = () => diagnostics.evaluate(output => JSON.parse(output.textContent));
  const advance = (n, key) => page.evaluate(([n, key]) => window.stepAmbientView(n, key), [n, key]);
  const near = 'ambient:quay-3';
  await expect.poll(async () => { await advance(3); return (await read()).ambient.placed; }).toContain(near);
  const initial = await read();
  expect(initial.ambient.models).toEqual({ 'bottle-ca0f79': 'ready', 'coffee-cup-90be67': 'ready' });
  expect(requests).toHaveLength(2);

  await advance(104, 'KeyW');
  const pier = await read();
  expect(pier.player.pose.position.z).toBeLessThan(-238);
  expect(pier.ambient.placed).not.toContain(near);

  await advance(88, 'KeyS');
  expect((await read()).ambient.placed).toContain(near);
  expect(requests).toHaveLength(2);
  // Let the last walking camera update finish its tile handoff.
  await advance(12);
  const colliders = (await read()).physics.colliders;
  await selectGraphicsQuality(page, 'balanced');
  await advance(3);
  expect((await read()).ambient.placed).toEqual([]);
  expect((await read()).physics.colliders).toBe(colliders);
  await selectGraphicsQuality(page, 'high');
  await advance(3);
  expect((await read()).ambient.placed).toContain(near);

  await page.getByRole('button', { name: 'Stop scene' }).click();
  await expect(status).toHaveAttribute('data-state', 'stopped');
  expect((await read()).ambient).toEqual({ models: {}, placed: [], fallbackPieces: 0 });
  expect(errors).toEqual([]);
});
