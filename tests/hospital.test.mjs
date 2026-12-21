import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BREAKDOWN_SITES } from '../src/world/breakdown-sites.ts';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
import { HOSPITAL, insideHospitalSolid } from '../src/world/hospital.ts';
import { buildIslandMesh, DISTRICT_BUILDINGS, isInsideBuildingSolid,
  isVegetationFootprintClear, PROMENADE, sampleLocalRoads, surfaceAt } from '../src/world/island.ts';
import { createParkingPlan } from '../src/world/parking.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';

const intersects = (a, b) => a.min.x < b.max.x && a.max.x > b.min.x
  && a.min.z < b.max.z && a.max.z > b.min.z;

test('F117 hospital lot sits south of the outer-south road clear of neighbours', () => {
  assert.ok(!DISTRICT_BUILDINGS.some(plot => intersects(plot.bounds, HOSPITAL.bounds)));
  for (const site of BREAKDOWN_SITES)
    assert.ok(!insideHospitalSolid(site.position, .5) && !insideHospitalSolid(site.driver, .5),
      `breakdown verge ${site.id} stays clear`);
  for (const plan of [createParkingPlan('island-v1'), createParkingPlan('island-v1', true)])
    for (const site of [...plan.sites, ...plan.overnight])
      assert.ok(!intersects(site.bounds, HOSPITAL.bounds), `parking ${site.id} stays clear`);
  // The driveway apron reaches the road; entrance and respawn are paved.
  assert.equal(surfaceAt({ x: 254, z: 5 }), 'asphalt');
  assert.equal(surfaceAt(HOSPITAL.entrance), 'concrete');
  assert.equal(surfaceAt(HOSPITAL.respawn), 'concrete');
  assert.equal(surfaceAt({ x: 242, z: 11.5 }), 'asphalt', 'visitor bays');
  assert.ok(HOSPITAL.bounds.min.z > sampleLocalRoads(254)[3], 'south of the road');
  // The promenade band crosses the garden and leaves through the east gap.
  const band = PROMENADE.bands[0];
  assert.ok(band.center(265) > 24 && band.center(265) < 28, 'promenade crosses the garden');
  assert.ok(!insideHospitalSolid({ x: 271.6, z: band.center(271.6) }, .3),
    'east hedge gap lets the promenade through');
});

test('F117 buildings and canopies are solid, ambulance bay and grounds stay clear', () => {
  assert.ok(isInsideBuildingSolid({ x: 254, z: 19 }, 0), 'main block');
  assert.ok(isInsideBuildingSolid({ x: 267, z: 19 }, 0), 'emergency annex');
  assert.ok(!insideHospitalSolid(HOSPITAL.ambulance, .4), 'F118 dynamic ambulance bay clear');
  for (let z = 3; z <= 13; z += .5)
    assert.ok(!insideHospitalSolid({ x: HOSPITAL.ambulance.x, z }, .4), `bay lane clear z=${z}`);
  assert.ok(insideHospitalSolid({ x: 245.2, z: 7.5 }, 0), 'sign pylon');
  for (const point of [HOSPITAL.entrance, HOSPITAL.respawn, HOSPITAL.preview,
    { x: 254, z: 8 }, { x: 244, z: 30 }, { x: 262, z: 27 }])
    assert.ok(!insideHospitalSolid(point, .4), `clear ${JSON.stringify(point)}`);
  // Driveway stays open for a car between the sign pylon and the bay.
  for (let z = 3; z <= 11; z += .5)
    assert.ok(!insideHospitalSolid({ x: 254, z }, 1.1), `driveway z=${z}`);
});

test('F117 authored surfaces block vegetation and props on the lot', () => {
  assert.equal(isVegetationFootprintClear(
    { min: { x: HOSPITAL.center.x - 2, z: HOSPITAL.center.z - 2 },
      max: { x: HOSPITAL.center.x + 2, z: HOSPITAL.center.z + 2 } }), false);
  const plants = createVegetationPlanner('island-v1')(
    { min: { x: 220, z: -10 }, max: { x: 290, z: 50 } });
  assert.ok(!plants.some(plant => intersects(plant.clearance, HOSPITAL.bounds)));
  const ambulance = createSceneryPlan('island-v1').placements
    .find(placement => placement.id === 'hospital:ambulance');
  assert.equal(ambulance, undefined, 'F118 ambulance is dynamic, not scenery');
});

