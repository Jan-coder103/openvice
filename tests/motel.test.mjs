import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BREAKDOWN_SITES } from '../src/world/breakdown-sites.ts';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
import { buildIslandMesh, DISTRICT_BUILDINGS, isInsideBuildingSolid,
  isVegetationFootprintClear, sampleIsland, sampleLocalRoads, surfaceAt } from '../src/world/island.ts';
import { insideMotelSolid, MOTEL, motelPoint } from '../src/world/motel.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';

const intersects = (a, b) => a.min.x < b.max.x && a.max.x > b.min.x
  && a.min.z < b.max.z && a.max.z > b.min.z;

test('F116 motel lot sits south of the boulevard clear of roads and neighbours', () => {
  assert.ok(!DISTRICT_BUILDINGS.some(plot => intersects(plot.bounds, MOTEL.bounds)));
  for (const site of BREAKDOWN_SITES)
    assert.ok(!insideMotelSolid(site.position, .5) && !insideMotelSolid(site.driver, .5),
      `breakdown verge ${site.id} stays clear`);
  for (const [lx, lz] of [[-16, -11], [16, -11], [16, 11], [-16, 11], [0, 0]]) {
    const p = motelPoint(lx, lz);
    assert.ok(p.z > sampleIsland(p.x).spine + 10, `south of boulevard ${lx},${lz}`);
    assert.ok(p.z < sampleLocalRoads(p.x)[1] - 1, `north of south road ${lx},${lz}`);
    assert.notEqual(surfaceAt(p), 'water');
  }
  // The driveway apron reaches the boulevard shoulder.
  assert.equal(surfaceAt(motelPoint(3, -16)), 'asphalt');
  assert.equal(surfaceAt(MOTEL.spawn), 'concrete');
  assert.equal(surfaceAt(motelPoint(7, -4)), 'asphalt', 'parking court');
});

test('F116 buildings, garage walls and pool fence are solid, court stays walkable', () => {
  assert.ok(isInsideBuildingSolid(motelPoint(0, 7.5), 0), 'main wing');
  assert.ok(isInsideBuildingSolid(motelPoint(-12, 0), 0), 'reception');
  assert.ok(isInsideBuildingSolid(motelPoint(14.7, -1), 0), 'garage east wall');
  assert.ok(insideMotelSolid(motelPoint(-4, -8.4), 0), 'pool fence');
  for (const point of [MOTEL.reception, MOTEL.suiteDoor, MOTEL.garageFront, MOTEL.spawn,
    motelPoint(12.25, -1.2), motelPoint(0, -7), motelPoint(-4.5, -5)])
    assert.ok(!insideMotelSolid(point, .4), `clear ${JSON.stringify(point)}`);
  // Driveway and garage mouth stay open for a car.
  for (let lz = -16; lz <= -7; lz += .5)
    assert.ok(!insideMotelSolid(motelPoint(3, lz), 1.1), `driveway lz=${lz}`);
  for (let lz = -8; lz <= -1.2; lz += .5)
    assert.ok(!insideMotelSolid(motelPoint(12.25, lz), 1.1), `garage mouth lz=${lz}`);
});

test('F116 authored surfaces block vegetation and props on the lot', () => {
  assert.equal(isVegetationFootprintClear(
    { min: { x: MOTEL.center.x - 2, z: MOTEL.center.z - 2 },
      max: { x: MOTEL.center.x + 2, z: MOTEL.center.z + 2 } }), false);
  const plants = createVegetationPlanner('island-v1')(
    { min: { x: 55, z: -35 }, max: { x: 130, z: 35 } });
  assert.ok(!plants.some(plant => intersects(plant.clearance, MOTEL.bounds)));
});

test('F116 motel tiles clip visual vertices and colliders to their boundaries', () => {
  let detailed = 0;
  for (let x = 60; x < 140; x += 20) for (let z = -40; z < 40; z += 20) {
    const bounds = { min: { x, z }, max: { x: x + 20, z: z + 20 } };
    const { positions, colors, finish, collider } = buildIslandMesh(bounds);
    assert.equal(colors.length, positions.length);
    assert.equal(finish.length, positions.length / 3);
    for (const xyz of [positions, collider?.vertices ?? []])
      for (let i = 0; i < xyz.length; i += 3) {
        assert.ok(xyz[i] >= bounds.min.x && xyz[i] <= bounds.max.x);
        assert.ok(xyz[i + 2] >= bounds.min.z && xyz[i + 2] <= bounds.max.z);
      }
    if (positions.some((value, i) => i % 3 === 1 && value > 6)) detailed++;
  }
  assert.ok(detailed >= 1, 'motel roof present');
});

