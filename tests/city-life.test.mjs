import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createCity, cityTilesPerSide } from '../src/editor/city.ts';
import { cityActorMarkerSites } from '../src/editor/city-actor-markers.ts';
import { createCityLifeContext, cityZoneAt } from '../src/editor/city-life-context.ts';
import { ambienceLevels } from '../src/gameplay/ambience.ts';
import { trafficVariant, TRAFFIC_VEHICLES } from '../src/traffic/fleet.ts';
import { createWildlife, WILDLIFE, WILDLIFE_CAP } from '../src/wildlife/index.ts';

const manifest = JSON.parse(await readFile(new URL('../public/models/manifest.json', import.meta.url), 'utf8'));
const catalog = createEditorCatalog(createAssetRegistry(manifest));

test('F148 ambience levels derive from density, coast and industry', () => {
  const quiet = ambienceLevels({
    phase: 'day', townDensity: 0, coastal: false,
    industrialDistance: Infinity, natureDensity: 0,
  });
  assert.deepEqual(quiet, {
    traffic: 0, waves: 0, seagulls: 0, night: 0, industrialHum: 0,
  });
  const town = ambienceLevels({
    phase: 'day', townDensity: 2, coastal: true,
    industrialDistance: 11, natureDensity: 0,
  });
  assert.equal(town.traffic, .12, 'original town baseline');
  assert.equal(town.waves, .14);
  assert.ok(town.industrialHum > .7);
  const night = ambienceLevels({
    phase: 'night', townDensity: 1, coastal: false,
    industrialDistance: 11, natureDensity: 3,
  });
  assert.ok(night.night > .11, 'nature density lifts night loop');
  assert.ok(night.industrialHum < town.industrialHum, 'hum quieter at night');
  assert.ok(night.traffic < town.traffic, 'sparse zone quieter');
});

test('F148 shared fleet variant policy covers service types', () => {
  const seen = new Set();
  for (let seed = 0; seed < 400; seed++) seen.add(trafficVariant(seed, true, seed));
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(TRAFFIC_VEHICLES.length, 7);
  assert.ok(TRAFFIC_VEHICLES.every(vehicle => vehicle.model && vehicle.size.length === 3));
});

test('F148 actor markers become patrol sites, static placements do not', () => {
  const doc = createCity(512, 'Markers', 7, 'city-markers-1');
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tx++)
      doc.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(.25) });
  const cat = catalog.entries.find(entry => entry.id === 'arched-black-cat-407cf6');
  assert.ok(cat, 'cat catalog entry');
  doc.placements.push(
    { id: 'cat-1', assetId: cat.id, point: { x: 10, z: 10 }, yaw: 0, scale: 1,
      origin: 'manual', parcelId: null, role: 'actor-marker' },
    { id: 'cat-2', assetId: cat.id, point: { x: 30, z: 10 }, yaw: 0, scale: 1,
      origin: 'manual', parcelId: null, role: 'static' },
    { id: 'wet-1', assetId: cat.id, point: { x: -40, z: -40 }, yaw: 0, scale: 1,
      origin: 'manual', parcelId: null, role: 'actor-marker' },
  );
  const sites = cityActorMarkerSites(doc, catalog,
    point => point.x < -30 ? null : 1.5);
  assert.equal(sites.length, 1, 'only supported actor markers seed life');
  assert.equal(sites[0].id, 'actor-marker:cat-1');
  assert.equal(sites[0].model, 'arched-black-cat-407cf6');
  assert.ok(sites[0].path.length >= 4, 'support sampled along loop');
  assert.ok(sites[0].path.every(point => point.y === 1.5), 'support height along loop');
  assert.ok(sites[0].path.some(point => Math.hypot(point.x - 10, point.z - 10) > 3),
    'patrol loop around the marker');
});

