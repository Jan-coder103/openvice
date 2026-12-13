import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createPropRegistry } from '../src/props/index.ts';
import { createStreetLightSites } from '../src/world/street-lights.ts';
import { isInsideBuildingSolid, surfaceAt } from '../src/world/island.ts';

const assets = createAssetRegistry(JSON.parse(await readFile('public/models/manifest.json')));
const sites = createStreetLightSites(id => createPropRegistry(assets).get(id));

test('F078 street lights are knockdown props, dense on the boulevard, sparse locally', () => {
  const boulevard = sites.filter(site => site.road === 'boulevard');
  const local = sites.filter(site => site.road === 'local');
  assert.ok(boulevard.length >= 50, `boulevard lamps ${boulevard.length}`);
  assert.ok(local.length >= 30 && local.length < boulevard.length, `local lamps ${local.length}`);
  assert.ok(sites.every(site => site.definition.id === 'street-light'
    && site.definition.interaction === 'knockdown'));
  assert.equal(new Set(sites.map(site => site.id)).size, sites.length);
});

test('F078 street lights sit off the carriageway and clear of buildings', () => {
  for (const site of sites) {
    const surface = surfaceAt(site.position);
    assert.ok(surface !== 'asphalt' && surface !== 'water', `${site.id} on ${surface}`);
    assert.equal(isInsideBuildingSolid(site.position, .6), false, site.id);
  }
  for (const a of sites) for (const b of sites) {
    if (a === b) continue;
    assert.ok(Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) >= 17,
      `${a.id} too close to ${b.id}`);
  }
});