test('F116 ambient cast staffs the motel by day and thins out at night', () => {
  const site = FIXED_AMBIENT_SITES.find(entry => entry.id === 'palms-motel');
  assert.ok(site);
  const day = site.sample(12, { phase: 'day' });
  assert.deepEqual(day.map(actor => actor.id).sort(), [
    'palms-motel:cleaner', 'palms-motel:clerk',
    'palms-motel:pool-guest', 'palms-motel:stroller',
  ]);
  for (const actor of day)
    assert.ok(!insideMotelSolid(actor.pose, .3), `${actor.id} clear of solids`);
  assert.deepEqual(site.sample(12, { phase: 'night' }).map(actor => actor.id),
    ['palms-motel:clerk']);
  assert.ok(!site.sample(12, { phase: 'day', raining: true })
    .some(actor => actor.id === 'palms-motel:pool-guest'));
  // The stroller loop stays inside the courtyard for a full circuit.
  for (let t = 0; t < 60; t += .5) {
    const stroller = site.sample(t, { phase: 'day' })
      .find(actor => actor.id === 'palms-motel:stroller');
    assert.ok(!insideMotelSolid(stroller.pose, .3), `stroller t=${t}`);
  }
});

test('F116 motel purchase charges once and cannot be repeated', async () => {
  const { applyMotelPurchase, MOTEL_PRICE } = await import('../src/gameplay/motel.ts');
  const { createWallet } = await import('../src/gameplay/wallet.ts');
  const wallet = createWallet(MOTEL_PRICE * 2);
  assert.deepEqual(applyMotelPurchase(false, wallet.spend), { ok: true, owned: true });
  assert.equal(wallet.snapshot().balance, MOTEL_PRICE);
  const noSpend = () => { throw Error('Repeat purchase must not touch the wallet'); };
  assert.deepEqual(applyMotelPurchase(true, noSpend), { ok: false, reason: 'unavailable' });
  const poor = createWallet(MOTEL_PRICE - 1);
  assert.deepEqual(applyMotelPurchase(false, poor.spend), { ok: false, reason: 'unaffordable' });
  assert.equal(poor.snapshot().balance, MOTEL_PRICE - 1);
});

test('F116 motel ownership persists in the save and old saves stay valid', async () => {
  const { decodeProgress } = await import('../src/gameplay/local-save.ts');
  const base = { version: 1, place: null, balance: 10, completedDeliveries: [],
    vehicleDeliveries: 0, garage: null };
  assert.equal(decodeProgress(JSON.stringify(base)).motelOwned, undefined);
  assert.equal(decodeProgress(JSON.stringify({ ...base, motelOwned: true })).motelOwned, true);
  assert.throws(() => decodeProgress(JSON.stringify({ ...base, motelOwned: false })),
    /Invalid motel ownership/);
  assert.throws(() => decodeProgress(JSON.stringify({ ...base, motelOwned: 'owned' })),
    /Invalid motel ownership/);
});

test('F116 bed skips dusk and night to morning and naps by day', async () => {
  const { sleepAdvance } = await import('../src/gameplay/motel.ts');
  // Day cycle: dawn 0-120, day 120-240, dusk 240-360, night 360-480.
  assert.deepEqual(sleepAdvance(360), { seconds: 140, kind: 'night' });
  assert.deepEqual(sleepAdvance(479), { seconds: 21, kind: 'night' });
  assert.deepEqual(sleepAdvance(240), { seconds: 260, kind: 'night' });
  assert.deepEqual(sleepAdvance(0), { seconds: 60, kind: 'nap' });
  assert.deepEqual(sleepAdvance(180), { seconds: 60, kind: 'nap' });
  assert.deepEqual(sleepAdvance(480 + 400), { seconds: 100, kind: 'night' });
  assert.throws(() => sleepAdvance(Number.NaN), /Invalid sleep time/);
});

test('F116 suite interior is authored with clear action points', async () => {
  const { getIslandInterior, ISLAND_INTERIOR_DOORS, MOTEL_SUITE_POINTS } =
    await import('../src/world/island-interiors.ts');
  const suite = getIslandInterior('motel-suite');
  assert.ok(suite && suite.boxes.length >= 80, 'detailed suite');
  assert.deepEqual(suite.entrance, MOTEL.suiteDoor);
  assert.ok(ISLAND_INTERIOR_DOORS.some(door => door.id === 'motel-suite'));
  for (const point of [suite.spawn, suite.exit, ...Object.values(MOTEL_SUITE_POINTS)]) {
    assert.ok(!suite.boxes.some(box => box.solid && box.position.y > 0 &&
      Math.abs(point.x - box.position.x) < box.halfExtents.x + .3 &&
      Math.abs(point.z - box.position.z) < box.halfExtents.z + .3),
      `clear point ${point.x},${point.z}`);
  }
});

test('F116 healing restores health up to the maximum', async () => {
  const { createPlayerHealth } = await import('../src/player/health.ts');
  const health = createPlayerHealth();
  health.damage(60);
  assert.equal(health.heal(25), 25);
  assert.equal(health.snapshot().current, 65);
  assert.equal(health.heal(100), 35);
  assert.equal(health.snapshot().current, 100);
  assert.equal(health.heal(-5), 0);
  assert.equal(health.heal(Number.NaN), 0);
});
