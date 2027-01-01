import { test, expect } from '@playwright/test';
import { createCity, cityJSON, cityTilesPerSide } from '../../src/editor/city.ts';

// F147 save safety across tabs (review points 2/3): two pages in ONE
// browser context share IndexedDB, like two real tabs. The losing
// session must see a persistent banner and never overwrite/resurrect.
const B = (page, name) => page.getByRole('button', { name, exact: true });

function fixture() {
  const doc = createCity(512, 'Tab Bay', 147, 'f147-tab-bay');
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tx++) {
      const surfaces = [];
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        const wx = (tx * 16 + x + .5) * 4 - 256, wz = (tz * 16 + z + .5) * 4 - 256;
        const v = Math.abs(wx) < 150 && Math.abs(wz) < 130 ? 2 : 0;
        if (surfaces.at(-2) === v) surfaces[surfaces.length - 1]++;
        else surfaces.push(v, 1);
      }
      if (surfaces.some((n, i) => i % 2 === 0 && n !== 0))
        doc.tiles.push({ tx, tz, surfaces, heights: Array(289).fill(.25) });
    }
  doc.spawn = { x: 0, z: 9 };
  return doc;
}

async function readStore(page, store) {
  return page.evaluate(name => new Promise((resolve, reject) => {
    const req = indexedDB.open('openvice-cities');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const get = db.transaction([name], 'readonly').objectStore(name).getAll();
      get.onerror = () => reject(get.error);
      get.onsuccess = () => { db.close(); resolve(get.result); };
    };
  }), store);
}
const progressRow = async page => (await readStore(page, 'progress'))[0] ?? null;

/** Import + save the fixture in the editor, return to the title. */
async function seedMap(page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?backend=webgl2&quality=low');
  await expect(B(page, 'Play')).toBeVisible({ timeout: 60000 });
  await B(page, 'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({
    name: 'tab-bay.city.json', mimeType: 'application/json',
    buffer: Buffer.from(cityJSON(fixture())),
  });
  await expect(page.getByLabel('City 3D viewport'))
    .toHaveAttribute('data-terrain-ready', 'true', { timeout: 60000 });
  await B(page, 'Save').click();
  await expect(page.locator('.city-editor__status')).toContainText('City saved');
  await B(page, 'Main menu').click();
  await expect(B(page, 'Play')).toBeVisible({ timeout: 60000 });
}

/** Fresh editor shows the library; after opening a city it is hidden. */
async function showLibrary(page, target) {
  // Fresh editor renders rows asynchronously with the library open;
  // only toggle when the target does not appear on its own.
  const appeared = await target.waitFor({ state: 'visible', timeout: 15000 })
    .then(() => true).catch(() => false);
  if (!appeared) await B(page, 'Cities').click();
  await expect(target).toBeVisible({ timeout: 60000 });
}

async function startPlay(page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  if (!page.url().includes('backend=')) await page.goto('/?backend=webgl2&quality=low');
  await expect(B(page, 'Play')).toBeVisible({ timeout: 60000 });
  await B(page, 'Play').click();
  await page.getByRole('button', { name: /Tab Bay/ }).click();
  await expect(page.getByRole('region', { name: 'Custom map play' }))
    .toBeVisible({ timeout: 60000 });
  await expect(page.locator('.game-health__number')).toHaveText('100', { timeout: 30000 });
}

async function exitToTitle(page) {
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Paused' })
    .getByRole('button', { name: 'Exit to title', exact: true }).click();
  await expect(B(page, 'Play')).toBeVisible({ timeout: 60000 });
}

/** Pause open+close forces a progress write attempt in this session. */
async function forceSaveAttempt(page) {
  await page.keyboard.press('Escape');
  await expect(B(page, 'Resume')).toBeVisible();
  await B(page, 'Resume').click();
  await expect(B(page, 'Resume')).toBeHidden();
}

test('F147 multitab: second session conflicts, exit overwrites nothing', async ({ browser }) => {
  test.setTimeout(420000);
  const context = await browser.newContext();
  const a = await context.newPage();
  const b = await context.newPage();
  await seedMap(a);
  await startPlay(a);
  await startPlay(b);
  // A moves and exits: its flush wins the generation.
  await a.keyboard.down('w');
  await a.waitForTimeout(2000);
  await a.keyboard.up('w');
  await exitToTitle(a);
  const winner = await progressRow(a);
  expect(winner.checkpoint).toBeTruthy();
  // B's next write attempt conflicts visibly and stays terminal.
  await forceSaveAttempt(b);
  await expect(b.locator('.custom-map-progress-banner'))
    .toContainText('Progress was changed in another tab — this session will not save.');
  await exitToTitle(b);
  expect(await progressRow(a)).toEqual(winner);
  await context.close();
});

