import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIslandMesh, isInsideBuildingSolid, surfaceAt, surfaceInfoAt } from '../src/world/island.ts';
import {
  insideReservoir, insideReservoirSolid, insideReservoirWater, onReservoirDam,
  RESERVOIR, RESERVOIR_PLACEMENTS, RESERVOIR_PLANTINGS, reservoirDamFactor,
  reservoirDriveSupport, reservoirHeightAt, reservoirPolar,
  reservoirUpperSupport, reservoirWaterK,
} from '../src/world/reservoir.ts';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
import { FISHING_SPOTS, fishingSpotAt } from '../src/world/fishing-spots.ts';
import { RESERVOIR_BOAT, canDockBoat } from '../src/world/boating.ts';
import { createBenchSeats } from '../src/world/bench-seats.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { originalWorldSource, isSwimmableAt } from '../src/world/world-source.ts';
import { isSwimmingShore } from '../src/world/swimming.ts';

test('F128 raised organic basin holds the lake above downstream grade', () => {
  assert.equal(RESERVOIR.waterY, 2.6);
  assert.ok(reservoirHeightAt(RESERVOIR.center) < RESERVOIR.waterY, 'bed below water');
  // Contour is irregular: radii vary by direction, never a rectangle.
  const radii = Array.from({ length: 24 }, (_, i) => {
    const theta = i * Math.PI / 12;
    const p = reservoirPolar(theta, 1);
    // Ramp notch dips to 3.23, still clear above the lake.
    assert.ok(reservoirHeightAt(p) > RESERVOIR.waterY + .5, 'crest ring');
    if (theta < 3.9 || theta > 4.5)
      assert.equal(reservoirHeightAt(reservoirPolar(theta, 1.18)), 0, 'foot at grade');
    // The water edge sits on the inner slope at the lake level.
    const edge = reservoirHeightAt(reservoirPolar(theta, reservoirWaterK(theta)));
    assert.ok(edge > RESERVOIR.waterY - .35 && edge < RESERVOIR.waterY + .45,
      'shoreline theta=' + theta.toFixed(2) + ' h=' + edge.toFixed(2));
    return Math.hypot(p.x - RESERVOIR.center.x, p.z - RESERVOIR.center.z);
  });
  assert.ok(Math.max(...radii) - Math.min(...radii) > 8, 'organic outline');
  // South dam crest stands a metre above the levee ring; downstream
  // pool and channel stay at grade, so the levels read apart.
  assert.ok(reservoirHeightAt(reservoirPolar(Math.PI / 2, .94))
    > RESERVOIR.damY - .05, 'dam crest');
  assert.ok(Math.abs(reservoirHeightAt(reservoirPolar(-Math.PI / 2, .94))
    - RESERVOIR.crestY) < .05, 'levee crest');
  assert.equal(reservoirDamFactor(Math.PI / 2), 1);
  assert.equal(reservoirDamFactor(-Math.PI / 2), 0);
  assert.equal(surfaceAt(RESERVOIR.center), 'water');
  assert.equal(surfaceInfoAt(RESERVOIR.center).y, RESERVOIR.waterY);
  assert.equal(insideReservoirWater(RESERVOIR.center), true);
  assert.equal(onReservoirDam(RESERVOIR.previewDam), true);
  // Clear of the quarry/construction west and Downtown east.
  assert.ok(RESERVOIR.bounds.min.x >= 932, 'quarry clear');
  assert.ok(RESERVOIR.bounds.max.x <= 1074, 'downtown clear');
});

