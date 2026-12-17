import { test, expect } from '@playwright/test';

test('F111 lifeguard patrols the south beach by day in front of the tower post', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 950, height: 650 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?inspect=1&backend=webgl2&quality=balanced&start=lifeguard&time=day');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 35000 });
  if (await status.getAttribute('data-state') === 'failed')
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'WebGL 2 unavailable');
  await expect(status).toHaveAttribute('data-state', 'running');
  const snapshot = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  await expect.poll(async () => (await snapshot()).streaming.waitingForCollision, { timeout: 30000 }).toBe(false);
  await expect.poll(async () => (await snapshot()).wildlife.live.map(a => a.id), { timeout: 30000 })
    .toContain('lifeguard');
  await expect.poll(async () => (await snapshot()).wildlife.art.models.lifeguard, { timeout: 30000 })
    .toBe('ready');
  const s = await snapshot();
  const guard = s.wildlife.live.find(a => a.id === 'lifeguard');
  expect(guard.x).toBeGreaterThanOrEqual(293);
  expect(guard.x).toBeLessThanOrEqual(309);
  expect(Math.hypot(s.player.pose.position.x - 296.5, s.player.pose.position.z - 8.6)).toBeLessThan(3);
  expect(errors).toEqual([]);
});
