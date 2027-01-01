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
  expect(carsOn).toBeLessThanOrEqual(10);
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
  // The parked car overlaps the authored spawn (0,9): the start stand
  // shifts beside it within the search rings instead of inside it.
  expect(Math.hypot(spawnPos.x - 0, spawnPos.z - 9)).toBeLessThanOrEqual(3.3);
  // Minivan footprint x 0.3..4.5, z 7.99..10.01 plus capsule radius.
  expect(spawnPos.x < -0.05 || spawnPos.x > 4.85
    || spawnPos.z < 7.64 || spawnPos.z > 10.37).toBe(true);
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
  // Wait for actual simulated movement rather than assuming an arbitrary
  // wall-clock interval yields enough fixed steps under software rendering.
  await expect.poll(async()=>{const p=(await diagnostics(page)).position;return p?Math.hypot(p.x-driveStart.x,p.z-driveStart.z):0;},{timeout:60000}).toBeGreaterThan(2.2);
  await page.keyboard.up('w');
  state = await diagnostics(page);
  expect(Math.hypot(state.position.x - driveStart.x, state.position.z - driveStart.z)).toBeGreaterThan(2);
  expect(Math.hypot(state.drivingArt.x-driveArtStart.x,state.drivingArt.z-driveArtStart.z)).toBeGreaterThan(2);
  expect(Math.hypot(state.position.x-state.drivingArt.x,state.position.z-state.drivingArt.z)).toBeLessThan(1);
  // F147 car teleport: map click moves the occupied chassis to a far
  // validated landing, stationary, and the art follows the body.
  const preTeleport = (await diagnostics(page)).position;
  await page.keyboard.press('m');
  await expect(page.locator('#island-map')).toBeVisible();
  const mapBox = await page.locator('.game-map-dialog__image').boundingBox();
  await page.mouse.click(mapBox.x + mapBox.width * (326 / 512),
    mapBox.y + mapBox.height * (304 / 512));
  await expect(page.locator('#island-map')).toBeHidden();
  await expect.poll(async () => {
    const p = (await diagnostics(page)).position;
    return p ? Math.hypot(p.x - preTeleport.x, p.z - preTeleport.z) : 0;
  }, { timeout: 30000 }).toBeGreaterThan(40);
  state = await diagnostics(page);
  expect(state.driving).toBe('parked-1');
  expect(Math.hypot(state.position.x - 70, state.position.z - 48)).toBeLessThan(40);
  expect(Math.hypot(state.position.x - state.drivingArt.x,
    state.position.z - state.drivingArt.z)).toBeLessThan(1.5);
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
  // F147: editor Play runs the full basis (day/night, health, wallet,
  // minimap) but Esc opens the pause dialog instead of exiting.
  state = await diagnostics(page);
  expect(state.mode).toBe('editor');
  expect(state.health).toBe(100);
  expect(state.balance).toBe(0);
  expect(state.phase).not.toBeNull();
  await expect(page.locator('.game-minimap')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  // Shared settings panel (D-203): same labels/scale as the original shell.
  const paused = page.getByRole('dialog', { name: 'Paused' });
  await paused.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(paused.getByRole('combobox', { name: 'Graphics quality', exact: true })).toBeVisible();
  await expect(paused.getByRole('checkbox', { name: 'Wireframe view (V)', exact: true })).toBeVisible();
  await expect(paused.getByRole('slider', { name: 'Volume', exact: true })).toHaveAttribute('max', '1');
  await expect(paused.getByRole('button', { name: 'Mute', exact: true }))
    .toHaveAttribute('aria-pressed', 'false');
  await paused.getByRole('button', { name: 'Back to editor', exact: true }).click();
  await expect(c).toBeVisible({ timeout: 60000 });
  await expect(root).toHaveAttribute('data-placements', placementsBeforePlay);
  await B(page, 'Save').click();
  await expect(page.locator('.city-editor__status')).toContainText('City saved');
  await B(page, 'Main menu').click();
  await expect(c).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('openvice.progress'))).toBe('sentinel');
  expect(errors).toEqual([]);
});