test('F128 access, parking and ramp join road to crest, no grass gap', () => {
  for (let z = -143; z <= -108; z += 5)
    assert.equal(surfaceAt({ x: 990, z }), 'dirt', 'access z=' + z);
  assert.equal(surfaceAt({ x: 998, z: -167 }), 'asphalt', 'country road');
  assert.equal(surfaceAt(RESERVOIR.preview), 'dirt');
  assert.equal(insideReservoirSolid(RESERVOIR.preview, .3), false);
  // Bay paint above the gravel render height; accessible bay empty
  // and nearest the ramp; visitor cars in marked bays.
  const paint = RESERVOIR.surfaces.filter(s => s.shade === 'line');
  assert.ok(paint.length >= 18);
  assert.ok(paint.every(s => s.y >= .054));
  assert.equal(RESERVOIR.bays.length, 6);
  const accessible = RESERVOIR.bays.find(b => b.accessible);
  assert.ok(accessible);
  assert.equal(accessible.x, Math.max(...RESERVOIR.bays.map(b => b.x)));
  assert.equal(RESERVOIR_PLACEMENTS.some(p =>
    Math.abs(p.position[0] - accessible.x) < 2
    && Math.abs(p.position[2] - accessible.z) < 2), false);
  for (const placement of RESERVOIR_PLACEMENTS.filter(p => p.id.includes('visitor')))
    assert.ok(RESERVOIR.bays.some(bay =>
      Math.abs(bay.x - placement.position[0]) < .1
      && Math.abs(bay.z - placement.position[2]) < .1), placement.id);
  // Driving lane south of the bays stays clear of solids.
  for (let x = 966; x <= 994; x += 4)
    assert.equal(insideReservoirSolid({ x, z: -99 }, .3), false, 'lane x=' + x);
  // Ramp climbs monotonically at drivable grade to the crest path.
  let previous = null, maxGrade = 0;
  for (let t = 0; t <= 1.001; t += .02) {
    const point = { x: RESERVOIR.rampFoot.x
        + (RESERVOIR.rampTop.x - RESERVOIR.rampFoot.x) * Math.min(1, t),
      z: RESERVOIR.rampFoot.z
        + (RESERVOIR.rampTop.z - RESERVOIR.rampFoot.z) * Math.min(1, t) };
    const height = reservoirHeightAt(point);
    assert.equal(surfaceAt(point), 'dirt', 'ramp surface t=' + t.toFixed(2));
    if (previous) {
      maxGrade = Math.max(maxGrade, Math.abs(height - previous.height)
        / Math.hypot(point.x - previous.point.x, point.z - previous.point.z));
      assert.ok(height >= previous.height - .01, 'monotonic climb');
    }
    previous = { point, height };
  }
  assert.ok(maxGrade < .17, 'ramp grade ' + maxGrade);
  assert.equal(reservoirHeightAt(RESERVOIR.rampFoot), 0);
  assert.ok(Math.abs(reservoirHeightAt(RESERVOIR.rampTop)
    - RESERVOIR.crestY) < .05);
  // Drive support climbs gradually, never teleports up the face.
  const mid = { x: (RESERVOIR.rampFoot.x + RESERVOIR.rampTop.x) / 2,
    z: (RESERVOIR.rampFoot.z + RESERVOIR.rampTop.z) / 2 };
  assert.ok(reservoirDriveSupport(mid, reservoirHeightAt(mid)) !== null);
  assert.equal(reservoirDriveSupport(RESERVOIR.previewDam, 0), null);
  assert.ok(reservoirUpperSupport(RESERVOIR.previewDam,
    reservoirHeightAt(RESERVOIR.previewDam)) !== null);
  assert.equal(reservoirUpperSupport(RESERVOIR.previewDam, 0), null);
});

