import { test, expect } from '@playwright/test';
import { createCity, cityJSON, cityTilesPerSide, createCityHistory } from '../../src/editor/city.ts';
import { planRoads } from '../../src/editor/city-road-network.ts';

const B = (page, name) => page.getByRole('button', { name, exact: true });
const P = (x, z) => ({ x, z });

function fixture() {
  const doc = createCity(512, 'Life Bay', 148, 'f148-life-bay');
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tx++) {
      const surfaces = [];
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        const wx = (tx * 16 + x + .5) * 4 - 256;
        const wz = (tz * 16 + z + .5) * 4 - 256;
        const v = Math.abs(wx) < 150 && Math.abs(wz) < 130 ? 2 : 0;
        if (surfaces.at(-2) === v) surfaces[surfaces.length - 1]++;
        else surfaces.push(v, 1);
      }
      if (surfaces.some((n, i) => i % 2 === 0 && n !== 0))
        doc.tiles.push({ tx, tz, surfaces, heights: Array(289).fill(.25) });
    }
  const history = createCityHistory();
  for (const [points, profile] of [
    [[P(-110, 0), P(110, 0)], 'avenue'],
    [[P(0, -90), P(0, 90)], 'avenue'],
    [[P(-110, 48), P(110, 48)], 'local'],
    [[P(-110, -48), P(110, -48)], 'local'],
  ]) {
    const plan = planRoads(doc, [points], profile);
    if (plan.error) throw Error(plan.error);
    doc.nextId = Math.max(doc.nextId, plan.nextId);
    history.commit(doc, plan.ops);
  }
  doc.zones.push({ id: 'zone-life', kind: 'commercial', density: 3,
    points: [P(-80, -70), P(80, -70), P(80, 70), P(-80, 70)] });
  doc.spawn = P(6, 12);
  doc.placements.push(
    { id: 'parked-1', assetId: 'legacy:minivan', point: P(8.4, 12), yaw: Math.PI / 2,
      scale: 1, origin: 'manual', parcelId: null, role: 'static' },
    { id: 'house-1', assetId: 'legacy:house', point: P(-24, 22), yaw: Math.PI,
      scale: 1, origin: 'manual', parcelId: null, role: 'static' },
    { id: 'house-2', assetId: 'legacy:house', point: P(28, -22), yaw: 0,
      scale: 1, origin: 'manual', parcelId: null, role: 'static' },
    { id: 'cat-1', assetId: 'arched-black-cat-407cf6', point: P(-8, 14), yaw: 0,
      scale: 1, origin: 'manual', parcelId: null, role: 'actor-marker' },
    { id: 'resident-1', assetId: 'suburban-resident-a9db9c', point: P(14, -12), yaw: 0,
      scale: 1, origin: 'manual', parcelId: null, role: 'actor-marker' },
  );
  return doc;
}

async function diagnostics(page) {
  const text = await page.locator('#city-play-diagnostics').textContent();
  return JSON.parse(text || '{}');
}

