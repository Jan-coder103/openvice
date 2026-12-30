import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';
import { createAssetRegistry } from '../src/assets/index.ts';
import { DISTRICT_BUILDINGS, DOCK, ISLAND_BOUNDS, ISLAND_PLACEMENT_GRID_SIZE, isVegetationFootprintClear, sampleIsland } from '../src/world/island.ts';
import { createVegetationPlanner, getPlantTrunks, VEGETATION_MODELS } from '../src/world/vegetation.ts';

const manifest = JSON.parse(readFileSync(new URL('../public/models/manifest.json', import.meta.url)));
const registry = createAssetRegistry(manifest);
const seed = 'island-v1';
const sort = entries => [...entries].sort((a, b) => a.id.localeCompare(b.id));

test('vegetation is fixed-seed, half-open tile owned, and reproducible out of order', () => {
  const plan = createVegetationPlanner(seed);
  const expected = sort(plan(ISLAND_BOUNDS));
  const size = ISLAND_PLACEMENT_GRID_SIZE;
  const tiles = [];
  for (let x = Math.floor(ISLAND_BOUNDS.min.x / size); x < Math.ceil(ISLAND_BOUNDS.max.x / size); x++) {
    for (let z = Math.floor(ISLAND_BOUNDS.min.z / size); z < Math.ceil(ISLAND_BOUNDS.max.z / size); z++) {
      tiles.push({ min: { x: x * size, z: z * size }, max: { x: (x + 1) * size, z: (z + 1) * size } });
    }
  }
  assert.deepEqual(sort(tiles.reverse().flatMap(plan)), expected);
  assert.deepEqual(sort(createVegetationPlanner(seed)(ISLAND_BOUNDS)), expected);
  assert.notDeepEqual(sort(createVegetationPlanner('alternate-seed')(ISLAND_BOUNDS)), expected);
  assert.equal(new Set(expected.map(plant => plant.id)).size, expected.length);
  assert(expected.some(plant => plant.id.startsWith('garden:')));
  assert.deepEqual(new Set(expected.map(plant => plant.model)), new Set(VEGETATION_MODELS));
});

test('registered static plant bounds fit every placement without roads, paths, or canopy crowding', () => {
  const plantings = createVegetationPlanner(seed)(ISLAND_BOUNDS);
  const radius = new Map(VEGETATION_MODELS.map(id => {
    const model = registry.getModel(id);
    assert.equal(model.category, 'vegetation');
    assert.equal(model.redistribution.status, 'approved');
    const glb = readFileSync(new URL(`../public/${model.path}`, import.meta.url));
    const document = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    assert.equal(document.textures, undefined);
    assert.equal(document.animations, undefined);
    assert.equal(document.skins, undefined);
    assert(document.nodes.every(node => !('matrix' in node || 'translation' in node || 'rotation' in node || 'scale' in node)));
    const bounds = document.meshes.flatMap(mesh => mesh.primitives.map(primitive => document.accessors[primitive.attributes.POSITION]));
    assert.equal(Math.min(...bounds.map(accessor => accessor.min[1])), 0);
    return [id, Math.max(...bounds.map(({ min, max }) => Math.hypot(
      Math.max(Math.abs(min[0]), Math.abs(max[0])), Math.max(Math.abs(min[2]), Math.abs(max[2])),
    )))];
  }));
  const overlap = (a, b) => a.min.x < b.max.x && a.max.x > b.min.x && a.min.z < b.max.z && a.max.z > b.min.z;
  for (const [i, plant] of plantings.entries()) {
    // Palm Ridge grove is authored on the hill itself, whose bounds are
    // excluded from random planting; its track clearance is pinned in
    // tests/palm-ridge.test.mjs instead. Reservoir levee palms likewise.
    if (!plant.id.startsWith('palm-ridge:') && !plant.id.startsWith('reservoir:'))
      assert(isVegetationFootprintClear(plant.clearance), plant.id);
    assert(plant.clearance.max.x - plant.origin.x > radius.get(plant.model) * plant.scale, plant.id);
    assert(!plantings.slice(i + 1).some(other => overlap(plant.clearance, other.clearance)), plant.id);
  }
  const boxAt = (x, z) => ({ min: { x: x - .25, z: z - .25 }, max: { x: x + .25, z: z + .25 } });
  assert(!isVegetationFootprintClear(boxAt(0, sampleIsland(0).spine + 6)), 'boulevard');
  assert(!isVegetationFootprintClear(boxAt(DOCK.center, DOCK.tip + 1)), 'dock');
  const marina = DISTRICT_BUILDINGS.find(plot => plot.id === 'marina');
  const entrance = marina.approach.reduce((point, corner) => ({ x: point.x + corner.x / 4, z: point.z + corner.z / 4 }), { x: 0, z: 0 });
  assert(!isVegetationFootprintClear(boxAt(entrance.x, entrance.z)), 'marina entrance');
});

test('F067 yards plant varied greenery in clear corners around houses', () => {
  const plantings = createVegetationPlanner(seed)(ISLAND_BOUNDS);
  const yards = plantings.filter(plant => /:yard(-2)?$/.test(plant.id));
  const houses = DISTRICT_BUILDINGS.filter(plot => plot.kind === 'house');
  assert.ok(yards.length >= houses.length * .85, `${yards.length} yards for ${houses.length} houses`);
  assert(yards.every(plant => plant.id.startsWith('garden:')));
  assert.equal(new Set(yards.map(plant => plant.model)).size, VEGETATION_MODELS.length,
    'yards use every approved model');
  // The per-plant clearance test above re-verifies each yard placement.
});

