import { expect, test } from '@playwright/test';

// F116: buy the Palms Motel at reception, then enter the owner's suite.
// Seeded places are MOTEL.reception and MOTEL.suiteDoor from src/world/motel.ts.
const SAVE = 'openvice.progress.inspection';
const RECEPTION = { x: 67.84, z: 8.49 };
const SUITE_DOOR = { x: 88.85, z: 4.68 };

async function setup(page, seed) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.addInitScript(({ key, seed }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version: 1, place: { ...seed.place, worldRevision: 6 }, balance: seed.balance,
      completedDeliveries: [], vehicleDeliveries: 0, garage: null,
      ...(seed.owned ? { motelOwned: true } : {}),
    }));
    let time = 0, id = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
    window.cancelAnimationFrame = id => pending.delete(id);
    window.stepMotel = (frames, codes, frameMs) => {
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
    page.evaluate(([n, codes, ms]) => window.stepMotel(n, codes, ms), [n, codes, ms]);
  await page.goto('/?inspect=1&motel=1&interiors=1&save=1&time=day&quality=balanced&backend=webgl2');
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

test('F116 buying the motel at reception persists ownership', async ({ page }) => {
  const { read, advance, errors } = await setup(page, { balance: 2000, place: RECEPTION });
  expect((await read()).motel.owned).toBe(false);
  await expect.poll(async()=>{await advance(6);return page.locator('#vehicle-hint').textContent();},{timeout:20000}).toContain('Palms Motel');
  await advance(2, ['KeyE']);
  const dialog = page.locator('.motel-panel');
  await expect(dialog).toHaveJSProperty('open', true);
  await dialog.getByRole('button', { name: /Buy/ }).click();
  await advance(4);
  expect((await read()).motel.owned).toBe(true);
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE);
  expect(saved.motelOwned).toBe(true);
  expect(saved.balance).toBe(500);
  expect(errors).toEqual([]);
});

test('F116 the owner can enter and leave the suite', async ({ page }) => {
  const { read, advance, errors } = await setup(page, { balance: 100, place: SUITE_DOOR, owned: true });
  expect((await read()).motel.owned).toBe(true);
  await advance(2, ['KeyE']);
  await expect.poll(async () => { await advance(6); return (await read()).interior; },
    { timeout: 15000 }).toBe('motel-suite');
  await advance(2, ['KeyE']);
  await expect.poll(async () => { await advance(6); return (await read()).motel?.owned; },
    { timeout: 15000 }).toBe(true);
  expect(errors).toEqual([]);
});
