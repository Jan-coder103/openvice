import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAssetRegistry } from '../src/assets/index.ts';
import { DISTRICT_BUILDINGS, DOCK, ISLAND_BOUNDS, ISLAND_TILE_SIZE, isVegetationFootprintClear, sampleIsland } from '../src/world/island.ts';
import { createVegetationPlanner, VEGETATION_MODELS } from '../src/world/vegetation.ts';

const registry = createAssetRegistry(JSON.parse(readFileSync(new URL('../public/models/manifest.json', import.meta.url))));
const seed = 'island-v1';
const sort = entries => [...entries].sort((a, b) => a.id.localeCompare(b.id));

test('vegetation is fixed-seed, half-open tile owned, and reproducible out of order', () => {
  const plan = createVegetationPlanner(seed);
  const expected = sort(plan(ISLAND_BOUNDS));
  const size = ISLAND_TILE_SIZE;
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
  const yards = plantings.filter(plant => plant.id.endsWith(':yard'));
  const houses = DISTRICT_BUILDINGS.filter(plot => plot.kind === 'house');
  assert.ok(yards.length >= houses.length * .85, `${yards.length} yards for ${houses.length} houses`);
  assert(yards.every(plant => plant.id.startsWith('garden:') && plant.id.endsWith(':yard')));
  assert.equal(new Set(yards.map(plant => plant.model)).size, VEGETATION_MODELS.length,
    'yards use every approved model');
  // The per-plant clearance test above re-verifies each yard placement.
});
