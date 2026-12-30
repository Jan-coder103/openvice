import { test, expect } from '@playwright/test';

// F146: M opens the island map, clicking a destination runs the cloud
// transition and lands the player near the clicked point, on dry land.
test('map click teleports through the cloud transition', async ({ page }) => {
  test.setTimeout(155_000);
  await page.setViewportSize({ width: 950, height: 650 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?inspect=1&backend=webgl2&quality=low&time=day');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 35000 });
  if (await status.getAttribute('data-state') === 'failed')
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'WebGL 2 unavailable');
  await expect(status).toHaveAttribute('data-state', 'running');
  const diagnostics = () => page.evaluate(() =>
    JSON.parse(document.querySelector('#scene-diagnostics').textContent));
  await expect.poll(async () => (await diagnostics()).streaming.waitingForCollision,
    { timeout: 30000 }).toBe(false);
  const origin = (await diagnostics()).player.pose.position;

  await page.keyboard.press('KeyM');
  const dialog = page.getByRole('dialog', { name: 'Island map' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Click the map to teleport there');
  const image = dialog.locator('img');
  const box = await image.boundingBox();
  // Heron Coast Guard Station area, far from the inspection spawn.
  const target = { x: 1018, z: -474 };
  await page.mouse.click(box.x + box.width * (target.x + 468) / 1898,
    box.y + box.height * (target.z + 590) / 825);
  await expect(dialog).toBeHidden();
  await expect(page.locator('.cloud-transition')).toBeVisible();

  await expect.poll(async () => (await diagnostics()).interaction.teleport,
    { timeout: 60000 }).toBe('idle');
  const arrived = await diagnostics();
  const position = arrived.player.pose.position;
  expect(Math.hypot(position.x - origin.x, position.z - origin.z)).toBeGreaterThan(200);
  expect(Math.hypot(position.x - target.x, position.z - target.z)).toBeLessThan(80);
  expect(arrived.player.groundSurface).not.toBe('water');
  expect(arrived.streaming.waitingForCollision).toBe(false);
  expect(errors).toEqual([]);
});
