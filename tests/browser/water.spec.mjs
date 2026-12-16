import { expect, test } from '@playwright/test';

async function open(page, query) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(`/?inspect=1&start=harbor&backend=webgl2&${query}`);
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 25000 });
  if (await status.getAttribute('data-state') === 'failed')
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No usable WebGL 2.');
  await expect(status).toHaveAttribute('data-state', 'running');
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  await expect.poll(async () => (await read()).frames).toBeGreaterThan(2);
  return { errors, read };
}

test('F091 water detail follows quality tier at the harbor by day', async ({ page }) => {
  test.setTimeout(90000);
  const high = await open(page, 'time=day&quality=high');
  expect((await high.read()).water.detail).toBe(1);
  expect(high.errors).toEqual([]);
  const low = await open(page, 'time=day&quality=low');
  expect((await low.read()).water.detail).toBe(0);
  expect(low.errors).toEqual([]);
});

test('F091 water keeps moon glitter at night without errors', async ({ page }) => {
  test.setTimeout(90000);
  const night = await open(page, 'time=night&quality=balanced');
  const snapshot = await night.read();
  expect(snapshot.water.detail).toBeCloseTo(.55);
  expect(snapshot.water.glitter).toBeGreaterThan(0);
  expect(night.errors).toEqual([]);
});

test('F091/F094 shaded South Beach still supports walking, swimming and shore return', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewportSize({ width: 800, height: 640 });
  await page.addInitScript(() => {
    let time = 0, id = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
    window.cancelAnimationFrame = handle => pending.delete(handle);
    window.stepShore = code => {
      if (code) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      time += 125;
      const frame = [...pending.values()];
      pending.clear();
      for (const callback of frame) callback(time);
      if (code) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
  });
  await page.goto('/?inspect=1&start=beach&backend=webgl2&time=day&quality=high');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 25000 });
  if (await status.getAttribute('data-state') === 'failed')
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No usable WebGL 2.');
  await expect(status).toHaveAttribute('data-state', 'running');
  const step = code => page.evaluate(code => {
    window.stepShore(code);
    return JSON.parse(document.querySelector('#scene-diagnostics').textContent);
  }, code);
  let snapshot = await step(null);
  for (let i = 0; i < 45 && snapshot.player?.groundSurface !== 'sand'; i++) snapshot = await step(null);
  expect(snapshot.player.groundSurface).toBe('sand');
  expect(snapshot.water.detail).toBe(1);
  for (let i = 0; i < 50 && snapshot.player.locomotion !== 'swimming'; i++) snapshot = await step('KeyS');
  expect(snapshot.player.locomotion).toBe('swimming');
  expect(snapshot.player.groundSurface).toBe('water');
  for (let i = 0; i < 50 && snapshot.player.locomotion !== 'walking'; i++) snapshot = await step('KeyW');
  expect(snapshot.player.locomotion).toBe('walking');
  expect(snapshot.player.groundSurface).toBe('sand');
  expect(errors).toEqual([]);
});

test('F091/F094 the second island waterfront renders with the shoreline finish', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewportSize({ width: 900, height: 640 });
  await page.goto('/?inspect=1&start=waterfront&backend=webgl2&time=dusk&quality=balanced');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 25000 });
  if (await status.getAttribute('data-state') === 'failed')
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No usable WebGL 2.');
  await expect(status).toHaveAttribute('data-state', 'running');
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  await expect.poll(async () => (await read()).frames).toBeGreaterThan(5);
  const scene = await read();
  expect(scene.backend).toBe('webgl2');
  expect(scene.player.pose.position.x).toBeGreaterThan(1000);
  expect(scene.water.detail).toBeCloseTo(.55);
  expect(scene.drawCalls).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
