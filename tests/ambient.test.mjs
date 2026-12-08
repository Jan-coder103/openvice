import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createAmbientSelector, createAmbientSites, MAX_AMBIENT_DETAILS } from '../src/world/ambient.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';
import { surfaceAt } from '../src/world/island.ts';

const seed = 'island-v1';
const make = key => createAmbientSites(key, createSceneryPlan(key).placements, createVegetationPlanner(key));

test('ambient sites are seeded, footprint-safe, and use only verified small props', async () => {
  const registry = createAssetRegistry(JSON.parse(await readFile(new URL('../public/models/manifest.json', import.meta.url))));
  const sites = make(seed);
  assert.deepEqual(make(seed), sites);
  assert.notDeepEqual(make('different-island'), sites);
  assert.equal(new Set(sites.map(p => p.id)).size, sites.length);
  assert.deepEqual(new Set(sites.map(p => p.model)), new Set(['bottle-ca0f79', 'coffee-cup-90be67']));
  for (const site of sites) {
    const record = registry.getModel(site.model);
    assert.equal(record.category, 'props/small');
    assert.equal(record.redistribution.status, 'approved');
    assert(site.optional);
    const { min, max } = site.bounds;
    for (const x of [min.x, max.x]) for (const z of [min.z, max.z]) {
      assert(['grass', 'concrete', 'sand'].includes(surfaceAt({ x, z })));
    }
  }
});

test('near-camera litter admissions defer at speed, unload offscreen and resume by stable ID', () => {
  const [site] = make(seed);
  const [x, , z] = site.position;
  const local = { min: { x: x - 5, z: z - 5 }, max: { x: x + 5, z: z + 5 } };
  const away = { min: { x: x + 6, z: z + 6 }, max: { x: x + 18, z: z + 18 } };
  const select = createAmbientSelector([site]);
  assert.deepEqual(select({ x, z }, local, 12, true), []);
  assert.deepEqual(select({ x, z }, local, 6, true), []);
  assert.deepEqual(select({ x, z }, local, 4, true), [site]);
  assert.deepEqual(select({ x: x + 18, z }, local, 12, true), [site]);
  assert.deepEqual(select({ x: x + 20, z }, local, 12, true), []);
  assert.deepEqual(select({ x, z }, local, 0, true), [site]);
  assert.deepEqual(select({ x, z }, away, 12, true), []);
  assert.deepEqual(select({ x, z }, local, 6, true), []);
  assert.deepEqual(select({ x, z }, local, 4, true), [site]);
  assert.deepEqual(select({ x, z }, local, 0, false), []);
  const packed = createAmbientSelector(Array.from({ length: 20 }, (_, i) => ({ ...site, id: `test-${i}` })));
  assert.equal(packed({ x, z }, local, 0, true).length, MAX_AMBIENT_DETAILS);
});
