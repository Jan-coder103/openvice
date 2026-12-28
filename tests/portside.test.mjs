import { catalogTileArtForTests } from '../src/world/catalog-tile-art.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
import { BREAKDOWN_SITES } from '../src/world/breakdown-sites.ts';
import { ISLAND_DELIVERIES } from '../src/world/deliveries.ts';
import { GOLDEN_PALMS } from '../src/gameplay/golden-palms.ts';
import { buildIslandMesh, DISTRICT_BUILDINGS, isInsideBuildingSolid,
  isVegetationFootprintClear, sampleLocalRoads, surfaceAt } from '../src/world/island.ts';
import { createParkingPlan } from '../src/world/parking.ts';
import { emitPortside, insidePortsideSolid, PORTSIDE,
  PORTSIDE_PLACEMENTS } from '../src/world/portside.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';

const intersects = (a, b) => a.min.x < b.max.x && a.max.x > b.min.x
  && a.min.z < b.max.z && a.max.z > b.min.z;

test('F121 Portside Works sits on the empty harbor block clear of neighbours', () => {
  // No district plot under the yard; the cafe palm and breakdown verge
  // stay outside the fence, and no parked car claims the lot.
  assert.ok(!DISTRICT_BUILDINGS.some(plot => intersects(plot.bounds, PORTSIDE.bounds)));
  const palm = GOLDEN_PALMS.find(entry => entry.id === 'cafe');
  assert.ok(palm.x < PORTSIDE.bounds.min.x, 'cafe palm west of the fence');
  for (const site of BREAKDOWN_SITES)
    assert.ok(!insidePortsideSolid(site.position, .5), `breakdown ${site.id} clear`);
  for (const plan of [createParkingPlan('island-v1'), createParkingPlan('island-v1', true)])
    for (const site of [...plan.sites, ...plan.overnight])
      assert.ok(!intersects(site.bounds, PORTSIDE.bounds), `parking ${site.id} clear`);
  // North fence south of the north-road sidewalk, south fence north of
  // the boulevard sidewalk; the truck drive reaches the road.
  assert.ok(PORTSIDE.bounds.min.z > sampleLocalRoads(274)[1], 'south of north road');
  assert.equal(surfaceAt(PORTSIDE.gate), 'asphalt');
  assert.equal(surfaceAt({ x: 263.5, z: -181 }), 'asphalt', 'gate apron');
  assert.equal(surfaceAt(PORTSIDE.footGate), 'concrete');
  assert.equal(surfaceAt(PORTSIDE.preview), 'concrete', 'foot path to boulevard');
  assert.equal(surfaceAt(PORTSIDE.dock), 'concrete');
  assert.equal(surfaceAt(PORTSIDE.office), 'concrete');
});

test('F121 halls, tanks and fence are solid; gates, yard and interior stay clear', () => {
  assert.ok(isInsideBuildingSolid({ x: 288, z: -168 }, 0), 'factory block');
  assert.ok(isInsideBuildingSolid({ x: 284.8, z: -152.6 }, 0), 'tank');
  assert.ok(isInsideBuildingSolid({ x: 295, z: -175.3 }, 0), 'chimney');
  assert.ok(isInsideBuildingSolid({ x: 275.5, z: -142.1 }, 0), 'boxcar');
  assert.ok(insidePortsideSolid({ x: 274, z: -140.1 }, 0), 'south fence');
  assert.ok(insidePortsideSolid({ x: 252.6, z: -164 }, 0), 'warehouse west wall');
  assert.ok(insidePortsideSolid({ x: 258, z: -170.2 }, 0), 'rack row');
  for (const point of [PORTSIDE.gate, PORTSIDE.footGate, PORTSIDE.warehouseDoor,
    PORTSIDE.dock, PORTSIDE.office, PORTSIDE.preview,
    { x: 262.25, z: -163.5 }, { x: 268.5, z: -159 }, { x: 274, z: -152 },
    { x: 276, z: -174.2 }, { x: 257.5, z: -142.1 }])
    assert.ok(!insidePortsideSolid(point, .35), `clear ${JSON.stringify(point)}`);
  // The truck drive stays open for a van: in through the gate, east
  // along the north lane, then south down the corridor to the yard.
  for (let z = -181; z <= -174.2; z += .5)
    assert.ok(!insidePortsideSolid({ x: 263.5, z }, 1.1), `drive z=${z}`);
  for (let x = 263.5; x <= 273.85; x += .5)
    assert.ok(!insidePortsideSolid({ x, z: -172.6 }, .95), `north lane x=${x}`);
  for (let z = -172.6; z <= -150; z += .5)
    assert.ok(!insidePortsideSolid({ x: 273.85, z }, .95), `corridor z=${z}`);
  // The warehouse aisle loop never crosses a rack or the office walls.
  for (let x = 258.5; x <= 266.2; x += .5) {
    assert.ok(!insidePortsideSolid({ x, z: -162.8 }, .3), `aisle north x=${x}`);
    assert.ok(!insidePortsideSolid({ x, z: -159.8 }, .3), `aisle south x=${x}`);
  }
});

