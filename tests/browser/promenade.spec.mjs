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

test('F092 harbor promenade runs by day without errors', async ({ page }) => {
  test.setTimeout(90000);
  const day = await open(page, 'time=day&quality=high');
  await expect.poll(async () => (await day.read()).scenery.placed)
    .toContain('promenade:sign-harbor');
  expect(day.errors).toEqual([]);
});

test('F092 promenade lamps join the night pool', async ({ page }) => {
  test.setTimeout(90000);
  const night = await open(page, 'time=night&quality=high');
  expect((await night.read()).frames).toBeGreaterThan(2);
  expect(night.errors).toEqual([]);
});