test('F148 custom map life: pedestrians, markers, traffic, weapons, police', async ({ page }) => {
  test.setTimeout(1500000); // software rendering runs game time below real time
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() =>
    localStorage.setItem('openvice.progress', 'sentinel-original'));
  await page.setViewportSize({ width: 960, height: 600 });
  await page.goto('/?inspect=1&quality=low&backend=webgl2');
  await expect(page.locator('#scene-status'))
    .toHaveAttribute('data-state', 'running', { timeout: 60000 });
  await page.keyboard.press('Escape');
  await B(page, 'Exit').click();
  await B(page, 'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({
    name: 'life-bay.city.json', mimeType: 'application/json',
    buffer: Buffer.from(cityJSON(fixture())),
  });
  const canvas = page.getByLabel('City 3D viewport');
  const root = page.getByRole('region', { name: 'OpenVice 3D city editor' });
  await expect(canvas).toHaveAttribute('data-terrain-ready', 'true', { timeout: 60000 });
  // Create one undoable editor edit so Play return can prove the
  // exact history survives (imported documents start with none).
  await B(page, 'Traffic: on').click();
  await expect(root).toHaveAttribute('data-traffic', 'false');
  await B(page, 'Traffic: off').click();
  await expect(root).toHaveAttribute('data-traffic', 'true');
  const revisionBeforePlay = await root.getAttribute('data-revision');
  const placementsBeforePlay = await root.getAttribute('data-placements');

  await B(page, 'Play').click();
  await expect(page.getByRole('region', { name: 'Custom map play' }))
    .toBeVisible({ timeout: 60000 });

  // Pedestrians spawn on foot lanes near the player and move; actor
  // markers patrol; traffic runs the shared fleet with signal heads.
  await expect.poll(async () =>
    (await diagnostics(page)).life?.pedestrians?.live?.length ?? 0,
    { timeout: 90000 }).toBeGreaterThan(0);
  await expect.poll(async () =>
    (await diagnostics(page)).life?.markers?.live?.length ?? 0,
    { timeout: 90000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await diagnostics(page)).traffic?.length ?? 0,
    { timeout: 90000 }).toBeGreaterThan(0);
  let state = await diagnostics(page);
  expect(state.life.markerSites).toBe(2);
  expect(state.life.context.zoneKind).toBe('commercial');
  expect(state.life.context.dense).toBe(true);
  expect(state.traffic.length).toBeLessThanOrEqual(10);
  expect(state.traffic.every(car => car.variant >= 0 && car.variant <= 6)).toBe(true);
  expect(state.life.signals).toBeGreaterThan(0);
  expect(state.trafficDrivers).toBe(state.traffic.length);
  // Living human marker runs in the shared resident core (authored,
  // solid body), the cat stays decorative wildlife.
  expect(state.life.markers.live.some(actor => actor.living)).toBe(true);
  expect(state.life.pedestrians.live.some(actor =>
    actor.authored && actor.solid)).toBe(true);
  const pedestrianStart = state.life.pedestrians.live[0];
  const markerStart = state.life.markers.live[0];
  await expect.poll(async () => {
    const live = (await diagnostics(page)).life?.pedestrians?.live ?? [];
    const actor = live.find(candidate => candidate.id === pedestrianStart.id);
    return actor ? Math.hypot(actor.x - pedestrianStart.x, actor.z - pedestrianStart.z) : 0;
  }, { timeout: 240000 }).toBeGreaterThan(.5);
  await expect.poll(async () => {
    const live = (await diagnostics(page)).life?.markers?.live ?? [];
    const actor = live.find(candidate => candidate.id === markerStart.id);
    return actor ? Math.hypot(actor.x - markerStart.x, actor.z - markerStart.z) : 0;
  }, { timeout: 240000 }).toBeGreaterThan(.3);
  if (process.env.F148_SHOTS) {
    // Evidence shot only once life is actually in frame near the player.
    await expect.poll(async () => {
      const current = await diagnostics(page);
      const at = current.position;
      const nearPedestrian = (current.life?.pedestrians?.live ?? [])
        .some(actor => Math.hypot(actor.x - at.x, actor.z - at.z) < 18);
      const nearTraffic = (current.traffic ?? [])
        .some(actor => Math.hypot(actor.x - at.x, actor.z - at.z) < 17);
      return nearPedestrian && nearTraffic;
    }, { timeout: 120000 }).toBe(true);
    await page.screenshot({ path: process.env.F148_SHOTS + '/life-street.png' });
  }

  // Weapon wheel: hold Q, choose the pistol, fire. Ten shots inside
  // ten seconds report gunfire (1 star) without needing an NPC hit.
  await page.keyboard.down('q');
  await expect(page.getByRole('dialog', { name: 'Weapon wheel' })).toBeVisible();
  await page.getByRole('button', { name: 'Pistol' }).click();
  await page.keyboard.up('q');
  await expect.poll(async () => (await diagnostics(page)).life?.combat?.slot,
    { timeout: 30000 }).toBe('pistol');
  const box = await page.locator('canvas').first().boundingBox();
  // Software rendering stretches simulation time, so clicks inside
  // the pistol cooldown drop: keep firing until ten shots launched.
  for (let shot = 0; shot < 80; shot++) {
    if (((await diagnostics(page)).life?.combat?.launches ?? 0) >= 10) break;
    await page.mouse.click(box.x + box.width * .72, box.y + box.height * .42);
    await page.waitForTimeout(500);
  }
  await expect.poll(async () => (await diagnostics(page)).life?.combat?.launches ?? 0,
    { timeout: 120000 }).toBeGreaterThanOrEqual(10);
  await expect.poll(async () => (await diagnostics(page)).life?.police?.stars ?? 0,
    { timeout: 60000 }).toBeGreaterThanOrEqual(1);
  state = await diagnostics(page);
  expect(state.life.police.reason).toBe('gunfire');
  await expect(page.locator('.game-wanted')).toBeVisible();
  if (process.env.F148_SHOTS)
    await page.screenshot({ path: process.env.F148_SHOTS + '/wanted.png' });

  // Dispatch takes 20 s of simulation; the cruiser then routes in on
  // city lanes. Software rendering stretches wall time, hence polls.
  await expect.poll(async () =>
    (await diagnostics(page)).life?.police?.cruiser !== null,
    { timeout: 360000 }).toBe(true);
  state = await diagnostics(page);
  expect(state.life.police.spawned).toBeGreaterThanOrEqual(1);
  // Cruiser art must follow its physics body into the city, not stay
  // at the off-screen spawn point.
  await expect.poll(async () => {
    const current = await diagnostics(page);
    const cruiser = current.life?.police?.cruiser;
    const art = current.life?.cruiserArt;
    return cruiser && art ? Math.hypot(art.x - cruiser.position.x,
      art.z - cruiser.position.z) : Infinity;
  }, { timeout: 120000 }).toBeLessThan(2);
  if (process.env.F148_SHOTS) {
    // Evidence shot only once the cruiser itself is in frame, not an
    // ambient service vehicle passing by.
    await expect.poll(async () => {
      const current = await diagnostics(page);
      const cruiser = current.life?.police?.cruiser;
      if (!cruiser) return false;
      const dx = cruiser.position.x - current.position.x;
      const dz = cruiser.position.z - current.position.z;
      const clear = (current.traffic ?? []).every(car =>
        Math.hypot(car.x - cruiser.position.x, car.z - cruiser.position.z) > 7);
      return Math.abs(dx) < 15 && dz > -11 && dz < 11 && clear;
    }, { timeout: 300000 }).toBe(true);
    await page.screenshot({ path: process.env.F148_SHOTS + '/police.png' });
  }

  // Arrest journey on ordinary .25 m city terrain: the officer must
  // disembark, walk to the standing player, hold, and settle
  // (zero-balance fine capped, +2 game hours, no heal, wanted
  // cleared, respawn at the validated spawn).
  const beforeArrest = await diagnostics(page);
  expect(beforeArrest.balance).toBe(0);
  await expect.poll(async () =>
    (await diagnostics(page)).life?.police?.officer !== null,
    { timeout: 360000 }).toBe(true);
  // Software rendering runs game time well below real time after
  // the extraction; the arrest itself settles, only slower.
  await expect.poll(async () =>
    (await diagnostics(page)).dayOffset - beforeArrest.dayOffset,
    { timeout: 720000 }).toBeGreaterThan(35);
  state = await diagnostics(page);
  expect(state.balance).toBe(0, 'fine capped at zero balance');
  expect(state.health).toBe(beforeArrest.health, 'arrest does not heal');
  expect(state.dayOffset - beforeArrest.dayOffset).toBeGreaterThan(35);
  expect(Math.hypot(state.position.x - 6, state.position.z - 12))
    .toBeLessThan(4, 'respawn at validated spawn');
  expect(state.life.police.stars).toBe(0);
  await expect.poll(async () =>
    (await diagnostics(page)).life?.police?.cruiser ?? null,
    { timeout: 60000 }).toBeNull();


  // Vehicle interaction after arrest: enter the parked car, drive it
  // (art follows physics), exit again.
  await page.keyboard.press('e');
  await expect.poll(async () => (await diagnostics(page)).driving,
    { timeout: 30000 }).toBe('parked-1');
  const driveStart = (await diagnostics(page)).position;
  await page.keyboard.down('w');
  await expect.poll(async () => {
    const current = await diagnostics(page);
    return Math.hypot(current.position.x - driveStart.x,
      current.position.z - driveStart.z);
  }, { timeout: 90000 }).toBeGreaterThan(3);
  await page.keyboard.up('w');
  state = await diagnostics(page);
  expect(state.drivingArt).not.toBeNull();
  expect(Math.hypot(state.position.x - state.drivingArt.x,
    state.position.z - state.drivingArt.z)).toBeLessThan(1.5);
  for (let i = 0; i < 60; i++) {
    const motion = (await diagnostics(page)).drivingMotion;
    if (!motion || motion.speed < .65) break;
    const key = motion.forward >= 0 ? 's' : 'w';
    await page.keyboard.down(key);
    await page.waitForTimeout(Math.min(140, Math.max(35, Math.abs(motion.forward) * 70)));
    await page.keyboard.up(key);
    await page.waitForTimeout(100);
  }
  await page.keyboard.press('e');
  await expect.poll(async () => (await diagnostics(page)).driving,
    { timeout: 30000 }).toBeNull();

  // Editor Play return: exact document, undo history, original save.
  await B(page, 'Back to editor').click();
  await expect(canvas).toBeVisible({ timeout: 60000 });
  await expect(canvas).toHaveAttribute('data-terrain-ready', 'true', { timeout: 60000 });
  await expect(root).toHaveAttribute('data-revision', revisionBeforePlay);
  await expect(root).toHaveAttribute('data-placements', placementsBeforePlay);
  await expect(B(page, 'Undo')).toBeEnabled();
  await B(page, 'Undo').click();
  await expect(root).toHaveAttribute('data-traffic', 'false');
  await B(page, 'Redo').click();
  await expect(root).toHaveAttribute('data-traffic', 'true');
  expect(await page.evaluate(() =>
    localStorage.getItem('openvice.progress'))).toBe('sentinel-original');
  expect(errors).toEqual([]);
});
