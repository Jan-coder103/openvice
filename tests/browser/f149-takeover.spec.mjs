import { test, expect } from '@playwright/test';
import { createCity, cityJSON, cityTilesPerSide, createCityHistory }
  from '../../src/editor/city.ts';
import { planRoads } from '../../src/editor/city-road-network.ts';

const B = (page, name) => page.getByRole('button', { name, exact: true });
const P = (x, z) => ({ x, z });

// F149 chunk 3a: city traffic takeover (stopped ordinary variant,
// driver eject, witnessed theft) and knockable props (resident bin
// and lamp, bin knocked by driving into it). Software rendering runs
// game time below real time; F149_ONLY=takeover|props runs subsets.
function flatTiles(doc) {
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tx++)
      doc.tiles.push({ tx, tz, surfaces: [2, 256],
        heights: Array(289).fill(.25) });
}

function takeoverFixture() {
  const doc = createCity(512, 'Takeover Bay', 149, 'f149-takeover-bay');
  flatTiles(doc);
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
  doc.zones.push({ id: 'zone-takeover', kind: 'commercial', density: 3,
    points: [P(-80, -70), P(80, -70), P(80, 70), P(-80, 70)] });
  doc.spawn = P(9, 11);
  doc.placements.push(
    { id: 'resident-1', assetId: 'suburban-resident-a9db9c', point: P(10, 9),
      yaw: 0, scale: 1, origin: 'manual', parcelId: null,
      role: 'actor-marker' },
  );
  return doc;
}

function propsFixture() {
  const doc = createCity(512, 'Prop Bay', 149, 'f149-prop-bay');
  doc.settings.traffic = false;
  flatTiles(doc);
  doc.spawn = P(0, 3);
  doc.placements.push(
    { id: 'car-1', assetId: 'legacy:minivan', point: P(0, 0),
      yaw: Math.PI / 2, scale: 1, origin: 'manual', parcelId: null,
      role: 'vehicle-spawn' },
    { id: 'bin-1', assetId: 'roll-out-wheelie-bin-3b540e', point: P(11, 0),
      yaw: 0, scale: 1, origin: 'manual', parcelId: null, role: 'static' },
    { id: 'lamp-1', assetId: 'cobra-head-street-light-3e25b8',
      point: P(16, -6), yaw: 0, scale: 1, origin: 'manual',
      parcelId: null, role: 'static' },
    { id: 'fence-1', assetId: 'campground-rail-fence-run-524013',
      point: P(-14, -6), yaw: 0, scale: 1, origin: 'manual',
      parcelId: null, role: 'static' },
  );
  return doc;
}

async function diagnostics(page) {
  const text = await page.locator('#city-play-diagnostics').textContent();
  return JSON.parse(text || '{}');
}

async function openPlay(page, doc, name) {
  await page.setViewportSize({ width: 960, height: 600 });
  await page.goto('/?inspect=1&quality=low&backend=webgl2');
  await expect(page.locator('#scene-status'))
    .toHaveAttribute('data-state', 'running', { timeout: 60000 });
  await page.keyboard.press('Escape');
  await B(page, 'Exit').click();
  await B(page, 'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({
    name, mimeType: 'application/json',
    buffer: Buffer.from(cityJSON(doc)),
  });
  await expect(page.getByLabel('City 3D viewport'))
    .toHaveAttribute('data-terrain-ready', 'true', { timeout: 60000 });
  await B(page, 'Play').click();
  await expect(page.getByRole('region', { name: 'Custom map play' }))
    .toBeVisible({ timeout: 60000 });
}

