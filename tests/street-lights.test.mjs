import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createPropRegistry } from '../src/props/index.ts';
import { createStreetLightSites } from '../src/world/street-lights.ts';
import { PROMENADE, getTrafficLanePaths, isInsideBuildingSolid, surfaceAt } from '../src/world/island.ts';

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

test('street-light arms reach over the carriageway, walkway and square', () => {
  // The cobra-head arm runs along local +Z and its tip sits about 1.56 m
  // from the site origin; it must point across the curb, not along the
  // sidewalk (owner feedback 2026-12-17).
  const armTip = (site) => ({
    x: site.position.x + Math.sin(site.yaw) * 1.56,
    z: site.position.z + Math.cos(site.yaw) * 1.56,
  });
  const lanes = getTrafficLanePaths();
  const laneDistance = (point) => {
    let best = Infinity;
    for (const path of lanes) for (let i = 1; i < path.points.length; i++) {
      const a = path.points[i - 1], b = path.points[i];
      const dx = b.x - a.x, dz = b.z - a.z;
      const t = Math.max(0, Math.min(1,
        ((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(point.x - (a.x + dx * t), point.z - (a.z + dz * t)));
    }
    return best;
  };
  const road = sites.filter(site => site.road === 'boulevard' || site.road === 'local');
  const deltas = road.map(site => laneDistance(armTip(site)) - laneDistance(site.position));
  const reaching = deltas.filter(delta => delta < -1).length;
  assert.ok(reaching >= road.length * .95,
    `arm tips reach toward the carriageway (${reaching}/${road.length})`);
  assert.ok(deltas.reduce((sum, delta) => sum + delta, 0) / deltas.length < -1.4,
    'mean arm reach toward the carriageway');
  // Promenade arms reach over the paved band toward the water, civic arms
  // toward the fountain; both already faced their area before the fix.
  for (const site of sites.filter(site => site.road === 'promenade')) {
    const band = PROMENADE.bands.find(band =>
      site.position.x >= band.lo - 2 && site.position.x <= band.hi + 2
      && Math.abs(site.position.z - band.center(site.position.x)) <= band.halfWidth + 1);
    assert.ok(band, `${site.id} on a promenade band`);
    assert.ok((armTip(site).z - site.position.z) * band.waterSide > .5,
      `${site.id} arm reaches toward the water`);
  }
  const fountain = { x: 1184, z: -144.5 };
  for (const site of sites.filter(site => site.road === 'civic')) {
    assert.ok(Math.hypot(armTip(site).x - fountain.x, armTip(site).z - fountain.z)
      < Math.hypot(site.position.x - fountain.x, site.position.z - fountain.z),
      `${site.id} arm reaches toward the fountain`);
  }
});
