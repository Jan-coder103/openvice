import assert from 'node:assert/strict';
import test from 'node:test';
import { breakdownHazardsOn, breakdownInView, createRoadsideBreakdown } from '../src/gameplay/breakdown.ts';
import { BREAKDOWN_INSPECTION_SITE, BREAKDOWN_SITES } from '../src/world/breakdown-sites.ts';
import { createParkingPlan } from '../src/world/parking.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';
import { intersectsHelipad } from '../src/world/helipad.ts';
import { intersectsRunway } from '../src/world/runway.ts';
import { ISLAND_PLACEMENT_GRID_SIZE, isVegetationFootprintClear, sampleIsland } from '../src/world/island.ts';
import { ROADSIDE_FIXTURES, overlapsRetail } from '../src/world/retail-fixtures.ts';

const site = BREAKDOWN_INSPECTION_SITE;
const outside = { min: { x: 0, z: -30 }, max: { x: 55, z: 15 } };
const toward = { x: 26, z: -9 }, inside = { ...outside, max: { x: 83, z: 15 } };
const far = { x: 178, z: -9 }, farView = { min: { x: 154, z: -30 }, max: { x: 200, z: 20 } };
const fixture = () => {
  let ready = false, accept = true, mounts = 0, disposals = 0;
  const lights = [];
  const scheduler = createRoadsideBreakdown([site], {
    ready: () => ready,
    mount() {
      mounts++;
      return accept ? { showHazards: on => lights.push(on), dispose: () => { disposals++; } } : null;
    },
  }, { firstDelay: 1, random: () => 0 });
  return { scheduler, lights, get mounts() { return mounts; }, get disposals() { return disposals; },
    ready: () => { ready = true; }, block: () => { accept = false; } };
};

test('authored breakdowns fit one tile off the boulevard and clear static props', () => {
  const seed = 'island-v1', plants = createVegetationPlanner(seed), parking = createParkingPlan(seed);
  const scenery = createSceneryPlan(seed);
  for (const { id, position: { x, z }, bounds, driver } of BREAKDOWN_SITES) {
    for (const axis of ['x', 'z'])
      assert.equal(Math.floor(bounds.min[axis] / ISLAND_PLACEMENT_GRID_SIZE), Math.floor(bounds.max[axis] / ISLAND_PLACEMENT_GRID_SIZE), id);
    assert.ok(Math.abs(sampleIsland(x).spine - z) >= 15, id);
    assert.ok(isVegetationFootprintClear(bounds) && !intersectsHelipad(bounds) && !intersectsRunway(bounds, 2), id);
    assert.ok(driver.x > bounds.min.x && driver.x < bounds.max.x && driver.z > bounds.min.z && driver.z < bounds.max.z);
    const nearby = { min: { x: x - 8, z: z - 8 }, max: { x: x + 8, z: z + 8 } };
    assert.ok(!plants(nearby).some(p => overlapsRetail(bounds, p.clearance)), id);
    for (const p of [...parking.sites, ...ROADSIDE_FIXTURES, ...scenery.inTile(nearby)])
      assert.ok(!overlapsRetail(bounds, p.bounds), id + ' overlaps ' + p.id);
  }
});

test('one event waits for collision and blinks; expiration does not remove a visible scene', () => {
  const f = fixture();
  const s = f.scheduler;
  s.update(0, toward, outside);
  assert.equal(s.interest(), undefined);
  s.update(1, toward, outside);
  s.update(2, toward, outside);
  assert.equal(s.interest(), site);
  assert.equal(f.mounts, 0);
  f.ready();
  s.update(3, toward, outside);
  assert.equal(s.snapshot().spawned, 1);
  assert.equal(s.snapshot().seen, false);
  assert.equal(s.snapshot().hazardsOn, true);
  s.update(3.43, toward, inside);
  assert.equal(s.snapshot().seen, true);
  assert.equal(s.snapshot().hazardsOn, false);
  s.update(4, toward, inside);
  assert.equal(s.snapshot().hazardsOn, true);
  s.update(27, toward, inside);
  assert.equal(f.disposals, 0);
  s.update(28, toward, outside);
  assert.equal(f.disposals, 1);
  assert.equal(s.interest(), undefined);
  s.update(63, toward, outside);
  assert.equal(s.interest(), undefined);
  s.dispose();
  assert.equal(f.disposals, 1);
});

test('queue is cancelled when a pending site becomes visible or spawn is blocked', () => {
  const f = fixture(), s = f.scheduler;
  s.update(1, toward, outside);
  assert.equal(s.interest(), site);
  f.ready();
  s.update(2, toward, inside);
  assert.equal(f.mounts, 0);
  assert.equal(s.interest(), undefined);
  f.block();
  s.update(4, toward, outside);
  s.update(5, toward, outside);
  assert.equal(f.mounts, 1);
  assert.equal(s.snapshot().spawned, 0);
  assert.equal(breakdownInView(site, inside), true);
  assert.equal(breakdownInView(site, outside), false);
  assert.deepEqual([.2, .5, .9, 1.3].map(breakdownHazardsOn), [true, false, true, false]);
});

test('distant unseen event and scene shutdown each release only one instance', () => {
  for (const exit of ['distance', 'shutdown']) {
    const f = fixture(), s = f.scheduler;
    f.ready();
    s.update(1, toward, outside);
    s.update(2, toward, outside);
    if (exit === 'distance') s.update(3, far, farView);
    else s.dispose();
    assert.equal(s.snapshot().released, 1);
    s.dispose();
    s.update(930, toward, outside);
    assert.equal(f.disposals, 1);
  }
});
