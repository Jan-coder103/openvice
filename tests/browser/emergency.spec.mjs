import { expect, test } from '@playwright/test';

// F118: boarding the hospital ambulance dispatches the first patient.
test('F118 ambulance shift starts on boarding and can be ended', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.addInitScript(() => {
    let time = 0, id = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
    window.cancelAnimationFrame = id => pending.delete(id);
    window.stepEmergency = (frames, codes, frameMs) => {
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let i = 0; i < frames; i++) {
        time += frameMs;
        const batch = [...pending.values()];
        pending.clear();
        for (const callback of batch) callback(time);
      }
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
  });
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const advance = (n = 1, codes = [], ms = 1000 / 30) =>
    page.evaluate(([n, codes, ms]) => window.stepEmergency(n, codes, ms), [n, codes, ms]);
  await page.goto('/?inspect=1&start=emergency&time=day&quality=balanced&backend=webgl2');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 25000 });
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No usable WebGL 2 context.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  await page.locator('#developer-menu').evaluate(menu => { menu.open = false; });
  await expect.poll(async () => { await advance(6); return (await read()).physics?.steps ?? 0; }).toBeGreaterThan(8);
  await advance(2, ['KeyE']);
  await expect.poll(async () => { await advance(2); return (await read()).interaction?.mounted; })
    .toBe('hospital:ambulance');
  const state = await read();
  expect(state.emergency.active).toBeTruthy();
  expect(state.emergency.objective.kind).toBe('emergency-pickup');
  await expect(page.locator('.game-delivery')).toContainText('Emergency callout');
  await page.locator('.game-delivery button').click();
  await expect.poll(async () => { await advance(2); return (await read()).emergency.active; }).toBeNull();
  expect(errors).toEqual([]);
});
