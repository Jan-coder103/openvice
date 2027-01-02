import { test, expect } from '@playwright/test';
import { createCity, cityJSON, cityTilesPerSide } from '../../src/editor/city.ts';

const B = (page, name) => page.getByRole('button', { name, exact: true });
const P = (x, z) => ({ x, z });

// One island: grass plateau, authored water with a real bed around it.
// Every catalog kind sits within walking/swimming reach of the spawn;
// traffic is off so the journey is about the vehicles, not NPCs.
function fixture() {
  const doc = createCity(512, 'Vehicle Bay', 149, 'f149-vehicle-bay');
  doc.settings.traffic = false;
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tx++) {
      const surfaces = [];
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        const wx = (tx * 16 + x + .5) * 4 - 256;
        const wz = (tz * 16 + z + .5) * 4 - 256;
        const v = Math.abs(wx) < 40 && Math.abs(wz) < 70 ? 2 : 0;
        if (surfaces.at(-2) === v) surfaces[surfaces.length - 1]++;
        else surfaces.push(v, 1);
      }
      const heights = [];
      for (let z = 0; z < 17; z++) for (let x = 0; x < 17; x++) {
        const wx = (tx * 16 + x) * 4 - 256;
        const wz = (tz * 16 + z) * 4 - 256;
        heights.push(Math.abs(wx) <= 38 && Math.abs(wz) <= 68 ? .25 : -.8);
      }
      doc.tiles.push({ tx, tz, surfaces, heights });
    }
  doc.spawn = P(0, 0);
  doc.placements.push(
    { id: 'car-1', assetId: 'legacy:minivan', point: P(6, 0), yaw: Math.PI / 2,
      scale: 1, origin: 'manual', parcelId: null, role: 'vehicle-spawn' },
    { id: 'bike-1', assetId: 'codex-sport-motorbike', point: P(0, 14), yaw: 0,
      scale: 1, origin: 'manual', parcelId: null, role: 'vehicle-spawn' },
    { id: 'bicycle-1', assetId: 'city-bicycle-5b67d1', point: P(-12, 0), yaw: -Math.PI / 2,
      scale: 1, origin: 'manual', parcelId: null, role: 'vehicle-spawn' },
    { id: 'heli-1', assetId: 'helicopter-9d1986', point: P(0, -20), yaw: 0,
      scale: 1, origin: 'manual', parcelId: null, role: 'vehicle-spawn' },
    { id: 'boat-1', assetId: 'small-fishing-boat-4ac0e3', point: P(46, 0), yaw: Math.PI / 2,
      scale: 1, origin: 'manual', parcelId: null, role: 'vehicle-spawn' },
    { id: 'jetski-1', assetId: 'codex-jet-ski', point: P(-46, 14), yaw: -Math.PI / 2,
      scale: 1, origin: 'manual', parcelId: null, role: 'vehicle-spawn' },
  );
  return doc;
}

async function diagnostics(page) {
  const text = await page.locator('#city-play-diagnostics').textContent();
  return JSON.parse(text || '{}');
}

// Camera-relative walking/swimming with position feedback: software
// rendering stretches game time, so steer in short polled bursts.
async function walkTo(page, x, z, tolerance = 1.2, timeoutMs = 240000) {
  const deadline = Date.now() + timeoutMs;
  let last = null, stuck = 0, sidestep = 0, sidestepSign = 1;
  for (;;) {
    const state = await diagnostics(page);
    const dx = x - state.position.x, dz = z - state.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance <= tolerance) return state;
    if (Date.now() > deadline)
      throw new Error(`walkTo ${x},${z} stuck at ${state.position.x},${state.position.z}`);
    const yaw = state.camera?.yaw ?? 0;
    // Camera yaw 0 looks north (-Z): W is -Z in world space.
    const forward = -(dx * Math.sin(yaw) + dz * Math.cos(yaw)) / distance;
    const horizontal = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance;
    const keys = [];
    if (forward > .35) keys.push('w');
    if (forward < -.35) keys.push('s');
    if (horizontal > .35) keys.push('d');
    if (horizontal < -.35) keys.push('a');
    if (!keys.length) keys.push('w');
    // Blocked by a hull/body on the straight line: sidestep around it.
    if (last && Math.hypot(state.position.x - last.x,
        state.position.z - last.z) < .015) stuck++;
    else stuck = 0;
    last = { ...state.position };
    if (stuck >= 6) { sidestep = 6; stuck = 0; sidestepSign *= -1; }
    if (sidestep > 0) {
      // Perpendicular to the desired direction, alternating sides.
      sidestep--;
      if (Math.abs(forward) >= Math.abs(horizontal))
        keys.push(sidestepSign > 0 ? 'd' : 'a');
      else keys.push(sidestepSign > 0 ? 'w' : 's');
    }
    if (distance > 6 && !state.swimming) keys.push('Shift');
    for (const key of keys) await page.keyboard.down(key);
    await page.waitForTimeout(distance < 4 ? 130 : 300);
    for (const key of keys) await page.keyboard.up(key);
  }
}

