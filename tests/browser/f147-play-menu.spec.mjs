import { test, expect } from '@playwright/test';
import { createCity, cityJSON, cityTilesPerSide, createCityHistory } from '../../src/editor/city.ts';
import { planRoads } from '../../src/editor/city-road-network.ts';

const B = (page, name) => page.getByRole('button', { name, exact: true });
const P = (x, z) => ({ x, z });

function fixture() {
  const doc = createCity(512, 'Menu Bay', 147, 'f147-menu-bay');
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++) for (let tx = 0; tx < cityTilesPerSide(doc); tx++) {
    const surfaces = [];
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const wx = (tx * 16 + x + .5) * 4 - 256, wz = (tz * 16 + z + .5) * 4 - 256;
      const v = Math.abs(wx) < 150 && Math.abs(wz) < 130 ? 2 : 0;
      if (surfaces.at(-2) === v) surfaces[surfaces.length - 1]++; else surfaces.push(v, 1);
    }
    if (surfaces.some((n, i) => i % 2 === 0 && n !== 0))
      doc.tiles.push({ tx, tz, surfaces, heights: Array(289).fill(.25) });
  }
  const plan = planRoads(doc, [[P(-110, 0), P(110, 0)]], 'local');
  if (plan.error) throw Error(plan.error);
  doc.nextId = Math.max(doc.nextId, plan.nextId);
  createCityHistory().commit(doc, plan.ops);
  doc.spawn = P(0, 9);
  doc.placements.push(
    { id: 'parked-1', assetId: 'legacy:minivan', point: P(2.4, 9), yaw: Math.PI / 2, scale: 1, origin: 'manual', parcelId: null, role: 'vehicle-spawn' },
    { id: 'bench-1', assetId: 'park-bench-dc8b62', point: P(-6, 12), yaw: 0, scale: 1, origin: 'manual', parcelId: null, role: 'static' },
    { id: 'lamp-1', assetId: 'cobra-head-street-light-3e25b8', point: P(8, 6), yaw: 0, scale: 1, origin: 'manual', parcelId: null, role: 'static' },
  );
  return doc;
}

async function cityProgressRow(page) {
  // Progress lives in the IndexedDB `progress` store (DB v4), keyed by
  // the imported city's new identity, never the fixture's hardcoded id.
  return page.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('openvice-cities');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const get = db.transaction(['progress'], 'readonly')
        .objectStore('progress').getAll();
      get.onerror = () => reject(get.error);
      get.onsuccess = () => { db.close(); resolve(get.result[0] ?? null); };
    };
  }));
}
async function cityProgress(page) {
  return (await cityProgressRow(page))?.checkpoint ?? null;
}

