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
