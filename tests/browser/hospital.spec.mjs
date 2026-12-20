import { expect, test } from '@playwright/test';

// F117: the treatment desk at the marked entrance. Seeded place is
// HOSPITAL.entrance from src/world/hospital.ts.
const SAVE = 'openvice.progress.inspection';
const ENTRANCE = { x: 254, z: 27.6 };

async function setup(page, seed) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.addInitScript(({ key, seed }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version: 1, place: { ...seed.place, worldRevision: 6 }, balance: seed.balance,
      completedDeliveries: [], vehicleDeliveries: 0, garage: null,
    }));
    let time = 0, id = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
    window.cancelAnimationFrame = id => pending.delete(id);
    window.stepHospital = (frames, codes, frameMs) => {
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let i = 0; i < frames; i++) {
        time += frameMs;
        const batch = [...pending.values()];
        pending.clear();
        for (const callback of batch) callback(time);
      }
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
  }, { key: SAVE, seed });
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const advance = (n = 1, codes = [], ms = 1000 / 30) =>
    page.evaluate(([n, codes, ms]) => window.stepHospital(n, codes, ms), [n, codes, ms]);
  await page.goto('/?inspect=1&hospital=1&save=1&time=day&quality=balanced&backend=webgl2');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 25000 });
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No usable WebGL 2 context.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  await page.locator('#developer-menu').evaluate(menu => { menu.open = false; });
  await expect.poll(async () => { await advance(6); return (await read()).physics?.steps ?? 0; }).toBeGreaterThan(8);
  return { read, advance, errors };
}

test('F117 the treatment desk opens at the entrance and reports full health', async ({ page }) => {
  const { read, advance, errors } = await setup(page, { balance: 200, place: ENTRANCE });
  expect((await read()).hospital.respawn).toEqual({ x: 254, z: 30.4 });
  await advance(2, ['KeyE']);
  const dialog = page.locator('.hospital-panel');
  await expect(dialog).toHaveJSProperty('open', true);
  await expect(dialog).toContainText('Town Hospital');
  await expect(dialog.getByRole('button', { name: /Get treated/ })).toBeDisabled();
  expect(errors).toEqual([]);
});