async function enter(page, id) {
  for (let attempt = 0; attempt < 12; attempt++) {
    await page.keyboard.press('e');
    try {
      await expect.poll(async () => (await diagnostics(page)).driving,
        { timeout: 8000 }).toBe(id);
      return diagnostics(page);
    } catch { /* step closer and retry, unless the session died */
      const failure = await page.locator('[data-state="error"]')
        .textContent().catch(() => null);
      if (failure) throw new Error('could not enter ' + id + ': ' + failure);
      const state = await diagnostics(page);
      const vehicle = (state.vehicles ?? []).find(v => v.id === id);
      if (vehicle) await walkTo(page, vehicle.x, vehicle.z, 1.6, 60000)
        .catch(() => {});
    }
  }
  throw new Error('could not enter ' + id);
}

async function stopVehicle(page) {
  for (let i = 0; i < 80; i++) {
    const motion = (await diagnostics(page)).drivingMotion;
    if (!motion || motion.speed < .4) return;
    const key = motion.forward >= 0 ? 's' : 'w';
    await page.keyboard.down(key);
    await page.waitForTimeout(Math.min(160, Math.max(40, Math.abs(motion.forward) * 60)));
    await page.keyboard.up(key);
    await page.waitForTimeout(120);
  }
}

async function exitVehicle(page) {
  await stopVehicle(page);
  for (let attempt = 0; attempt < 10; attempt++) {
    await page.keyboard.press('e');
    try {
      await expect.poll(async () => (await diagnostics(page)).driving,
        { timeout: 8000 }).toBeNull();
      return diagnostics(page);
    } catch { await stopVehicle(page); }
  }
  throw new Error('could not exit vehicle');
}

// Drive forward until the body really moved; art must follow the body.
async function driveForward(page, metres = 4) {
  const start = (await diagnostics(page)).position;
  await page.keyboard.down('w');
  try {
    await expect.poll(async () => {
      const state = await diagnostics(page);
      return Math.hypot(state.position.x - start.x, state.position.z - start.z);
    }, { timeout: 180000 }).toBeGreaterThan(metres);
  } finally {
    await page.keyboard.up('w');
  }
  const state = await diagnostics(page);
  expect(state.vehicle).not.toBeNull();
  expect(state.vehicle.driverVisible).toBe(true);
  expect(state.vehicle.art).not.toBeNull();
  expect(Math.hypot(state.position.x - state.vehicle.art.x,
    state.position.z - state.vehicle.art.z)).toBeLessThan(1.6);
  return state;
}

async function journey(page, id, kind, approach) {
  await walkTo(page, approach.x, approach.z, approach.tolerance ?? 1.2);
  let state = await enter(page, id);
  expect(state.vehicle.kind).toBe(kind);
  expect(state.vehicle.damage.integrity).toBe(1);
  state = await driveForward(page, kind === 'bicycle' ? 3 : 4);
  if (kind === 'bicycle') expect(state.vehicle.fuel).toBe(1);
  else expect(state.vehicle.fuel).toBeLessThan(1);
  await exitVehicle(page);
  // Re-enter and leave again: the vehicle stays operable where parked.
  state = await enter(page, id);
  expect(state.vehicle.kind).toBe(kind);
  await exitVehicle(page);
}