test('City Play starts a fresh 60Hz clock and faces collision-resolved walking direction', async ({ page }) => {
  test.setTimeout(180000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // Leave the title and editor on normal RAF, but control the integrated Play
  // scene's frames. A two-minute document age reproduces a long editing session
  // instantly without weakening the assertion for slow software renderers.
  await page.addInitScript(() => {
    const nativeRequest = window.requestAnimationFrame.bind(window);
    const nativeCancel = window.cancelAnimationFrame.bind(window);
    const queued = new Map();
    let id = 0, time = 120000;
    window.requestAnimationFrame = callback => {
      if (!document.querySelector('#city-play-diagnostics')) return nativeRequest(callback);
      queued.set(--id, callback);
      return id;
    };
    window.cancelAnimationFrame = key => key < 0 ? queued.delete(key) : nativeCancel(key);
    window.stepCityPlay = (count, codes = []) => {
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let frame = 0; frame < count; frame++) {
        time += 100;
        const batch = [...queued.values()];
        queued.clear();
        for (const callback of batch) callback(time);
      }
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
      return JSON.parse(document.querySelector('#city-play-diagnostics').textContent);
    };
  });
  await page.setViewportSize({ width: 900, height: 600 });
  await page.goto('/?inspect=1&quality=balanced&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running', { timeout: 60000 });
  await page.keyboard.press('Escape');
  await B(page, 'Exit').click();
  await B(page, 'City editor (3D)').click();
  const doc = createCity(512, 'Walking clock', 139, 'city-play-clock-browser');
  for (const tx of [3, 4]) for (const tz of [3, 4])
    doc.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(.25) });
  doc.spawn = P(0, 0);
  doc.settings.traffic = false;
  await page.getByLabel('City JSON file').setInputFiles({
    name: 'walking.city.json', mimeType: 'application/json', buffer: Buffer.from(cityJSON(doc)),
  });
  const canvas = page.getByLabel('City 3D viewport');
  await expect(canvas).toHaveAttribute('data-terrain-ready', 'true', { timeout: 30000 });
  const root = page.getByRole('region', { name: 'OpenVice 3D city editor' });
  const revision = await root.getAttribute('data-revision');
  await B(page, 'Play').click();
  await expect(page.getByRole('region', { name: 'Custom map play' })).toBeVisible({ timeout: 60000 });
  const advance = (n, codes = []) => page.evaluate(([count, keys]) => window.stepCityPlay(count, keys), [n, codes]);
  const first = await advance(1);
  // A synchronous still image and the first actual RAF do not simulate the
  // past 120 seconds. Subsequent 100ms ticks advance exactly six steps.
  expect(first.physics.steps).toBe(0);
  expect(first.physics.backlogSeconds).toBe(0);
  const oneTick = await advance(1);
  expect(oneTick.physics.steps).toBe(6);
  expect(oneTick.physics.frameSteps).toBe(6);
  expect(oneTick.physics.backlogSeconds).toBeLessThan(1e-8);
  await expect.poll(async () => (await advance(1)).playerArt.state, { timeout: 30000 }).toBe('ready');

  function headingError(a, b) { return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); }
  async function walk(codes, expectedYaw, expectedSpeed, motion) {
    const before = await diagnostics(page);
    const after = await advance(10, codes);
    const dx = after.position.x - before.position.x, dz = after.position.z - before.position.z;
    expect(after.physics.steps - before.physics.steps).toBe(60);
    expect(after.physics.seconds - before.physics.seconds).toBeCloseTo(1, 8);
    expect(after.physics.backlogSeconds).toBeLessThan(1e-8);
    expect(Math.hypot(dx, dz)).toBeGreaterThan(expectedSpeed - .2);
    expect(Math.hypot(dx, dz)).toBeLessThan(expectedSpeed + .2);
    expect(headingError(after.playerArt.yaw, Math.atan2(dx, dz))).toBeLessThan(.02);
    expect(headingError(after.playerArt.yaw, expectedYaw)).toBeLessThan(.02);
    expect(after.playerArt.motion).toBe(motion);
    expect(after.playerArt.visible).toBe(true);
    const idle = await advance(1);
    expect(idle.playerArt.motion).toBe('idle');
    expect(headingError(idle.playerArt.yaw, after.playerArt.yaw)).toBeLessThan(.02);
    return after;
  }
  await walk(['KeyW'], Math.PI, 4, 'walk');
  await walk(['KeyA'], -Math.PI / 2, 4, 'walk');
  await walk(['KeyD', 'KeyS'], Math.PI / 4, 4, 'walk');
  await walk(['KeyD', 'ShiftLeft'], Math.PI / 2, 6.5, 'run');
  await B(page, 'Back to editor').click();
  await expect(canvas).toHaveAttribute('data-terrain-ready', 'true', { timeout: 30000 });
  await expect(root).toHaveAttribute('data-revision', revision);
  // Re-enter after further editor time; the new clock must also start fresh.
  await B(page, 'Play').click();
  await expect(page.getByRole('region', { name: 'Custom map play' })).toBeVisible({ timeout: 60000 });
  const fresh = await advance(1);
  expect(fresh.physics.steps).toBe(0);
  expect(fresh.physics.backlogSeconds).toBe(0);
  await B(page, 'Back to editor').click();
  await expect(canvas).toBeVisible({ timeout: 60000 });
  expect(errors).toEqual([]);
});