test('F128 jetty fishing, moored boat and swim shore at lake level', () => {
  const spot = FISHING_SPOTS.find(s => s.id === 'reservoir-jetty');
  assert.ok(spot);
  assert.equal(fishingSpotAt(spot.stand), spot);
  assert.equal(surfaceAt(spot.stand), 'wood');
  assert.equal(surfaceAt(spot.water), 'water');
  assert.ok(spot.waterY > RESERVOIR.waterY, 'bobber at lake level');
  assert.deepEqual(surfaceInfoAt(RESERVOIR.boatBoarding),
    { kind: 'wood', y: RESERVOIR.jetty.y });
  assert.equal(surfaceAt(RESERVOIR.boatBerth), 'water');
  assert.equal(insideReservoirWater(RESERVOIR.boatBerth), true);
  // Hull footprint floats clear of the inner slope bed.
  for (const dx of [-1.18, 1.18]) for (const dz of [-3.42, 3.42])
    assert.ok(reservoirHeightAt({ x: RESERVOIR.boatBerth.x + dx,
      z: RESERVOIR.boatBerth.z + dz }) < RESERVOIR.waterY - .3,
      'bed below hull');
  assert.equal(RESERVOIR_BOAT.berth.y, RESERVOIR.waterY - .32);
  assert.equal(RESERVOIR_BOAT.seatY, RESERVOIR.waterY + .92);
  assert.equal(canDockBoat(RESERVOIR.boatBerth, Math.PI,
    { vx: 0, vz: 0, yawRate: 0 }, RESERVOIR.boatBerth), true);
  // Sand swim shore on the north inner slope, riprap at the dam.
  assert.equal(surfaceAt(reservoirPolar(-2.0, .86)), 'sand');
  assert.equal(surfaceAt(reservoirPolar(Math.PI / 2, .86)), 'dirt');
  assert.equal(surfaceAt(reservoirPolar(-2.0, .94)), 'dirt');
  // Spillway pool and channel stay downstream at grade.
  assert.equal(surfaceAt(RESERVOIR.poolCenter), 'sand');
  assert.equal(surfaceAt({ x: 1032, z: 40 }), 'dirt');
  assert.deepEqual(surfaceInfoAt(RESERVOIR.bridge),
    { kind: 'wood', y: RESERVOIR.bridge.y });
  assert.equal(isInsideBuildingSolid(RESERVOIR.bridge, .3), false);
});

test('F128 shell, benches and levee palms are grounded', () => {
  const tile = buildIslandMesh({ min: { x: 932, z: -160 }, max: { x: 1074, z: 84 } });
  let maxY = 0;
  for (let i = 1; i < tile.positions.length; i += 3)
    maxY = Math.max(maxY, tile.positions[i]);
  assert.ok(maxY > 8, 'lamp height ' + maxY);
  assert.ok(tile.collider.vertices.some((n, i) => i % 3 === 1 && n > 4),
    'dam collider height');
  assert.ok(tile.vehicleBarrier.vertices.length > 0, 'lake vehicle barrier');
  const seats = createBenchSeats(createSceneryPlan('island-v1').placements)
    .filter(seat => seat.id.startsWith('reservoir:'));
  assert.equal(seats.length, 3);
  assert.ok(seats.every(seat => seat.y >= RESERVOIR.jetty.y));
  for (const planting of RESERVOIR_PLANTINGS) {
    assert.equal(planting.height, reservoirHeightAt(planting.origin),
      planting.id);
    assert.equal(insideReservoirWater(planting.origin), false, planting.id);
    assert.equal(onReservoirDam(planting.origin), false, planting.id);
  }
  assert.ok(RESERVOIR_PLANTINGS.filter(p => p.model === 'palm-tree-a307da').length >= 6);
  assert.equal(insideReservoir(RESERVOIR.center), true);
});

test('F128 cast: day three, rain and night one angler', () => {
  const site = FIXED_AMBIENT_SITES.find(s => s.id === 'heron-reservoir');
  assert.ok(site);
  const day = site.sample(10, { phase: 'day' });
  assert.equal(day.length, 3);
  assert.equal(site.sample(10, { phase: 'day', raining: true }).length, 1);
  assert.equal(site.sample(10, { phase: 'night' }).length, 1);
  for (const actor of day) {
    assert.ok(['wood', 'dirt'].includes(surfaceAt(actor.pose)), actor.id);
    assert.equal(insideReservoirSolid(actor.pose, .18), false, actor.id);
    assert.ok(actor.pose.footY >= RESERVOIR.jetty.y, actor.id);
  }
});