test('F149 custom map complete vehicles: every kind enter/move/exit', async ({ page }) => {
  test.setTimeout(2700000); // software rendering runs game time below real time
  const only = process.env.F149_ONLY?.split(',').filter(Boolean);
  const run = name => !only || only.includes(name);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 960, height: 600 });
  await page.goto('/?inspect=1&quality=low&backend=webgl2');
  await expect(page.locator('#scene-status'))
    .toHaveAttribute('data-state', 'running', { timeout: 60000 });
  await page.keyboard.press('Escape');
  await B(page, 'Exit').click();
  await B(page, 'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({
    name: 'vehicle-bay.city.json', mimeType: 'application/json',
    buffer: Buffer.from(cityJSON(fixture())),
  });
  const canvas = page.getByLabel('City 3D viewport');
  await expect(canvas).toHaveAttribute('data-terrain-ready', 'true', { timeout: 60000 });
  await B(page, 'Play').click();
  await expect(page.getByRole('region', { name: 'Custom map play' }))
    .toBeVisible({ timeout: 60000 });
  await expect.poll(async () => (await diagnostics(page)).drivable ?? 0,
    { timeout: 60000 }).toBeGreaterThanOrEqual(4);

  if (run('car')) await journey(page, 'car-1', 'car', P(6, 2.4));
  if (run('motorcycle')) await journey(page, 'bike-1', 'motorcycle', P(1.4, 14));
  if (run('bicycle')) await journey(page, 'bicycle-1', 'bicycle', P(-12, 1.4));

  if (run('helicopter')) {
    await walkTo(page, 3.6, -20, 1.2);
    let state = await enter(page, 'heli-1');
    expect(state.vehicle.kind).toBe('helicopter');
    expect(state.vehicle.grounded).toBe(true);
    const groundY = state.position.y;
    await page.keyboard.down(' ');
    try {
      await expect.poll(async () => (await diagnostics(page)).position.y,
        { timeout: 180000 }).toBeGreaterThan(groundY + 5);
    } finally { await page.keyboard.up(' '); }
    state = await diagnostics(page);
    expect(state.vehicle.grounded).toBe(false);
    if (process.env.F149_SHOTS)
      await page.screenshot({ path: process.env.F149_SHOTS + '/helicopter.png' });
    state = await driveForward(page, 5);
    expect(state.vehicle.fuel).toBeLessThan(1);
    await stopVehicle(page);
    await page.keyboard.down('Shift');
    try {
      await expect.poll(async () =>
        (await diagnostics(page)).vehicle?.grounded,
        { timeout: 180000 }).toBe(true);
    } finally { await page.keyboard.up('Shift'); }
    await exitVehicle(page);
    state = await enter(page, 'heli-1');
    expect(state.vehicle.grounded).toBe(true);
    await exitVehicle(page);
  }

  if (run('boat')) {
    // Swim out and board from the water, sail, exit back into swimming.
    await walkTo(page, 46, 2.6, 1.4, 360000);
    let state = await enter(page, 'boat-1');
    expect(state.vehicle.kind).toBe('boat');
    state = await driveForward(page, 5);
    expect(state.vehicle.fuel).toBeLessThan(1);
    if (process.env.F149_SHOTS)
      await page.screenshot({ path: process.env.F149_SHOTS + '/boat.png' });
    state = await exitVehicle(page);
    expect(state.swimming).toBe(true);
    state = await enter(page, 'boat-1');
    expect(state.vehicle.kind).toBe('boat');
    await exitVehicle(page);
    await walkTo(page, 34, 0, 2, 360000);
  }

  if (run('jet-ski')) {
    await walkTo(page, -46, 16.2, 1.4, 360000);
    let state = await enter(page, 'jetski-1');
    expect(state.vehicle.kind).toBe('jet-ski');
    state = await driveForward(page, 5);
    expect(state.vehicle.fuel).toBeLessThan(1);
    if (process.env.F149_SHOTS)
      await page.screenshot({ path: process.env.F149_SHOTS + '/jetski.png' });
    state = await exitVehicle(page);
    expect(state.swimming).toBe(true);
    state = await enter(page, 'jetski-1');
    expect(state.vehicle.kind).toBe('jet-ski');
    await exitVehicle(page);
    await walkTo(page, -34, 14, 2, 360000);
  }

  expect(errors).toEqual([]);
});