test('F067 denser infill adds a second garden pass without moving parking', async () => {
  const plantings = createVegetationPlanner(seed)(ISLAND_BOUNDS);
  const houses = DISTRICT_BUILDINGS.filter(plot => plot.kind === 'house');
  const extra = plantings.filter(plant => plant.id.endsWith(':2') || plant.id.endsWith(':yard-2'));
  assert.ok(extra.length >= houses.length * .9,
    `${extra.length} extra garden plants for ${houses.length} houses`);
  assert.ok(plantings.length >= 530, `${plantings.length} total plants`);
  // Appended slots must not displace the approved parking bays.
  const { createParkingPlan } = await import('../src/world/parking.ts');
  const sites = createParkingPlan(seed).sites;
  assert.deepEqual(sites.map(site => site.id),
    ['parked:1', 'parked:2', 'parked:3', 'parked:4', 'parked:6', 'parked:7', 'parked:8', 'parked:9', 'parked:10', 'parked:11']);
  const bike = sites.find(site => site.id === 'parked:11');
  assert.ok(Math.abs(bike.pose.position[0] - 316) < .1 && Math.abs(bike.pose.position[2] + 193.3) < .1,
    'sport bike bay keeps its approved place');
});

test('trunk profiles cover all catalog vegetation trees and never give bushes or grass collision', () => {
  const localOrigin = { x: 2, z: 8 };
  for (const { id } of manifest.models.filter(model => model.category === 'vegetation')) {
    const shape = getPlantTrunks({ model: id, origin: localOrigin, yaw: Math.PI / 2, scale: .75 });
    assert.equal(shape.length > 0, id.includes('-tree'), id);
    for (const cylinder of shape) {
      assert(cylinder.halfHeight > 0 && cylinder.radius > 0);
    }
  }
  const palms = createVegetationPlanner(seed)(ISLAND_BOUNDS).filter(plant => plant.model === 'palm-tree-a307da');
  for (const palm of palms) for (const trunk of getPlantTrunks(palm)) {
    assert(trunk.position.x - trunk.radius > palm.clearance.min.x);
    assert(trunk.position.x + trunk.radius < palm.clearance.max.x);
    assert(trunk.position.z - trunk.radius > palm.clearance.min.z);
    assert(trunk.position.z + trunk.radius < palm.clearance.max.z);
  }
  const [upright] = getPlantTrunks({ model: 'palm-tree-a307da', origin: localOrigin, yaw: 0, scale: 1 });
  const [turned] = getPlantTrunks({ model: 'palm-tree-a307da', origin: localOrigin, yaw: Math.PI / 2, scale: 2 });
  assert(Math.abs(turned.position.x - localOrigin.x) < 1e-10);
  assert(Math.abs(turned.position.z - localOrigin.z + 2 * (upright.position.x - localOrigin.x)) < 1e-10);
  assert.equal(turned.radius, upright.radius * 2);
});

test('one tile body owns immovable solid tree trunks that stop both a walker and a driven car', async () => {
  await initializePhysicsDependency();
  const floor = { vertices: Float32Array.of(-12, 0, -12, 12, 0, -12, 12, 0, 12, -12, 0, 12), indices: Uint32Array.of(0, 2, 1, 0, 3, 2) };
  const trunks = getPlantTrunks({ model: 'palm-tree-a307da', origin: { x: 0, z: 0 }, scale: 1, yaw: Math.PI / 2 });
  const sim = createPhysicsSimulation(1 / 60);
  try {
    let terrain = sim.createStaticTriangleMesh(floor, false, trunks);
    assert.equal(sim.getSnapshot().bodies, 1);
    assert.equal(sim.getSnapshot().colliders, 2);
    const actor = sim.createCharacter({ x: 0, y: .9, z: -2 }, { x: .28, y: .9, z: .28 });
    for (let i = 0; i < 80; i++) {
      sim.setCharacterVelocity(actor, { x: 0, z: 3 });
      sim.step();
    }
    assert(sim.getPose(actor).position.z < .15, 'walker cannot pass through the tree');
    assert(sim.getPose(actor).position.y < .92, 'walker stays on the ground');
    sim.removeBody(actor);

    const car = sim.createDrivingBody({ position: { x: 0, y: .7, z: -7 }, yaw: 0,
      halfExtents: { x: .95, y: .7, z: 2 }, mass: 1400 });
    let peakImpact = 0;
    for (let i = 0; i < 45; i++) {
      sim.setDrivingVelocity(car, { vx: 0, vz: 12, yawRate: 0 });
      sim.step();
      peakImpact = Math.max(peakImpact, sim.getDrivingImpact(car).speed);
    }
    assert(peakImpact > 5, 'trunk produces a real chassis impact');
    assert(sim.getPose(car).position.z < -1, 'car cannot pass through the tree');
    sim.removeBody(car);
    sim.step();
    const ray = [{ x: 0, y: .9, z: -2 }, { x: 0, y: .9, z: 2 }];
    assert(sim.traceSight(...ray, []), 'trunk remains after a hard impact');
    assert.equal(sim.traceCombat(...ray, undefined, true)?.prop, false, 'tree cannot be activated as an impact prop');
    sim.removeBody(terrain);
    sim.step();
    assert.equal(sim.getSnapshot().colliders, 0);
    assert.equal(sim.traceSight(...ray, []), null);
    terrain = sim.createStaticTriangleMesh(floor, false, trunks);
    sim.step();
    assert(sim.traceSight(...ray, []), 'reloading restores the collider');
    sim.removeBody(terrain);
  } finally { sim.dispose(); }
});