test('F141 follow-up: reservoir catalog supplies every exported face and preserves support', async () => {
  const {createHash} = await import('node:crypto');
  const {readFileSync} = await import('node:fs');
  const {catalogTileArtForTests} = await import('../src/world/catalog-tile-art.ts');
  const {emitReservoir} = await import('../src/world/reservoir.ts');
  const {buildIslandMesh} = await import('../src/world/island.ts');
  const faces = catalogTileArtForTests({min:{x:900,z:-180},max:{x:1100,z:100}},'reservoir');
  assert.equal(faces.length,5380);
  // Derived from F128 source at 59707162d after local Float32 export,
  // preserving original vertex/face order within each finish batch.
  const hash = value => createHash('sha256').update(value).digest('hex');
  assert.equal(hash(JSON.stringify(faces)), 'aaf28a71da4c5cc156de148257c8b8436f89722da9f92a1ba6f50c4b7bbb2604');
  let terrain=0, collision=0;
  emitReservoir(()=>terrain++,()=>collision++);
  assert.equal(terrain,6054);
  assert.equal(collision,4236);
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/f141-reservoir-collider-golden.json',import.meta.url),'utf8'));
  assert.equal(fixture.length,24);
  const bufferHash = array => hash(Buffer.from(array?.buffer ?? new ArrayBuffer(0)));
  for (const sample of fixture) {
    const data = buildIslandMesh(sample.bounds);
    assert.equal(bufferHash(data.collider?.vertices),sample.vertices);
    assert.equal(bufferHash(data.collider?.indices),sample.indices);
    assert.equal(bufferHash(data.vehicleBarrier?.vertices),sample.vehicleVertices);
    assert.equal(bufferHash(data.vehicleBarrier?.indices),sample.vehicleIndices);
  }
});

test('F147 reservoir volume: flat ring dry, north shore entry, jetty deck', () => {
  const world = originalWorldSource(6);
  // Flat shore ring (bed above lake level): classification water, no volume.
  const ring = reservoirPolar(-2, .82);
  assert.ok(reservoirHeightAt(ring) > RESERVOIR.waterY);
  assert.equal(world.waterAt(ring), null);
  assert.equal(isSwimmableAt(world, ring,
    reservoirHeightAt(ring) + .9, reservoirHeightAt(ring)), false);
  // Walking the north sand shore down the inner slope: dry while the
  // bed is above the level, swimming once the bed drops below it.
  let entered = null;
  for (let k = .88; k >= .74; k -= .01) {
    const point = reservoirPolar(-2, k), bedY = reservoirHeightAt(point);
    const swimmable = isSwimmableAt(world, point, bedY + .9, bedY);
    if (bedY > RESERVOIR.waterY)
      assert.equal(swimmable, false, 'dry slope k=' + k.toFixed(2));
    if (swimmable && entered === null) entered = k;
  }
  assert.ok(entered !== null, 'shore entry reaches swimming');
  assert.equal(isSwimmingShore(reservoirPolar(-2, .86)), true, 'sand exit shore');
  // Jetty: root over the crest dry, deck over water standing, swim under.
  assert.equal(world.waterAt({ x: 1000, z: -70 }), null, 'jetty root');
  const jetty = { x: 1000, z: -60 };
  assert.equal(world.waterAt(jetty).level, RESERVOIR.waterY);
  assert.equal(isSwimmableAt(world, jetty,
    RESERVOIR.jetty.y + .9, RESERVOIR.jetty.y), false, 'standing on jetty');
  assert.equal(isSwimmableAt(world, jetty,
    RESERVOIR.waterY + .48, RESERVOIR.waterY - .42), true, 'under jetty');
  // Footbridge and stilling pool never report the reservoir level.
  assert.equal(world.waterAt(RESERVOIR.bridge), null);
  assert.equal(world.waterLevelAt(RESERVOIR.bridge), 0);
  assert.equal(world.waterAt(RESERVOIR.poolCenter), null);
});
