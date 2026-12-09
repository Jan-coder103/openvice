import { test, expect } from '@playwright/test';

test('R023 F3 and button show source metrics and opt-in collision visuals', async ({ page }, testInfo) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/?inspect=1');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed') {
    const unavailable = await page.evaluate(async () => {
      const gl = document.createElement('canvas').getContext('webgl2');
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      if (gl) return false;
      try { return !await navigator.gpu?.requestAdapter({ featureLevel: 'compatibility' }); }
      catch { return true; }
    });
    test.skip(unavailable, 'No usable graphics backend on this host.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  const panel = page.locator('#game-diagnostics');
  const button = page.getByRole('button', { name: 'Diagnostics (F3)' });
  const sceneSnapshot = () => page.locator('#scene-diagnostics')
    .evaluate(output => JSON.parse(output.textContent));

  await expect(panel).toBeHidden();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(async () => (await sceneSnapshot()).hitboxVisuals).toBe(0);
  await page.keyboard.press('F3');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText(/[1-9][0-9]*(?:\.[0-9])? FPS/);
  await expect(panel).toContainText(/[1-9]\d* triangles · [1-9]\d* draw calls/);
  await expect(panel).toContainText(/[1-9]\d* active tiles · \d+ pending loads · 2 actors/);

  await page.evaluate(() => {
    const field = document.createElement('input');
    field.id = 'shortcut-test-field';
    document.body.append(field);
    field.focus();
  });
  await page.keyboard.press('F3');
  await expect(panel).toBeVisible();
  await page.locator('#shortcut-test-field').evaluate(field => field.remove());

  await panel.getByLabel('World collision shapes').check();
  await expect.poll(async () => {
    const s = await sceneSnapshot();
    return s.collisionVisuals === s.terrainTiles && s.hitboxVisuals === 0;
  }).toBe(true);
  await panel.getByLabel('Actor hitboxes').check();
  await expect.poll(async () => {
    const s = await sceneSnapshot();
    return s.hitboxVisuals === 2 + Object.keys(s.vehicleHitboxes).length;
  }).toBe(true);
  await testInfo.attach('world-diagnostics', { body: await page.locator('#world-view').screenshot(),
    contentType: 'image/png' });

  await button.click();
  await expect(panel).toBeHidden();
  await expect.poll(async () => {
    const s = await sceneSnapshot();
    return [s.collisionVisuals, s.hitboxVisuals];
  }).toEqual([0, 0]);
  await button.click();
  await expect(panel).toBeVisible();
  await expect.poll(async () => {
    const s = await sceneSnapshot();
    return s.hitboxVisuals === 2 + Object.keys(s.vehicleHitboxes).length;
  }).toBe(true);

  await page.getByRole('button', { name: 'Stop scene' }).click();
  await expect(status).toHaveAttribute('data-state', 'stopped');
  await expect(button).toHaveCount(0);
  const stopped = await sceneSnapshot();
  assertResourcesReleased(stopped);
  await page.getByRole('button', { name: 'Start scene' }).click();
  await expect(status).toHaveAttribute('data-state', 'running');
  await expect(panel).toBeHidden();
  await panel.locator('input').evaluateAll(fields => fields.every(field => !field.checked))
    .then(unchecked => expect(unchecked).toBe(true));
  expect(pageErrors).toEqual([]);
});

function assertResourcesReleased(snapshot) {
  expect(snapshot.disposed).toBe(true);
  expect(snapshot.collisionVisuals).toBe(0);
  expect(snapshot.hitboxVisuals).toBe(0);
  expect(snapshot.gpuBytes).toBe(0);
}
