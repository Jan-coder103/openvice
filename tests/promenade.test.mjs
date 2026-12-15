import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createPropRegistry } from '../src/props/index.ts';
import { getResidentPaths } from '../src/pedestrians/index.ts';
import {
  PROMENADE, buildIslandMesh, isInsideBuildingSolid, isVegetationFootprintClear,
  sampleIsland, surfaceAt,
} from '../src/world/island.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { createStreetLightSites } from '../src/world/street-lights.ts';

const assets = createAssetRegistry(JSON.parse(await readFile('public/models/manifest.json')));

test('F092 promenade bands are paved walking lines linking beach and harbor', () => {
  assert.deepEqual(PROMENADE.bands.map(band => band.id), ['oceanfront', 'harbor']);
  for (const band of PROMENADE.bands) {
    let concrete = 0, samples = 0;
    for (let x = band.lo + 2; x < band.hi - 2; x += 2) {
      samples++;
      if (surfaceAt({ x, z: band.center(x) }) === 'concrete') concrete++;
    }
    // The harbor centerline briefly crosses the outer-north carriageway
    // paint near the pier; everywhere else the band owns the surface.
    assert.ok(concrete >= samples - 1, `${band.id} concrete ${concrete}/${samples}`);
  }
  for (const spur of PROMENADE.spurs) {
    const mid = spur[1];
    assert.equal(surfaceAt(mid), 'concrete', 'spur midpoint paved');
  }
  // Beach, fishing and pier surfaces keep their authored kinds.
  assert.equal(surfaceAt({ x: 279, z: sampleIsland(279).ocean - .95 }), 'sand');
  assert.equal(surfaceAt({ x: 310.6, z: -237.24 }), 'wood');
  assert.equal(isVegetationFootprintClear({
    min: { x: 299, z: PROMENADE.bands[0].center(300) - 1 },
    max: { x: 301, z: PROMENADE.bands[0].center(300) + 1 },
  }), false, 'planting stays off the promenade');
});

test('F092 residents stroll both promenade bands', () => {
  const paths = getResidentPaths();
  const near = (x, z) => paths.some(path =>
    path.points.some(point => Math.hypot(point.x - x, point.z - z) < 3));
  assert.ok(near(300, PROMENADE.bands[0].center(300)), 'oceanfront resident path');
  assert.ok(near(305, PROMENADE.bands[1].center(305)), 'harbor resident path');
});

test('F092 furniture, lamps and railing keep clear boundaries', () => {
  const plan = createSceneryPlan('island-v1');
  const benches = plan.placements.filter(p => p.id.startsWith('promenade:') && p.id.includes('bench'));
  const signs = plan.placements.filter(p => p.id.startsWith('promenade:sign'));
  assert.ok(benches.length >= 7, `benches ${benches.length}`);
  assert.equal(signs.length, 3);
  for (const item of PROMENADE.furniture) {
    assert.equal(surfaceAt(item.position), 'concrete', item.id);
    assert.equal(isInsideBuildingSolid(item.position, .3), false, item.id);
  }
  const lamps = createStreetLightSites(id => createPropRegistry(assets).get(id))
    .filter(site => site.road === 'promenade');
  assert.ok(lamps.length >= 5, `promenade lamps ${lamps.length}`);
  assert.ok(lamps.every(site => site.definition.id === 'street-light'
    && site.definition.interaction === 'knockdown'));
  // Quay railing leaves the public-pier gap open.
  assert.ok(PROMENADE.rails.length >= 12);
  assert.ok(PROMENADE.rails.every(([a, b]) => b.x <= 310.5 || a.x >= 316.5));
  // Planters and bollards are solid island geometry in their tiles.
  const tile = { min: { x: 280, z: 0 }, max: { x: 300, z: 20 } };
  const mesh = buildIslandMesh(tile);
  assert.ok(mesh.positions.length > 0 && mesh.collider && mesh.collider.indices.length > 0);
});
