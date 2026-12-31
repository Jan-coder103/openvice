import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

async function open(page, query, viewport = { width: 1200, height: 800 }) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize(viewport);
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

test('F094 ground detail follows quality tier by day', async ({ page }) => {
  test.setTimeout(90000);
  const high = await open(page, 'time=day&quality=high');
  expect((await high.read()).ground).toMatchObject({ variant: 'maps', large: 1, fine: 1 });
  expect(high.errors).toEqual([]);
  const balanced = await open(page, 'time=day&quality=balanced');
  expect((await balanced.read()).ground).toMatchObject({ variant: 'maps', large: 1, fine: 0 });
  expect(balanced.errors).toEqual([]);
  const low = await open(page, 'time=day&quality=low');
  expect((await low.read()).ground).toMatchObject({ variant: 'maps', large: 0, fine: 0 });
  expect(low.errors).toEqual([]);
});

test('F094 ground renders at night without errors', async ({ page }) => {
  test.setTimeout(90000);
  const night = await open(page, 'time=night&quality=high');
  expect((await night.read()).ground).toMatchObject({ variant: 'maps', large: 1, fine: 1 });
  expect(night.errors).toEqual([]);
});

for (const variant of ['original', 'maps', 'optimized']) {
  test(`ground ${variant} preserves quality and renders wet terrain`, async ({ page }) => {
    test.setTimeout(120000);
    const { read, errors } = await open(page, `time=day&quality=high&weather=rain&trace=1&ground=${variant}`, { width: 480, height: 320 });
    await expect.poll(async () => (await read()).frames, {timeout: 30000}).toBeGreaterThan(8);
    expect((await read()).ground).toMatchObject({ variant, large: 1, fine: 1, wet: 1 });
    await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running');
    expect(errors).toEqual([]);
  });
}

// The normal game ignores inspection-only A/C overrides; confirm the actual startup trace.
test('ordinary gameplay uses packed maps even with an inspection-only override', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 480, height: 320 });
  await page.goto('/?backend=webgl2&quality=high&ground=original&trace=1');
  const playButton = page.getByRole('button', { name: 'Play', exact: true });
  if (await playButton.isVisible().catch(() => false)) {
    await playButton.click();
    await page.getByRole('button', { name: /Original island/ }).click();
  }
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 30000 });
  if (await status.getAttribute('data-state') === 'failed')
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No usable WebGL 2.');
  await expect(status).toHaveAttribute('data-state', 'running');
  await page.evaluate(() => new Promise(resolve => {
    let n = 0;
    const frame = () => ++n < 5 ? requestAnimationFrame(frame) : resolve();
    requestAnimationFrame(frame);
  }));
  await page.keyboard.press('F3');
  const stop = page.getByRole('button', { name: 'Stop performance recording' });
  if (await stop.isVisible()) await stop.click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export performance trace' }).click();
  const report = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
  expect(report.context.flags).toMatchObject({ inspect: false, groundVariant: 'maps', quality: 'high' });
  expect(report.frames.some(f => f.drawCalls > 0)).toBe(true);
  expect(errors).toEqual([]);
});
