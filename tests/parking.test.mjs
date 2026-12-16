import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Box3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildIslandMesh, isVegetationFootprintClear, ISLAND_PLACEMENT_GRID_SIZE, surfaceAt } from '../src/world/island.ts';
import { createParkingPlan } from '../src/world/parking.ts';
import { createAssetRegistry } from '../src/assets/index.ts';

const seed = 'island-v1';
test('parked sites are stable, separated, linked to sidewalks and owned by one collision tile', () => {
  const plan = createParkingPlan(seed);
  assert.deepEqual(plan.sites, createParkingPlan(seed).sites);
  assert(plan.sites.length >= 6 && plan.sites.length <= 10);
  assert.equal(new Set(plan.sites.map(p => p.id)).size, plan.sites.length);
  for (const [i, site] of plan.sites.entries()) {
    assert.equal(surfaceAt(site.approach), 'concrete');
    assert(isVegetationFootprintClear(site.bounds));
    for (const other of plan.sites.slice(i + 1)) {
      const a = site.bounds, b = other.bounds;
      assert(a.max.x <= b.min.x || a.min.x >= b.max.x || a.max.z <= b.min.z || a.min.z >= b.max.z);
    }
    const size = ISLAND_PLACEMENT_GRID_SIZE;
    const min = { x: Math.floor(site.bounds.min.x / size) * size, z: Math.floor(site.bounds.min.z / size) * size };
    const tile = { min, max: { x:min.x+size, z:min.z+size } };
    assert(site.bounds.max.x < tile.max.x && site.bounds.max.z < tile.max.z);
    const bare = buildIslandMesh(tile);
    const withParking = buildIslandMesh(tile, 'tile', undefined, plan.inTile(tile));
    assert(withParking.collider.indices.length > bare.collider.indices.length);
    assert(withParking.fallbacks.some(part => part.id === site.id && part.positions.length === 90));
  }
});

test('each approved parking model fits the bounded collider envelope and remains grounded', async () => {
  const registry = createAssetRegistry(JSON.parse(await readFile(new URL('../public/models/manifest.json', import.meta.url))));
  const definitions = new Map(createParkingPlan(seed).sites.map(p => [p.definition.id,p.definition]));
  assert.equal(definitions.size, 4);
  for (const car of definitions.values()) {
    const record = registry.getModel(car.model);
    assert.equal(record.category, 'vehicles/land');
    const data = await readFile(new URL(`../public/${record.path}`, import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '');
    const size = new Box3().setFromObject(scene, true);
    assert(Math.abs(size.min.y) < .02);
    assert(size.min.x >= -car.size[0]/2-.01 && size.max.x <= car.size[0]/2+.01);
    assert(size.min.z >= -car.size[2]/2-.01 && size.max.z <= car.size[2]/2+.01);
    assert(size.max.y <= car.size[1]+.01);
  }
});