test('F121 authored surfaces block vegetation and the yard models stream', () => {
  assert.equal(isVegetationFootprintClear(
    { min: { x: PORTSIDE.center.x - 2, z: PORTSIDE.center.z - 2 },
      max: { x: PORTSIDE.center.x + 2, z: PORTSIDE.center.z + 2 } }), false);
  const plants = createVegetationPlanner('island-v1')(
    { min: { x: 240, z: -190 }, max: { x: 310, z: -125 } });
  assert.ok(!plants.some(plant => intersects(plant.clearance, PORTSIDE.bounds)));
  const placements = createSceneryPlan('island-v1').placements
    .filter(placement => placement.id.startsWith('portside:'));
  assert.deepEqual(placements.map(p => p.id).sort(),
    PORTSIDE_PLACEMENTS.map(p => p.id).sort());
  for (const placement of placements)
    assert.ok(intersects(placement.bounds, PORTSIDE.bounds), placement.id);
});

test('F121 tiles clip the district and the warehouse roof is a cutaway part', () => {
  let detailed = 0, roof = 0;
  for (let x = 220; x < 320; x += 20) for (let z = -200; z < -100; z += 20) {
    const bounds = { min: { x, z }, max: { x: x + 20, z: z + 20 } };
    const { positions, colors, finish, collider, skylineUpper } = buildIslandMesh(bounds);
    assert.equal(colors.length, positions.length);
    assert.equal(finish.length, positions.length / 3);
    for (const xyz of [positions, collider?.vertices ?? []])
      for (let i = 0; i < xyz.length; i += 3) {
        assert.ok(xyz[i] >= bounds.min.x && xyz[i] <= bounds.max.x);
        assert.ok(xyz[i + 2] >= bounds.min.z && xyz[i + 2] <= bounds.max.z);
      }
    if (positions.some((value, i) => i % 3 === 1 && value > 18)) detailed++;
    roof += (skylineUpper ?? []).filter(part => part.id === 'portside-warehouse')
      .reduce((sum, part) => sum + part.positions.length, 0);
  }
  assert.ok(detailed >= 1, 'east chimney present');
  assert.ok(roof > 0, 'warehouse roof in the cutaway slot');
  let triangles = 0;
  emitPortside(() => triangles++);
  triangles+=catalogTileArtForTests(PORTSIDE.bounds,'portside').length;
  assert.ok(triangles > 8000 && triangles < 22000, `district triangles ${triangles}`);
});

test('F121 worker cast staffs the yard by day and thins out at night', () => {
  const site = FIXED_AMBIENT_SITES.find(entry => entry.id === 'portside-works');
  assert.ok(site);
  const day = site.sample(12, { phase: 'day' });
  assert.deepEqual(day.map(actor => actor.id).sort(), [
    'portside-works:dock-hand', 'portside-works:factory-hand',
    'portside-works:guard', 'portside-works:office-clerk',
    'portside-works:picker', 'portside-works:yard-walker',
  ]);
  assert.deepEqual(site.sample(12, { phase: 'night' }).map(actor => actor.id).sort(),
    ['portside-works:guard', 'portside-works:yard-walker']);
  assert.ok(site.sample(12, { phase: 'dusk' }).length === 4);
  for (const phase of ['day', 'dusk', 'night'])
    for (let t = 0; t < 90; t += .5)
      for (const actor of site.sample(t, { phase }))
        assert.ok(!insidePortsideSolid(actor.pose, .3),
          `${actor.id} ${phase} t=${t} clear of solids`);
});

test('F121 dock and office join the F087 delivery rotation', () => {
  const portside = ISLAND_DELIVERIES.filter(route => route.id.startsWith('portside-'));
  assert.deepEqual(portside.map(route => route.id),
    ['portside-crates', 'portside-office']);
  for (const route of portside) {
    assert.equal(surfaceAt(route.dropoff), 'concrete', route.id);
    assert.ok(!insidePortsideSolid(route.dropoff, .35), route.id);
    assert.ok(route.reward >= 50 && route.reward <= 120, `${route.id} $${route.reward}`);
  }
});