test('F117 hospital tiles clip visual vertices and colliders to their boundaries', () => {
  let detailed = 0;
  for (let x = 220; x < 300; x += 20) for (let z = -20; z < 60; z += 20) {
    const bounds = { min: { x, z }, max: { x: x + 20, z: z + 20 } };
    const { positions, colors, finish, collider } = buildIslandMesh(bounds);
    assert.equal(colors.length, positions.length);
    assert.equal(finish.length, positions.length / 3);
    for (const xyz of [positions, collider?.vertices ?? []])
      for (let i = 0; i < xyz.length; i += 3) {
        assert.ok(xyz[i] >= bounds.min.x && xyz[i] <= bounds.max.x);
        assert.ok(xyz[i + 2] >= bounds.min.z && xyz[i + 2] <= bounds.max.z);
      }
    if (positions.some((value, i) => i % 3 === 1 && value > 10)) detailed++;
  }
  assert.ok(detailed >= 1, 'hospital roof present');
});

test('F117 ambient cast staffs the hospital by day and thins out at night', () => {
  const site = FIXED_AMBIENT_SITES.find(entry => entry.id === 'town-hospital');
  assert.ok(site);
  const day = site.sample(12, { phase: 'day' });
  assert.deepEqual(day.map(actor => actor.id).sort(), [
    'town-hospital:paramedic', 'town-hospital:patient', 'town-hospital:visitor',
  ]);
  for (const actor of day)
    assert.ok(!insideHospitalSolid(actor.pose, .3), `${actor.id} clear of solids`);
  assert.deepEqual(site.sample(12, { phase: 'night' }).map(actor => actor.id),
    ['town-hospital:paramedic']);
  assert.ok(!site.sample(12, { phase: 'day', raining: true })
    .some(actor => actor.id === 'town-hospital:visitor'));
  // The visitor loop stays in the garden for a full circuit.
  for (let t = 0; t < 60; t += .5) {
    const visitor = site.sample(t, { phase: 'day' })
      .find(actor => actor.id === 'town-hospital:visitor');
    assert.ok(!insideHospitalSolid(visitor.pose, .3), `visitor t=${t}`);
  }
});

test('F117 treatment is priced by missing health and charges once', async () => {
  const { applyTreatment, treatmentPrice } = await import('../src/gameplay/hospital.ts');
  const { createWallet } = await import('../src/gameplay/wallet.ts');
  assert.equal(treatmentPrice(100, 100), 0);
  assert.equal(treatmentPrice(99, 100), 1);
  assert.equal(treatmentPrice(40, 100), 30);
  assert.equal(treatmentPrice(0, 100), 50);
  const wallet = createWallet(100);
  assert.deepEqual(applyTreatment(40, 100, wallet.spend),
    { ok: true, healed: 60, price: 30 });
  assert.equal(wallet.snapshot().balance, 70);
  const noSpend = () => { throw Error('Full health must not touch the wallet'); };
  assert.deepEqual(applyTreatment(100, 100, noSpend),
    { ok: false, reason: 'full', price: 0 });
  const poor = createWallet(10);
  assert.deepEqual(applyTreatment(40, 100, poor.spend),
    { ok: false, reason: 'unaffordable', price: 30 });
  assert.equal(poor.snapshot().balance, 10);
});

test('F117 the death bill is flat, capped at the balance, never debt', async () => {
  const { applyDeathSettlement, deathFee, DEATH_FEE } =
    await import('../src/gameplay/hospital.ts');
  const { createWallet } = await import('../src/gameplay/wallet.ts');
  assert.equal(deathFee(500), DEATH_FEE);
  assert.equal(deathFee(30), 30);
  assert.equal(deathFee(0), 0);
  assert.equal(deathFee(-10), 0);
  const rich = createWallet(500);
  assert.equal(applyDeathSettlement(500, rich.spend), DEATH_FEE);
  assert.equal(rich.snapshot().balance, 500 - DEATH_FEE);
  const poor = createWallet(30);
  assert.equal(applyDeathSettlement(30, poor.spend), 30);
  assert.equal(poor.snapshot().balance, 0);
  const broke = createWallet(0);
  assert.equal(applyDeathSettlement(0, broke.spend), 0);
  assert.equal(broke.snapshot().balance, 0);
});
