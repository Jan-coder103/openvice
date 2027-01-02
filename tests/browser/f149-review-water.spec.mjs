import { test, expect } from '@playwright/test';
import { createCity, cityJSON, cityTilesPerSide } from '../../src/editor/city.ts';

const B = (page, name) => page.getByRole('button', { name, exact: true });
const P = (x, z) => ({ x, z });

// Short shore fixture: a reachable low hull and an invalid land hull.
function fixture() {
  const doc = createCity(512, 'Shore Review', 149, 'f149-shore-review');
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
        heights.push(Math.abs(wx) <= 40 && Math.abs(wz) <= 68 ? .25 : -.8);
      }
      doc.tiles.push({ tx, tz, surfaces, heights });
    }
  doc.spawn = P(39.1, 0);
  doc.placements.push(
    { id: 'shore-jet', assetId: 'codex-jet-ski', point: P(41.1, 0), yaw: 0,
      scale: 1, origin: 'manual', parcelId: null, role: 'vehicle-spawn' },
    { id: 'dry-boat', assetId: 'small-fishing-boat-4ac0e3', point: P(34, 3), yaw: 0,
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

test('F149 review: shore jet ski boards and moves; dry hull cannot drive on land', async ({ page }) => {
  test.setTimeout(240000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 640, height: 480 });
  await page.goto('/?inspect=1&quality=low&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running', { timeout: 60000 });
  await page.keyboard.press('Escape');
  await B(page, 'Exit').click();
  await B(page, 'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({ name: 'shore.city.json', mimeType: 'application/json', buffer: Buffer.from(cityJSON(fixture())) });
  await expect(page.getByLabel('City 3D viewport')).toHaveAttribute('data-terrain-ready', 'true', { timeout: 60000 });
  await B(page, 'Play').click();
  await expect(page.getByRole('region', { name: 'Custom map play' })).toBeVisible({ timeout: 60000 });
  await expect.poll(async () => (await diagnostics(page)).drivable ?? 0, { timeout: 60000 }).toBe(2);
  const origin = await diagnostics(page);
  expect(origin.swimming).toBe(false);
  await page.keyboard.press('e');
  await expect.poll(async () => (await diagnostics(page)).driving, { timeout: 15000 }).toBe('shore-jet');
  const moved = await driveForward(page, 2);
  expect(moved.vehicle.fuel).toBeLessThan(1);
  await exitVehicle(page);
  await walkTo(page, 36.2, 3, 1.0, 45000);
  await enter(page, 'dry-boat');
  const before = await diagnostics(page);
  await page.keyboard.down('w');
  try { await expect.poll(async () => (await diagnostics(page)).physics.steps, { timeout: 40000 }).toBeGreaterThan(before.physics.steps + 80); }
  finally { await page.keyboard.up('w'); }
  const after = await diagnostics(page);
  expect(Math.hypot(after.position.x - before.position.x, after.position.z - before.position.z)).toBeLessThan(.02);
  expect(after.vehicle.fuel).toBe(before.vehicle.fuel);
  expect(errors).toEqual([]);
});
