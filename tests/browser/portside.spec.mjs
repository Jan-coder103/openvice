import { test, expect } from '@playwright/test';

test('F121 Portside Works loads at the foot gate with its worker cast', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 950, height: 650 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?inspect=1&backend=webgl2&quality=balanced&start=portside&street-life=1&time=day');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 35000 });
  if (await status.getAttribute('data-state') === 'failed')
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'WebGL 2 unavailable');
  await expect(status).toHaveAttribute('data-state', 'running');
  const snapshot = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  await expect.poll(async () => (await snapshot()).streaming.waitingForCollision, { timeout: 30000 }).toBe(false);
  await expect.poll(async () => (await snapshot()).fixedAmbient?.id, { timeout: 30000 })
    .toBe('portside-works');
  const s = await snapshot();
  expect(Math.hypot(s.player.pose.position.x - 257.5, s.player.pose.position.z + 136.2))
    .toBeLessThan(3);
  expect(s.fixedAmbient.actors.length).toBeGreaterThanOrEqual(4);
  expect(errors).toEqual([]);
});