test('F148 city life context derives zone, coast and industry semantically', () => {
  const doc = createCity(512, 'Life context', 11, 'city-life-context-1');
  doc.zones.push(
    { id: 'zone-commercial', kind: 'commercial', density: 3,
      points: [{ x: -40, z: -40 }, { x: 40, z: -40 }, { x: 40, z: 40 }, { x: -40, z: 40 }] },
    { id: 'zone-industrial', kind: 'industrial', density: 2,
      points: [{ x: 80, z: -40 }, { x: 140, z: -40 }, { x: 140, z: 40 }, { x: 80, z: 40 }] },
    { id: 'zone-vegetation', kind: 'vegetation', density: 3,
      points: [{ x: -140, z: -40 }, { x: -80, z: -40 }, { x: -80, z: 40 }, { x: -140, z: 40 }] },
  );
  doc.parcels.push({ id: 'parcel-1', zoneId: 'zone-commercial',
    points: [{ x: -10, z: -10 }, { x: 10, z: -10 }, { x: 10, z: 10 }, { x: -10, z: 10 }],
    accessEdgeId: null, placementId: null, pinned: false });
  const marina = catalog.entries.find(entry => entry.category === 'props/marina');
  assert.ok(marina, 'marina catalog entry');
  doc.placements.push({ id: 'marina-1', assetId: marina.id, point: { x: 0, z: 40 },
    yaw: 0, scale: 1, origin: 'manual', parcelId: null, role: 'static' });
  const source = { surfaceAt: point => ({ kind: point.z > 50 ? 'sand' : 'grass', y: 0, water: false }) };
  const contextAt = createCityLifeContext(doc, catalog, source);
  assert.equal(cityZoneAt(doc, { x: 0, z: 0 })?.id, 'zone-commercial');
  const town = contextAt({ x: 0, z: 35 });
  assert.equal(town.zoneKind, 'commercial');
  assert.equal(town.zoneDensity, 3);
  assert.equal(town.townDensity, 3);
  assert.equal(town.dense, true);
  assert.equal(town.coastal, true, 'sand sampled within 18 m');
  assert.equal(town.industrialDistance, 5, 'marina placement is harbour source');
  const industry = contextAt({ x: 100, z: 0 });
  assert.equal(industry.industrialDistance, 0);
  assert.equal(industry.townDensity, 0);
  const nature = contextAt({ x: -100, z: 0 });
  assert.equal(nature.natureDensity, 3);
  assert.equal(nature.zoneDensity, 3);
  const empty = contextAt({ x: 0, z: -120 });
  assert.equal(empty.zoneKind, null);
  assert.equal(empty.zoneDensity, 1, 'sparse fallback outside zones');
  assert.equal(empty.townDensity, 0);
});

test('F148 wildlife cap: original pool unchanged, marker sites own cap', () => {
  const visual = () => ({ move() {}, dispose() {} });
  assert.ok(WILDLIFE_CAP < WILDLIFE.length,
    'construction workers share the bounded original pool');
  assert.equal(createWildlife(visual).snapshot().cap, WILDLIFE_CAP,
    'original runtime keeps its pre-F148 cap');
  assert.equal(createWildlife(visual, undefined, [], 0).snapshot().cap, 0,
    'city markers pass their own cap explicitly');
});

test('F148 review: marker at water edge never patrols over water', () => {
  const doc = createCity(512, 'Shore', 7, 'city-shore-1');
  const cat = catalog.entries.find(entry => entry.id === 'arched-black-cat-407cf6');
  doc.placements.push({ id: 'cat-shore', assetId: cat.id,
    point: { x: -1, z: 0 }, yaw: 0, scale: 1,
    origin: 'manual', parcelId: null, role: 'actor-marker' });
  // Dry west of x=0.5, water east: the old rectangle reached x=2.6.
  const sites = cityActorMarkerSites(doc, catalog,
    point => point.x < .5 ? 1 : null);
  assert.equal(sites.length, 1, 'marker stays visible');
  for (const point of sites[0].path)
    assert.ok(point.x < .5, 'patrol point dry: ' + point.x);
  // Fully blocked surroundings: stationary fallback at home.
  const blocked = cityActorMarkerSites(doc, catalog,
    point => point.x < .5 ? 1 : null, () => false);
  assert.ok(blocked[0].path.every(point =>
    point.x === -1 && point.z === 0), 'stationary fallback, not hidden');
});

test('F148 review: 200 markers admit budgeted, capped, static overflow', () => {
  const sites = Array.from({ length: 200 }, (_, i) => ({
    id: 'marker-' + i, model: 'arched-black-cat-407cf6', clip: 'Walk',
    scale: 1, speed: 1, pause: 4, radius: .4,
    path: [{ x: (i % 20) * 2 - 20, z: Math.floor(i / 20) * 2 - 10, y: .25 },
      { x: (i % 20) * 2 - 19, z: Math.floor(i / 20) * 2 - 10, y: .25 }],
  }));
  let attached = 0;
  const visual = () => { attached++; return { move() {}, dispose() {} }; };
  const wildlife = createWildlife(visual, undefined, sites, 24,
    { budgetPerUpdate: 2 });
  const view = { min: { x: -30, z: -30 }, max: { x: 30, z: 30 } };
  wildlife.update({ x: 0, z: 0 }, view, () => true);
  assert.ok(attached <= 2, 'one update admits at most the budget: ' + attached);
  for (let i = 0; i < 300; i++) wildlife.update({ x: 0, z: 0 }, view, () => true);
  const snapshot = wildlife.snapshot();
  assert.ok(snapshot.live.length <= 24, 'active cap holds: ' + snapshot.live.length);
  assert.ok(snapshot.staticCount > 0, 'overflow visible as static art');
  assert.ok(snapshot.live.length + snapshot.staticCount >= 100,
    'nearby markers not missing');
  wildlife.dispose();
});
