import { test, expect } from '@playwright/test';
import { createCity, cityJSON, cityTilesPerSide, createCityHistory } from '../../src/editor/city.ts';
import { planRoads } from '../../src/editor/city-road-network.ts';

const B = (page, name) => page.getByRole('button', { name, exact: true });
const P = (x, z) => ({ x, z });
function fixture() {
  const doc = createCity(512, 'Play Bay', 139, 'city-play-browser');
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
  const history = createCityHistory();
  for (const [points, profile] of [
    [[P(-110, 0), P(110, 0)], 'local'],
    [[P(0, -90), P(0, 90)], 'avenue'],
    [[P(-110, 48), P(110, 48)], 'one-way'],
    [[P(-110, -48), P(110, -48)], 'local'],
  ]) {
    const plan = planRoads(doc, [points], profile);
    if (plan.error) throw Error(plan.error);
    doc.nextId = Math.max(doc.nextId, plan.nextId);
    history.commit(doc, plan.ops);
  }
  doc.spawn = P(0, 9);
  doc.placements.push(
    { id: 'parked-1', assetId: 'legacy:minivan', point: P(2.4, 9), yaw: Math.PI / 2, scale: 1, origin: 'manual', parcelId: null, role: 'vehicle-spawn' },
    { id: 'house-1', assetId: 'legacy:house', point: P(-24, 22), yaw: Math.PI, scale: 1, origin: 'manual', parcelId: null, role: 'static' },
    { id: 'house-2', assetId: 'legacy:house', point: P(28, -22), yaw: 0, scale: 1, origin: 'manual', parcelId: null, role: 'static' },
    { id: 'palm-1', assetId: 'palm-tree-a307da', point: P(-12, 14), yaw: 0, scale: 1, origin: 'manual', parcelId: null, role: 'static' },
    { id: 'palm-2', assetId: 'palm-tree-a307da', point: P(16, 16), yaw: 1, scale: 1, origin: 'manual', parcelId: null, role: 'static' },
  );
  return doc;
}
async function diagnostics(page) {
  const text = await page.locator('#city-play-diagnostics').textContent();
  return JSON.parse(text || '{}');
}

