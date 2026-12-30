import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIslandMesh, isInsideBuildingSolid, surfaceAt } from '../src/world/island.ts';
import { COAST_GUARD, COAST_GUARD_PLACEMENTS, insideCoastGuardGrounds, insideCoastGuardSolid } from '../src/world/coast-guard.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { PRISON } from '../src/world/prison.ts';
import { EAST_ISLAND, eastNorthShore } from '../src/world/east-island.ts';
import { GOLDEN_PALMS } from '../src/gameplay/golden-palms.ts';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
import { PATROL_BOAT, canDockBoat } from '../src/world/boating.ts';
import { helicopterLandingHeight } from '../src/world/helipad.ts';
import { createWanted } from '../src/police/wanted.ts';
import { coastGuardState, createCoastGuardArt } from '../src/rendering/coast-guard-art.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';
import { Group } from 'three/webgpu';

const overlaps = (a, b) => a.min.x < b.max.x && a.max.x > b.min.x
  && a.min.z < b.max.z && a.max.z > b.min.z;

test('F124 station sits on the north coast east of the prison, clear of palms', () => {
  assert.equal(overlaps(COAST_GUARD.zone, PRISON.bounds), false);
  assert.ok(COAST_GUARD.zone.max.x < EAST_ISLAND.downtownStart);
  assert.ok(COAST_GUARD.fence.n > eastNorthShore(COAST_GUARD.center.x) + 10);
  for (const palm of GOLDEN_PALMS)
    assert.ok(Math.hypot(COAST_GUARD.center.x - palm.x,
      COAST_GUARD.center.z - palm.z) > 40, palm.id);
  assert.equal(surfaceAt(COAST_GUARD.center), 'concrete');
  assert.equal(surfaceAt(COAST_GUARD.pad), 'concrete');
  assert.equal(surfaceAt(COAST_GUARD.preview), 'concrete', 'paved driveway apron');
  assert.equal(insideCoastGuardGrounds(COAST_GUARD.preview), false);
  assert.equal(insideCoastGuardGrounds(COAST_GUARD.center), true);
  assert.equal(insideCoastGuardGrounds(COAST_GUARD.boarding), true);
  assert.equal(insideCoastGuardSolid(COAST_GUARD.preview, .3), false);
  assert.equal(insideCoastGuardSolid(COAST_GUARD.gate, .3), false);
});

test('F124 dirt track runs from the rural north road to the south gate', () => {
  for (let z = -278; z >= -432; z -= 4) // paved apron takes the last stretch
    assert.equal(surfaceAt({ x: 1000, z }), 'dirt', 'track z=' + z);
  assert.equal(surfaceAt({ x: 1000, z: -260 }), 'asphalt');
});

test('F124 hangar, office, tower and fence are solid; door and gates stay open', () => {
  assert.equal(insideCoastGuardSolid({ x: 988.2, z: -483 }, 0), true, 'hangar west wall');
  assert.equal(insideCoastGuardSolid({ x: 1000, z: -483 }, 0), false, 'hangar interior');
  assert.equal(insideCoastGuardSolid({ x: 1011.8, z: -483 }, 0), false, 'hangar door gap');
  assert.equal(insideCoastGuardSolid({ x: 1011.8, z: -488 }, 0), true, 'hangar east wall');
  assert.equal(insideCoastGuardSolid({ x: 1021, z: -462 }, 0), true, 'office');
  assert.equal(insideCoastGuardSolid(COAST_GUARD.tower, 0), true, 'tower cab');
  assert.equal(insideCoastGuardSolid({ x: 990, z: -450 }, 0), true, 'south fence');
  assert.equal(insideCoastGuardSolid({ x: 1000, z: -450 }, 0), false, 'south gate');
  assert.equal(insideCoastGuardSolid({ x: 1022, z: -498 }, 0), false, 'pier gap');
  assert.equal(isInsideBuildingSolid({ x: 1021, z: -462 }, 0), true, 'bubble solid');
  const tile = buildIslandMesh({ min: { x: 980, z: -500 }, max: { x: 1060, z: -440 } });
  assert.ok(tile.collider.vertices.some((n, i) => i % 3 === 1 && n > 9),
    'tower collider height');
});

test('F124 patrol boat berths in water beside a timber boarding point', () => {
  assert.equal(surfaceAt(PATROL_BOAT.berth), 'water');
  assert.equal(surfaceAt(PATROL_BOAT.boarding), 'wood');
  assert.equal(canDockBoat(PATROL_BOAT.berth, Math.PI,
    { vx: 0, vz: 0, yawRate: 0 }, PATROL_BOAT.berth), true);
  assert.equal(insideCoastGuardSolid(PATROL_BOAT.boarding, .2), false);
});

test('F124 pad accepts a helicopter landing', () => {
  const height = helicopterLandingHeight(COAST_GUARD.pad.x, COAST_GUARD.pad.z, 0,
    () => 0);
  assert.notEqual(height, null);
});