test('F147 multitab: editor delete while playing shows deleted, stays deleted', async ({ browser }) => {
  test.setTimeout(420000);
  const context = await browser.newContext();
  const a = await context.newPage();
  const b = await context.newPage();
  a.on('dialog', dialog => void dialog.accept());
  await seedMap(a);
  await startPlay(b);
  await forceSaveAttempt(b);
  expect((await progressRow(b)).checkpoint).toBeTruthy();
  // A deletes the city in the editor while B is playing it.
  await B(a, 'City editor (3D)').click();
  await showLibrary(a, a.getByRole('button', { name: 'Delete Tab Bay' }));
  await a.getByRole('button', { name: 'Delete Tab Bay' }).click();
  await expect(a.locator('.city-editor__status')).toContainText('City deleted');
  await forceSaveAttempt(b);
  await expect(b.locator('.custom-map-progress-banner'))
    .toContainText('This map was deleted in another tab — this session will not save.');
  await exitToTitle(b);
  expect(await readStore(a, 'cities')).toEqual([]);
  expect(await readStore(a, 'summaries')).toEqual([]);
  const tombstone = await progressRow(a);
  expect(tombstone.deleted).toBe(true);
  expect(tombstone.checkpoint).toBeNull();
  await context.close();
});

test('F147 multitab: reset in one tab makes the other stale', async ({ browser }) => {
  test.setTimeout(420000);
  const context = await browser.newContext();
  const a = await context.newPage();
  const b = await context.newPage();
  await seedMap(a);
  await startPlay(a);
  await startPlay(b);
  await forceSaveAttempt(a);
  // A resets progress (fresh checkpoint at the next generation).
  await a.keyboard.press('Escape');
  await expect(B(a, 'Resume')).toBeVisible({ timeout: 30000 });
  await B(a, 'Settings').click();
  await expect(B(a, 'Reset progress')).toBeEnabled({ timeout: 30000 });
  await B(a, 'Reset progress').click();
  await B(a, 'Really reset progress?').click();
  await expect(a.locator('.custom-map-notice'))
    .toContainText('Progress reset', { timeout: 30000 });
  const afterReset = await progressRow(a);
  expect(afterReset.checkpoint.balance).toBe(0);
  await B(a, 'Resume').click();
  await exitToTitle(a);
  const winner = await progressRow(a);
  await forceSaveAttempt(b);
  await expect(b.locator('.custom-map-progress-banner'))
    .toContainText('Progress was changed in another tab — this session will not save.',
      { timeout: 30000 });
  await exitToTitle(b);
  expect(await progressRow(a)).toEqual(winner);
  await context.close();
});

test('F147 multitab: corrupt primary repairs in editor, backup byte-identical', async ({ browser }) => {
  test.setTimeout(420000);
  const context = await browser.newContext();
  const page = await context.newPage();
  await seedMap(page);
  // Second save creates backup rev1 / primary rev2 via rename in editor.
  await B(page, 'City editor (3D)').click();
  await showLibrary(page, page.getByRole('button', { name: /Tab Bay/ }).first());
  await page.getByRole('button', { name: /Tab Bay/ }).first().click();
  await expect(page.getByLabel('City 3D viewport'))
    .toHaveAttribute('data-terrain-ready', 'true', { timeout: 60000 });
  await B(page, 'Cities').click();
  page.once('dialog', dialog => void dialog.accept('Tab Bay Prime'));
  await page.getByRole('button', { name: 'Rename Tab Bay' }).click();
  await expect(page.locator('.city-editor__status')).toContainText('City renamed');
  const before = (await readStore(page, 'cities'))[0];
  expect(JSON.parse(before.json).revision).toBe(2);
  expect(JSON.parse(before.backup).revision).toBe(1);
  // Corrupt the primary in place; summary keeps primary revision 2.
  await page.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('openvice-cities');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(['cities'], 'readwrite');
      const store = tx.objectStore('cities');
      const get = store.getAll();
      get.onsuccess = () => store.put({ ...get.result[0], json: '{"version":2,"broken":true}' });
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => reject(tx.error);
    };
  }));
  await page.reload();
  await expect(B(page, 'Play')).toBeVisible({ timeout: 60000 });
  await B(page, 'City editor (3D)').click();
  // Summary alone cannot know the primary corrupted after its save;
  // opening recovers from backup and shows the repair state.
  await showLibrary(page, page.getByRole('button', { name: /Tab Bay/ }).first());
  await page.getByRole('button', { name: /Tab Bay/ }).first().click();
  await expect(page.getByLabel('City 3D viewport'))
    .toHaveAttribute('data-terrain-ready', 'true', { timeout: 60000 });
  await expect(page.locator('.city-editor__save-label'))
    .toContainText('Recovered from backup — Save to repair');
  // First Save without any edit repairs (no no-op).
  await B(page, 'Save').click();
  await expect(page.locator('.city-editor__status'))
    .toContainText('Recovered city repaired and saved');
  const after = (await readStore(page, 'cities'))[0];
  expect(JSON.parse(after.json).revision).toBe(3);
  expect(after.backup).toBe(before.backup);
  expect(after.summary.revision).toBe(3);
  expect(after.summary.recovered).toBeUndefined();
  // Reload: primary is valid now, no recovered state.
  await page.reload();
  await expect(B(page, 'Play')).toBeVisible({ timeout: 60000 });
  await B(page, 'City editor (3D)').click();
  await showLibrary(page, page.getByRole('button', { name: /Tab Bay/ }).first());
  await expect(page.getByRole('button', { name: /recovered/ })).toHaveCount(0);
  await context.close();
});
