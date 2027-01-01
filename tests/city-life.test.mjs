import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createCity, cityTilesPerSide } from '../src/editor/city.ts';
import { cityActorMarkerSites } from '../src/editor/city-actor-markers.ts';
import { ambienceLevels } from '../src/gameplay/ambience.ts';
import { trafficVariant, TRAFFIC_VEHICLES } from '../src/traffic/fleet.ts';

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
  assert.ok(sites[0].path.length === 4);
  assert.ok(sites[0].path.every(point => point.y === 1.5), 'support height per corner');
  assert.ok(sites[0].path.some(point => Math.hypot(point.x - 10, point.z - 10) > 3),
    'patrol loop around the marker');
});