test('F124 trespass is a one-star offense with dispatch and decay', () => {
  const wanted = createWanted();
  wanted.report('trespass', { x: 1018, y: 1, z: -474 });
  assert.equal(wanted.snapshot().stars, 1);
  assert.equal(wanted.snapshot().reason, 'trespass');
  for (let i = 0; i < 60 * 80; i++) wanted.step(1 / 60, null, false);
  assert.equal(wanted.snapshot().stars, 0);
});

test('F124 apron stays free of planted vegetation', () => {
  const plants = createVegetationPlanner('island-v1')(COAST_GUARD.bounds);
  for (const plant of plants) {
    const cx = (plant.clearance.min.x + plant.clearance.max.x) / 2;
    const cz = (plant.clearance.min.z + plant.clearance.max.z) / 2;
    assert.equal(insideCoastGuardGrounds({ x: cx, z: cz }), false,
      plant.id + ' inside grounds');
  }
});

test('F124 beacon pulses at night, pad lights steady, both dark by day', () => {
  const day = coastGuardState(10, 0, 'high', COAST_GUARD.center);
  assert.equal(day.visible, true);
  assert.equal(day.beacon, 0);
  assert.equal(day.padLights, 0);
  const night = coastGuardState(0.4, 1, 'high', COAST_GUARD.center);
  assert.ok(night.beacon > .9, 'beacon peak ' + night.beacon);
  assert.equal(night.padLights, 1);
  assert.equal(coastGuardState(0, 1, 'low', COAST_GUARD.center).glow, false);
  assert.equal(coastGuardState(0, 1, 'high',
    { x: COAST_GUARD.center.x + 400, z: COAST_GUARD.center.z }).visible, false);
  const group = new Group();
  const art = createCoastGuardArt(group);
  art.update(3, 1, 'balanced', COAST_GUARD.center);
  group.traverse(object => assert.notEqual(object.isLight, true));
  assert.equal(art.snapshot().visible, true);
  art.dispose();
  assert.equal(group.children.length, 0);
});

test('F124 crew guards the gate around the clock, fuller by day', () => {
  const site = FIXED_AMBIENT_SITES.find(entry => entry.id === 'coast-guard-crew');
  assert.ok(site);
  assert.equal(site.sample(0, { phase: 'day' }).length, 3);
  assert.equal(site.sample(0, { phase: 'night' }).length, 1);
  assert.equal(site.sample(0, { phase: 'day', raining: true }).length, 2);
  for (let n = 0; n < 240; n++)
    for (const actor of site.sample(n / 10, { phase: 'day' })) {
      assert.equal(insideCoastGuardSolid(actor.pose, .18), false, actor.id);
      assert.equal(surfaceAt(actor.pose), 'concrete', actor.id);
    }
});

test('F124 visitor parking with car bays and ambulance bay sits outside the fence', () => {
  const { parking, carBays, ambulanceBay } = COAST_GUARD;
  assert.equal(parking.n, COAST_GUARD.fence.s,
    'lot paving meets the fence line, no grass strip to the main apron');
  // Driveway paving runs unbroken from the lot through the gate
  // into the station apron: one connected paved ground.
  for (let z = -453; z <= -436; z += 1)
    assert.equal(surfaceAt({ x: 1000, z }), 'concrete', 'connected paving z=' + z);
  assert.equal(surfaceAt({ x: 1020, z: parking.n + .2 }), 'concrete', 'lot north edge');
  assert.equal(surfaceAt({ x: 1020, z: parking.n - .2 }), 'concrete', 'apron south edge');
  // Bay paint must sit above the .032 pavement render height or it
  // sinks under the apron and vanishes (owner correction).
  const paint = COAST_GUARD.surfaces.filter(surface => surface.shade === 'line'
    && surface.polygon.every(q => q.z > COAST_GUARD.fence.s));
  assert.ok(paint.length >= carBays.length * 3 + 4, 'bay outlines painted: ' + paint.length);
  for (const line of paint)
    assert.ok(line.y > .032, 'paint above pavement height');
  assert.equal(surfaceAt({ x: 1018, z: -438 }), 'concrete', 'lot surface');
  assert.equal(surfaceAt({ x: ambulanceBay.x, z: ambulanceBay.z }), 'concrete');
  for (const bay of carBays) {
    assert.equal(insideCoastGuardGrounds(bay), false, 'bay outside restricted grounds');
    assert.ok(bay.x - bay.w / 2 >= parking.l && bay.x + bay.w / 2 <= parking.r);
  }
  assert.equal(insideCoastGuardGrounds(ambulanceBay), false);
  assert.ok(ambulanceBay.w > carBays[0].w, 'ambulance bay wider');
  // Driveway lane from gate to lot stays clear of parked solids.
  for (let z = -449; z <= -436; z += 2)
    assert.equal(insideCoastGuardSolid({ x: 1000, z }, .3), false, 'driveway z=' + z);
  // Parked staff cars and the standby ambulance are solid placements.
  assert.equal(COAST_GUARD_PLACEMENTS.length, 4);
  const plan = createSceneryPlan('island-v1');
  for (const placement of COAST_GUARD_PLACEMENTS) {
    assert.ok(plan.placements.some(entry => entry.id === placement.id), placement.id);
    const [x, , z] = placement.position;
    assert.equal(insideCoastGuardSolid({ x, z }, 0), true, placement.id + ' solid');
    assert.equal(insideCoastGuardGrounds({ x, z }), false, placement.id + ' outside fence');
  }
  const ambulance = COAST_GUARD_PLACEMENTS.find(entry => entry.id.endsWith('ambulance'));
  assert.equal(ambulance.model, 'ambulance-van-29919a');
  assert.equal(ambulance.yaw, 0, 'ambulance nose-out for a fast exit');
});

