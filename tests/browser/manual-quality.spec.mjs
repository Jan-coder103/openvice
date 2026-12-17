import { test, expect } from '@playwright/test';
import { openQualitySettings, selectGraphicsQuality } from './quality-settings.mjs';

const base = '/?inspect=1&start=quay&backend=webgl2';
async function ready(page) {
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running', { timeout: 30_000 });
}
const snapshot = page => page.locator('#scene-diagnostics').evaluate(output => JSON.parse(output.textContent));

test('F022 manual presets survive slow and fast frames, a scene restart and a reload', async ({ page }) => {
  test.setTimeout(120_000);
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
  // An old Auto link must not recreate adaptive behavior.
  await page.goto(base + '&quality=auto');
  await ready(page);
  const advance = (dt, ms = dt) => page.evaluate(([dt, ms]) => window.feedQualityFrames(dt, ms), [dt, ms]);
  await expect(page.locator('#developer-menu select')).toHaveCount(0);
  const control = await openQualitySettings(page);
  await expect(control).toHaveValue('high');
  expect(await control.locator('option').evaluateAll(options => options.map(option => option.value)))
    .toEqual(['high', 'balanced', 'low']);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect.poll(async () => {
    await advance(16);
    return (await snapshot(page)).scenery.placed;
  }, { timeout: 25_000 }).toContain('dock:catch');
  await advance(200, 3200);
  const high = await snapshot(page);
  expect(high.qualityTier).toBe('high');
  expect(high.streaming.pendingLoads).toBe(0);

  await selectGraphicsQuality(page, 'balanced');
  await advance(16);
  const balanced = await snapshot(page);
  expect(balanced.qualityTier).toBe('balanced');
  expect(balanced.pixelRatio).toBe(high.pixelRatio);
  expect(balanced.scenery.placed).not.toContain('dock:catch');
  expect(balanced.scenery.placed).toContain('dock:pier-head');

  await selectGraphicsQuality(page, 'low');
  await advance(16, 5300);
  const low = await snapshot(page);
  expect(low.qualityTier).toBe('low');
  expect(low.pixelRatio).toBeCloseTo(high.pixelRatio * .75);
  const buffer = await page.locator('#world-view canvas').evaluate(canvas => ({ width: canvas.width, height: canvas.height }));
  expect(buffer).toEqual({ width: Math.floor(high.width * low.pixelRatio), height: Math.floor(high.height * low.pixelRatio) });
  expect(low.camera.aspect).toBe(high.camera.aspect);
  expect(low.world.playerTile).toEqual(high.world.playerTile);
  expect(low.physics.colliders).toBe(high.physics.colliders);
  expect(low.scenery.placed).toContain('dock:boardwalk-3');

  await page.getByRole('button', { name: 'Stop scene' }).evaluate(button => button.click());
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'stopped');
  await page.getByRole('button', { name: 'Start scene' }).evaluate(button => button.click());
  await ready(page);
  await advance(16);
  expect((await snapshot(page)).qualityTier).toBe('low');

  await page.goto(base);
  await ready(page);
  await advance(16);
  expect((await snapshot(page)).qualityTier).toBe('low');
  await selectGraphicsQuality(page, 'high');
  await advance(16);
  expect((await snapshot(page)).scenery.placed).toContain('dock:catch');
  expect(errors).toEqual([]);
});

test.describe('mobile settings', () => {
  test.skip(({ browserName }) => browserName === 'firefox', 'Firefox does not support Playwright mobile emulation.');
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 720 } });
  test('F022 touch settings select and remember the same fixed preset', async ({ page }) => {
    await page.goto(base);
    await ready(page);
    const control = await openQualitySettings(page, { touch: true });
    await control.selectOption('balanced');
    await page.getByRole('button', { name: 'Back', exact: true }).tap();
    await page.getByRole('button', { name: 'Resume', exact: true }).tap();
    await expect.poll(async () => (await snapshot(page)).qualityTier).toBe('balanced');
    await page.reload();
    await ready(page);
    await expect(await openQualitySettings(page, { touch: true })).toHaveValue('balanced');
  });
});