test('F139 editor traffic toggle and integrated play round trip keeps history', async ({ page }) => {
  test.setTimeout(420000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('openvice.progress', 'sentinel'));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?inspect=1&quality=balanced&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running', { timeout: 60000 });
  await page.keyboard.press('Escape');
  await B(page, 'Exit').click();
  await B(page, 'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({
    name: 'play.city.json', mimeType: 'application/json',
    buffer: Buffer.from(cityJSON(fixture())),
  });
  const c = page.getByLabel('City 3D viewport');
  const root = page.getByRole('region', { name: 'OpenVice 3D city editor' });
  await expect(c).toHaveAttribute('data-terrain-ready', 'true', { timeout: 30000 });
  // Default from the saved setting: traffic on, bounded cars on legal lanes.
  await expect(B(page, 'Traffic: on')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => Number(await c.getAttribute('data-traffic-cars')),
    { timeout: 30000 }).toBeGreaterThan(0);
  const carsOn = Number(await c.getAttribute('data-traffic-cars'));
  expect(carsOn).toBeLessThanOrEqual(8);
  await page.waitForTimeout(2500);
  if (process.env.F139_SHOTS) {
    await page.screenshot({ path: process.env.F139_SHOTS + '/traffic.png' });
    await page.screenshot({ path: process.env.F139_SHOTS + '/vergleich-nachher.png' });
  }
  // Toggle off: preview traffic disposed immediately, setting persisted.
  await B(page, 'Traffic: on').click();
  await expect(c).toHaveAttribute('data-traffic', 'off');
  await expect(c).toHaveAttribute('data-traffic-cars', '0');
  await expect(root).toHaveAttribute('data-traffic', 'false');
  if (process.env.F139_SHOTS) {
    await page.waitForTimeout(600);
    await page.screenshot({ path: process.env.F139_SHOTS + '/vergleich-vorher.png' });
  }
  await B(page, 'Traffic: off').click();
  await expect.poll(async () => Number(await c.getAttribute('data-traffic-cars')),
    { timeout: 30000 }).toBeGreaterThan(0);
  const revisionBeforePlay = await root.getAttribute('data-revision');
  const placementsBeforePlay = await root.getAttribute('data-placements');

  // Play the same city: walk, enter the parked car, drive, exit.
  await expect(B(page, 'Play')).toBeEnabled();
  await B(page, 'Play').click();
  await expect(page.getByRole('region', { name: 'Custom map play' })).toBeVisible({ timeout: 60000 });
  await expect.poll(async () => (await diagnostics(page)).traffic?.length ?? 0,
    { timeout: 30000 }).toBeGreaterThan(0);
  let state = await diagnostics(page);
  expect(state.revision).toBe(Number(revisionBeforePlay));
  expect(state.tiles).toBeGreaterThan(0);
  expect(state.drivable).toBeGreaterThan(0);
  const spawnPos = state.position;
  await page.keyboard.down('w');
  await page.waitForTimeout(1200);
  await page.keyboard.up('w');
  state = await diagnostics(page);
  expect(Math.hypot(state.position.x - spawnPos.x, state.position.z - spawnPos.z)).toBeGreaterThan(.5);
  if (process.env.F139_SHOTS) {
    await page.waitForTimeout(800);
    await page.screenshot({ path: process.env.F139_SHOTS + '/play.png' });
  }
  // Traffic toggle inside play disposes and recreates the bounded fleet.
  await page.getByRole('region', { name: 'Custom map play' }).getByRole('button', { name: 'Traffic: on', exact: true }).click();
  await expect.poll(async () => (await diagnostics(page)).traffic?.length ?? -1,
    { timeout: 30000 }).toBe(0);
  await page.getByRole('region', { name: 'Custom map play' }).getByRole('button', { name: 'Traffic: off', exact: true }).click();
  await expect.poll(async () => (await diagnostics(page)).traffic?.length ?? 0,
    { timeout: 30000 }).toBeGreaterThan(0);

  // Return: exact document and undo history (traffic toggle undoable).
  await B(page, 'Back to editor').click();
  await expect(c).toBeVisible({ timeout: 60000 });
  await expect(c).toHaveAttribute('data-terrain-ready', 'true', { timeout: 30000 });
  await expect(root).toHaveAttribute('data-revision', revisionBeforePlay);
  await expect(root).toHaveAttribute('data-placements', placementsBeforePlay);
  await expect(B(page, 'Undo')).toBeEnabled();
  await B(page, 'Undo').click();
  await expect(root).toHaveAttribute('data-traffic', 'false');
  await expect(c).toHaveAttribute('data-traffic-cars', '0');
  await B(page, 'Redo').click();
  await expect(root).toHaveAttribute('data-traffic', 'true');
  await expect.poll(async () => Number(await c.getAttribute('data-traffic-cars')),
    { timeout: 30000 }).toBeGreaterThan(0);

  // Repeated transition without leaks or state drift; drive this time.
  await B(page, 'Play').click();
  await expect(page.getByRole('region', { name: 'Custom map play' })).toBeVisible({ timeout: 60000 });
  await expect.poll(async () => (await diagnostics(page)).drivable ?? 0,
    { timeout: 30000 }).toBeGreaterThan(0);
  await page.keyboard.press('e');
  await expect.poll(async () => (await diagnostics(page)).driving,
    { timeout: 15000 }).toBe('parked-1');
  await expect.poll(async()=>(await diagnostics(page)).drivingArt,{timeout:60000}).not.toBeNull();
  const driveStart = (await diagnostics(page)).position, driveArtStart=(await diagnostics(page)).drivingArt;
  await page.keyboard.down('w');
  await page.waitForTimeout(2500);
  await page.keyboard.up('w');
  state = await diagnostics(page);
  expect(Math.hypot(state.position.x - driveStart.x, state.position.z - driveStart.z)).toBeGreaterThan(2);
  expect(Math.hypot(state.drivingArt.x-driveArtStart.x,state.drivingArt.z-driveArtStart.z)).toBeGreaterThan(2);
  expect(Math.hypot(state.position.x-state.drivingArt.x,state.position.z-state.drivingArt.z)).toBeLessThan(1);
  // S becomes reverse when held after braking; avoid a wall-clock
  // assumption on slow software renderers. Brake against measured motion.
  await page.getByRole('region',{name:'Custom map play'}).getByRole('button',{name:'Traffic: on',exact:true}).click();
  await expect.poll(async()=>(await diagnostics(page)).traffic?.length??-1,{timeout:30000}).toBe(0);
  for(let i=0;i<60;i++){
    const m=(await diagnostics(page)).drivingMotion;
    if(m.speed<.65)break;
    const key=m.forward>=0?'s':'w';
    await page.keyboard.down(key);await page.waitForTimeout(Math.min(140,Math.max(35,Math.abs(m.forward)*70)));await page.keyboard.up(key);
    await page.waitForTimeout(100);
  }
  expect((await diagnostics(page)).drivingMotion.speed).toBeLessThan(.85);
  await page.keyboard.press('e');await expect.poll(async()=>(await diagnostics(page)).driving,{timeout:15000}).toBeNull();
  await page.keyboard.press('Escape');
  await expect(c).toBeVisible({ timeout: 60000 });
  await expect(root).toHaveAttribute('data-placements', placementsBeforePlay);
  await B(page, 'Save').click();
  await expect(page.locator('.city-editor__status')).toContainText('City saved');
  await B(page, 'Main menu').click();
  await expect(c).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('openvice.progress'))).toBe('sentinel');
  expect(errors).toEqual([]);
});