test('F124 rescue ship moors west of the pier, patrol boat stays east', () => {
  const { ship, pier } = COAST_GUARD;
  assert.ok(ship.x + ship.halfW < pier.l, 'ship west of pier');
  assert.ok(PATROL_BOAT.berth.x > pier.r, 'patrol boat east of pier');
  assert.equal(surfaceAt({ x: ship.x - ship.halfW - 2, z: ship.z }), 'water');
  // Whole hull afloat, nothing stranded on the beach: stern clears
  // the shoreline and every hull corner/end sits in water.
  assert.ok(ship.z + ship.halfL < eastNorthShore(ship.x) - 3,
    'stern clear of the shore');
  for (const dx of [-ship.halfW, 0, ship.halfW])
    for (const dz of [-ship.halfL + .5, 0, ship.halfL - .5])
      assert.equal(surfaceAt({ x: ship.x + dx, z: ship.z + dz }), 'water',
        'hull in water dx=' + dx + ' dz=' + dz);
  assert.ok(pier.n < ship.z - ship.halfL, 'pier reaches past the bow');
  assert.equal(insideCoastGuardSolid({ x: ship.x, z: ship.z }, 0), true, 'hull solid');
  assert.equal(insideCoastGuardGrounds({ x: ship.x, z: ship.z }), true,
    'ship inside restricted grounds');
  assert.equal(insideCoastGuardSolid(COAST_GUARD.boarding, .2), false,
    'patrol boarding still clear');
});

test('rescue ship deck and hangar roof face up; hangar roof is cutaway-slotted', async () => {
  const { catalogTileArtForTests } = await import('../src/world/catalog-tile-art.ts');
  const normalY = ([a, b, c]) => {
    const u = b.map((v, i) => v - a[i]), v = c.map((x, i) => x - a[i]);
    return u[2] * v[0] - u[0] * v[2];
  };
  // Ship deck (world y around 1.5 at the mooring) must not be culled.
  const ship = catalogTileArtForTests(
    { min: { x: 1000, z: -545 }, max: { x: 1040, z: -515 } }, 'coast-guard');
  const deck = ship.filter(f => f.verts.every(v => v[1] > 1.4 && v[1] < 1.9)
    && Math.max(...f.verts.map(v => v[1])) - Math.min(...f.verts.map(v => v[1])) < .01
    && f.verts.every(v => v[2] < -515));
  assert.ok(deck.length > 0, 'ship deck faces exist');
  assert.ok(deck.every(f => normalY(f.verts) > 0), 'ship deck faces up');
  // Hull sides below deck face outward, not into the ship.
  const hull = ship.filter(f => f.verts.every(v => v[1] < 2 && v[2] < -515)
    && Math.abs(normalY(f.verts)) < .01);
  assert.ok(hull.length > 0, 'ship hull side faces exist');
  for (const f of hull) {
    const [a, b, c] = f.verts;
    const u = b.map((v, i) => v - a[i]), v = c.map((x, i) => x - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[0] * v[1] - u[1] * v[0]];
    const cen = [0, 2].map(k => (a[k] + b[k] + c[k]) / 3);
    assert.ok(n[0] * (cen[0] - 1016.614) + n[1] * (cen[1] + 531.5) > 0,
      'ship hull faces outward');
  }
  // Hangar roof faces ride the cutaway slot and face up on both slopes.
  const hangar = catalogTileArtForTests(
    { min: { x: 980, z: -500 }, max: { x: 1020, z: -465 } }, 'coast-guard');
  const roof = hangar.filter(f => f.slot === 'skyline-upper:coast-guard-hangar');
  assert.ok(roof.length >= 8, `hangar roof faces slotted: ${roof.length}`);
  const slopes = roof.filter(f => Math.min(...f.verts.map(v => v[1])) >= 7);
  assert.ok(slopes.some(f => normalY(f.verts) > 0) && slopes.every(f => normalY(f.verts) >= 0),
    'both hangar roof slopes face up');
});