// Camera-relative walking with position feedback (f149-vehicles).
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
    const forward = -(dx * Math.sin(yaw) + dz * Math.cos(yaw)) / distance;
    const horizontal = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance;
    const keys = [];
    if (forward > .35) keys.push('w');
    if (forward < -.35) keys.push('s');
    if (horizontal > .35) keys.push('d');
    if (horizontal < -.35) keys.push('a');
    if (!keys.length) keys.push('w');
    if (last && Math.hypot(state.position.x - last.x,
        state.position.z - last.z) < .015) stuck++;
    else stuck = 0;
    last = { ...state.position };
    if (stuck >= 6) { sidestep = 6; stuck = 0; sidestepSign *= -1; }
    if (sidestep > 0) {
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

test('F149 city traffic takeover: steal stopped car, eject, drive, wanted',
    async ({ page }) => {
  test.setTimeout(2700000);
  const only = process.env.F149_ONLY?.split(',').filter(Boolean);
  test.skip(!!only && !only.includes('takeover'), 'subset run');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await openPlay(page, takeoverFixture(), 'takeover-bay.city.json');
  await expect.poll(async () => (await diagnostics(page)).traffic?.length ?? 0,
    { timeout: 90000 }).toBeGreaterThan(0);
  await expect.poll(async () =>
    (await diagnostics(page)).life?.pedestrians?.live?.length ?? 0,
    { timeout: 90000 }).toBeGreaterThan(0);

  // Hunt a stopped ordinary-variant car (signal queue / junction),
  // preferring one a pedestrian can witness within 5 m. Service
  // variants must never appear as takeover candidates.
  const deadline = Date.now() + Number(process.env.F149_HUNT_MS ?? 1500000);
  let witnessed = false, stolen = null;
  // Blocker first: stand at the westbound lane edge by the stop
  // line; the queue head stops for the player and stays stopped
  // within entry reach, unlike a signal queue that pulls away
  // during the slow software-rendered approach.
  await walkTo(page, 8, -3.5, .7, 240000).catch(() => {});
  for (let i = 0; i < 240 && !stolen && Date.now() < deadline; i++) {
    const state = await diagnostics(page);
    if (process.env.F149_DEBUG && i % 10 === 0)
      console.log('block', JSON.stringify({ pos: state.position,
        takeover: state.takeover,
        traffic: (state.traffic ?? []).map(car => [car.id, car.variant,
          Math.round(car.x), Math.round(car.z), +car.speed.toFixed(2)]) }));
    if (state.takeover) {
      const target = state.traffic.find(car => car.id === state.takeover);
      witnessed = (state.life?.pedestrians?.live ?? []).some(actor =>
        Math.hypot(actor.x - target.x, actor.z - target.z) <= 5);
      await page.keyboard.press('e');
      await page.waitForTimeout(700);
      const after = await diagnostics(page);
      if (after.driving?.startsWith('adopted:')) stolen = after;
    } else if (i % 15 === 14) {
      // Queue head stopped just out of reach: step to its side.
      const near = (state.traffic ?? [])
        .filter(car => car.variant <= 2 && car.speed <= .35)
        .map(car => ({ car, distance: Math.hypot(
          car.x - state.position.x, car.z - state.position.z) }))
        .filter(entry => entry.distance < 9)
        .sort((a, b) => a.distance - b.distance)[0];
      if (near) {
        const { car } = near;
        const right = { x: Math.cos(car.yaw), z: -Math.sin(car.yaw) };
        const sign = (state.position.x - car.x) * right.x
          + (state.position.z - car.z) * right.z >= 0 ? 1 : -1;
        await walkTo(page, car.x + right.x * 2.4 * sign,
          car.z + right.z * 2.4 * sign, .8, 90000).catch(() => {});
      } else await page.waitForTimeout(1000);
    } else await page.waitForTimeout(1000);
  }
  while (!stolen && Date.now() < deadline) {
    const state = await diagnostics(page);
    if (state.takeover) {
      const candidate = state.traffic.find(car => car.id === state.takeover);
      expect(candidate.variant).toBeLessThanOrEqual(2);
    }
    const stopped = (state.traffic ?? [])
      .filter(car => car.variant <= 2 && car.speed <= .35)
      .map(car => ({ car, distance: Math.hypot(
        car.x - state.position.x, car.z - state.position.z),
        witness: (state.life?.pedestrians?.live ?? []).some(actor =>
          Math.hypot(actor.x - car.x, actor.z - car.z) <= 5) }))
      .filter(entry => entry.distance < 16)
      .sort((a, b) => Number(b.witness) - Number(a.witness)
        || a.distance - b.distance);
    if (process.env.F149_DEBUG)
      console.log('hunt', JSON.stringify({ pos: state.position,
        takeover: state.takeover,
        traffic: (state.traffic ?? []).map(car => [car.id, car.variant,
          Math.round(car.x), Math.round(car.z), +car.speed.toFixed(2)]),
        stopped: stopped.map(e => e.car.id) }));
    if (!stopped.length) {
      // Wait at the junction corner where queues form.
      if (Math.hypot(state.position.x - 9, state.position.z - 8) > 3)
        await walkTo(page, 9, 8, 1.2, 120000).catch(() => {});
      await page.waitForTimeout(1000); continue;
    }
    const { car } = stopped[0];
    // Approach the side of the car; it may pull away, then re-hunt.
    const side = { x: car.x + Math.cos(car.yaw) * 2.4,
      z: car.z - Math.sin(car.yaw) * 2.4 };
    await walkTo(page, side.x, side.z, 1.1, 120000).catch(() => {});
    for (let attempt = 0; attempt < 20 && !stolen; attempt++) {
      const now = await diagnostics(page);
      if (!now.takeover) break;
      const target = now.traffic.find(entry => entry.id === now.takeover);
      witnessed = (now.life?.pedestrians?.live ?? []).some(actor =>
        Math.hypot(actor.x - target.x, actor.z - target.z) <= 5);
      await page.keyboard.press('e');
      await page.waitForTimeout(700);
      const after = await diagnostics(page);
      if (after.driving?.startsWith('adopted:')) stolen = after;
    }
  }
  expect(stolen, 'a stopped traffic car was taken over').not.toBeNull();
  expect(stolen.adopted).toContain(stolen.driving);
  expect(stolen.traffic.some(car =>
    'adopted:' + car.id === stolen.driving)).toBe(false);
  // Ejected driver lives on as a pedestrian in the shared core.
  await expect.poll(async () => {
    const live = (await diagnostics(page)).life?.pedestrians?.live ?? [];
    return live.some(actor => actor.driver);
  }, { timeout: 60000 }).toBe(true);
  if (witnessed)
    await expect.poll(async () =>
      (await diagnostics(page)).life?.police?.stars ?? 0,
      { timeout: 60000 }).toBeGreaterThanOrEqual(1);
  else
    console.log('takeover was unwitnessed; wanted not asserted');
  // Pull lock expires, then the adopted car drives like a placed one.
  const start = stolen.position;
  await page.waitForTimeout(1500);
  await page.keyboard.down('w');
  try {
    await expect.poll(async () => {
      const state = await diagnostics(page);
      return Math.hypot(state.position.x - start.x,
        state.position.z - start.z);
    }, { timeout: 180000 }).toBeGreaterThan(4);
  } finally { await page.keyboard.up('w'); }
  const driven = await diagnostics(page);
  expect(driven.vehicle.driverVisible).toBe(true);
  expect(driven.vehicle.art).not.toBeNull();
  if (process.env.F149_SHOTS)
    await page.screenshot({ path: process.env.F149_SHOTS + '/takeover.png' });
  expect(errors).toEqual([]);
});

test('F149 city knockable props: resident, bin knocked by car',
    async ({ page }) => {
  test.setTimeout(1500000);
  const only = process.env.F149_ONLY?.split(',').filter(Boolean);
  test.skip(!!only && !only.includes('props'), 'subset run');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await openPlay(page, propsFixture(), 'prop-bay.city.json');
  // Bin, lamp and fence placements become resident impact props.
  await expect.poll(async () =>
    ((await diagnostics(page)).props ?? []).map(prop => prop.id).sort(),
    { timeout: 90000 }).toEqual(['bin-1', 'fence-1', 'lamp-1']);
  const before = (await diagnostics(page)).props
    .find(prop => prop.id === 'bin-1');
  expect(before.active).toBe(false);
  // Enter the car and drive east into the bin.
  await walkTo(page, 0, 2.4, 1.1, 120000);
  for (let attempt = 0; attempt < 12; attempt++) {
    await page.keyboard.press('e');
    try {
      await expect.poll(async () => (await diagnostics(page)).driving,
        { timeout: 8000 }).toBe('car-1');
      break;
    } catch { await walkTo(page, 0, 2.4, 1.1, 60000).catch(() => {}); }
  }
  expect((await diagnostics(page)).driving).toBe('car-1');
  await page.keyboard.down('w');
  try {
    await expect.poll(async () => {
      const bin = ((await diagnostics(page)).props ?? [])
        .find(prop => prop.id === 'bin-1');
      return bin ? bin.active
        && Math.hypot(bin.pose.position.x - before.pose.position.x,
          bin.pose.position.z - before.pose.position.z) > .3 : false;
    }, { timeout: 240000 }).toBe(true);
  } finally { await page.keyboard.up('w'); }
  if (process.env.F149_SHOTS)
    await page.screenshot({ path: process.env.F149_SHOTS + '/props.png' });
  expect(errors).toEqual([]);
});