test('F147 title Play list starts saved map, pause/exit keeps per-city progress', async ({ page }) => {
  test.setTimeout(420000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    if (!localStorage.getItem('openvice.progress'))
      localStorage.setItem('openvice.progress', 'sentinel-original');
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?backend=webgl2&quality=low');
  // Title first: Play list shows the original world and no saved maps yet.
  await expect(B(page, 'Play')).toBeVisible({ timeout: 60000 });
  await B(page, 'Play').click();
  await expect(page.getByRole('button', { name: /Original island/ })).toBeVisible();
  await expect(page.getByText('No saved maps yet')).toBeVisible();
  if (process.env.F147_SHOTS) await page.screenshot({ path: process.env.F147_SHOTS + '/play-list-empty.png' });
  await B(page, 'Back').click();

  // Build/save a map in the editor, then return to the title.
  await B(page, 'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({
    name: 'menu-bay.city.json', mimeType: 'application/json',
    buffer: Buffer.from(cityJSON(fixture())),
  });
  const canvas = page.getByLabel('City 3D viewport');
  await expect(canvas).toHaveAttribute('data-terrain-ready', 'true', { timeout: 60000 });
  await B(page, 'Save').click();
  await expect(page.locator('.city-editor__status')).toContainText('City saved');
  await B(page, 'Main menu').click();
  await expect(canvas).toHaveCount(0);

  // Play list now offers the saved map next to the original world.
  await B(page, 'Play').click();
  const entry = page.getByRole('button', { name: /Menu Bay/ });
  await expect(entry).toBeVisible();
  await expect(entry).toBeEnabled();
  if (process.env.F147_SHOTS) await page.screenshot({ path: process.env.F147_SHOTS + '/play-list.png' });
  await entry.click();
  await expect(page.getByRole('region', { name: 'Custom map play' })).toBeVisible({ timeout: 60000 });
  await expect(page.locator('.game-health__number')).toHaveText('100', { timeout: 30000 });
  await expect(page.locator('.game-wallet')).toBeVisible();
  await page.keyboard.down('w');
  await page.waitForTimeout(2500);
  await page.keyboard.up('w');
  if (process.env.F147_SHOTS) {
    await page.waitForTimeout(800);
    await page.screenshot({ path: process.env.F147_SHOTS + '/custom-day.png' });
  }
  // Minimap opens with M; clicking it teleports under clouds to a far
  // validated landing (60, -40 on the 512 m map).
  await page.keyboard.press('m');
  await expect(page.locator('#island-map')).toBeVisible();
  if (process.env.F147_SHOTS) await page.screenshot({ path: process.env.F147_SHOTS + '/minimap.png' });
  const mapBox = await page.locator('.game-map-dialog__image').boundingBox();
  await page.mouse.click(mapBox.x + mapBox.width * (316 / 512),
    mapBox.y + mapBox.height * (216 / 512));
  await expect(page.locator('#island-map')).toBeHidden();
  await page.waitForTimeout(3000);

  // Pause menu: Esc opens it, Resume closes it, Esc + Exit returns to title.
  await page.keyboard.press('Escape');
  await expect(B(page, 'Resume')).toBeVisible();
  // Shared settings panel (D-203): same labels/scale as the original shell.
  const paused = page.getByRole('dialog', { name: 'Paused' });
  await paused.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(paused.getByRole('combobox', { name: 'Graphics quality', exact: true })).toBeVisible();
  await expect(paused.getByRole('checkbox', { name: 'Puddle reflections', exact: true })).toBeVisible();
  await expect(paused.getByRole('checkbox', { name: 'Wireframe view (V)', exact: true })).toBeVisible();
  await expect(paused.getByRole('slider', { name: 'Volume', exact: true })).toHaveAttribute('max', '1');
  await expect(paused.getByRole('slider', { name: 'Volume', exact: true })).toHaveAttribute('step', '.01');
  await expect(paused.getByRole('button', { name: 'Mute', exact: true }))
    .toHaveAttribute('aria-pressed', 'false');
  await paused.getByRole('button', { name: 'Settings', exact: true }).click();
  if (process.env.F147_SHOTS) await page.screenshot({ path: process.env.F147_SHOTS + '/pause.png' });
  await B(page, 'Resume').click();
  await expect(B(page, 'Resume')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Paused' }).getByRole('button', { name: 'Exit to title', exact: true }).click();
  await expect(B(page, 'Play')).toBeVisible({ timeout: 60000 });

  // Per-city progress was written; the original save sentinel is untouched.
  const stored = await page.evaluate(() => ({
    original: localStorage.getItem('openvice.progress'),
    legacyKeys: Object.keys(localStorage)
      .filter(k => k.startsWith('openvice.city-progress.')),
  }));
  expect(stored.original).toBe('sentinel-original');
  expect(stored.legacyKeys).toEqual([]);
  expect((await cityProgressRow(page)).cityId).not.toBe('f147-menu-bay');
  const progress = await cityProgress(page);
  expect(progress).toBeTruthy();
  expect(progress.cityId).not.toBe('f147-menu-bay');
  expect(progress.place).toBeTruthy();
  // Teleported far from the spawn (0, 9); the checkpoint is the
  // validated landing near (60, -40), support height included.
  expect(Math.hypot(progress.place.x - 60, progress.place.z + 40)).toBeLessThan(12);
  expect(typeof progress.place.y).toBe('number');

  // Exact resume: seed place/cash/health/night offset, restart, and
  // read them back through HUD + inspect diagnostics (no waiting for
  // the day cycle, no production writes beyond the seeded checkpoint).
  await page.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('openvice-cities');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(['progress'], 'readwrite');
      const store = tx.objectStore('progress');
      const get = store.getAll();
      get.onsuccess = () => {
        const row = get.result[0];
        const seeded = { ...row.checkpoint,
          place: { x: 20, z: 20, y: .25 }, balance: 1234, health: 73,
          dayOffset: 420 }; // night phase of the 480 s cycle
        store.put({ ...row, generation: row.generation + 1, checkpoint: seeded });
      };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => reject(tx.error);
    };
  }));
  await B(page, 'Play').click();
  await page.getByRole('button', { name: /Menu Bay/ }).click();
  await expect(page.getByRole('region', { name: 'Custom map play' })).toBeVisible({ timeout: 60000 });
  await expect(page.locator('.game-health__number')).toHaveText('73', { timeout: 30000 });
  await expect(page.locator('.game-wallet')).toContainText('1,234');
  await page.waitForTimeout(1500);
  // Night offset resumed: minimap phase label flips to Night.
  await expect(page.getByRole('img', { name: /minimap/ })).toHaveAttribute('aria-label', /Night/);
  if (process.env.F147_SHOTS) await page.screenshot({ path: process.env.F147_SHOTS + '/custom-night.png' });
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Paused' }).getByRole('button', { name: 'Exit to title', exact: true }).click();
  await expect(B(page, 'Play')).toBeVisible({ timeout: 60000 });
  const resumed = await cityProgress(page);
  expect(resumed.balance).toBe(1234);
  expect(resumed.health).toBe(73);
  expect(Math.hypot(resumed.place.x - 20, resumed.place.z - 20)).toBeLessThan(1.5);
  expect(errors).toEqual([]);
});
