import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import {
  originalWorldSource, requireCapability, CITY_CAPABILITIES,
} from '../src/world/world-source.ts';
import { ISLAND_BOUNDS, ISLAND_SPAWN, surfaceInfoAt } from '../src/world/island.ts';
import { RESERVOIR } from '../src/world/reservoir.ts';
import { QUARRY } from '../src/world/quarry.ts';
import { cityWorldSource } from '../src/editor/city-world-source.ts';
import { createCity, cityTilesPerSide } from '../src/editor/city.ts';
import { createCitySolidIndex } from '../src/editor/city-support.ts';
import { playPlacementKind } from '../src/editor/city-traffic.ts';

const manifest = JSON.parse(await readFile(new URL('../public/models/manifest.json', import.meta.url), 'utf8'));
const catalog = createEditorCatalog(createAssetRegistry(manifest));
const P = (x, z) => ({ x, z });

test('F147 original top layer is behaviour-identical on a world grid', () => {
  const world = originalWorldSource(6);
  assert.equal(world.kind, 'original');
  assert.equal(world.revision, 6);
  assert.deepEqual(world.bounds, ISLAND_BOUNDS);
  assert.deepEqual(world.spawn, { x: ISLAND_SPAWN.x, z: ISLAND_SPAWN.z });
  let checked = 0;
  for (let x = -455; x < 1240; x += 13.7)
    for (let z = -555; z < 255; z += 13.7) {
      const point = P(x, z), expected = surfaceInfoAt(point), top = world.surfaceAt(point);
      assert.equal(top.kind, expected.kind, JSON.stringify(point));
      assert.equal(top.y, expected.y, JSON.stringify(point));
      assert.equal(world.isWater(point), expected.kind === 'water');
      assert.equal(world.supportY(point), expected.kind === 'water' ? null : expected.y);
      checked++;
    }
  assert.ok(checked > 5000, 'grid coverage ' + checked);
  assert.equal(world.capabilities.originalSites, true);
});

test('F147 original layers separate asphalt under grass and sea under deck', () => {
  const world = originalWorldSource(6);
  // Grass median paint (y .049) over carriageway asphalt (y .039):
  // top-layer parity keeps grass, the driver on the asphalt gets asphalt.
  const median = P(-387, 111.6);
  const layers = world.layersAt(median);
  assert.equal(layers[0].kind, 'grass');
  assert.ok(layers.some(layer => layer.kind === 'asphalt' && Math.abs(layer.y - .039) < 1e-9),
    JSON.stringify(layers));
  assert.equal(world.surfaceAt(median, .039).kind, 'asphalt');
  assert.equal(world.surfaceAt(median, .049).kind, 'grass');
  // West bridge deck over the sea: drive on it, swim under it.
  const bridge = P(-427, 113);
  assert.equal(world.surfaceAt(bridge).kind, 'asphalt');
  assert.ok(Math.abs(world.supportY(bridge, .038) - .038) < 1e-9);
  assert.equal(world.isWater(bridge, -.4), true, 'swimmer under the deck is in water');
  assert.equal(world.supportY(bridge, -.4), null);
  assert.equal(world.waterLevelAt(bridge, -.4), 0);
  // Pier timber over water.
  const pier = P(313.5, -230);
  assert.equal(world.surfaceAt(pier, .058).kind, 'wood');
  assert.equal(world.isWater(pier, -.2), true);
});

test('F147 original local water: reservoir and quarry levels, not sea datum', () => {
  const world = originalWorldSource(6);
  const reservoir = P(RESERVOIR.center.x, RESERVOIR.center.z);
  assert.equal(world.isWater(reservoir), true);
  assert.equal(world.supportY(reservoir), null);
  assert.equal(world.waterLevelAt(reservoir), RESERVOIR.waterY);
  const bed = world.layersAt(reservoir).at(-1);
  assert.ok(bed.y < RESERVOIR.waterY, 'lake bed below local water: ' + JSON.stringify(bed));
  // Jetty timber over the reservoir: stand on it, swim beside/under it.
  const jetty = RESERVOIR.jetty;
  const jettyPoint = P((jetty.l + jetty.r) / 2, (jetty.n + jetty.s) / 2);
  assert.equal(world.surfaceAt(jettyPoint, jetty.y).kind, 'wood');
  assert.equal(world.surfaceAt(jettyPoint, RESERVOIR.waterY).kind, 'water');
  assert.equal(world.waterLevelAt(jettyPoint, RESERVOIR.waterY), RESERVOIR.waterY);
  const quarry = P(QUARRY.center.x, QUARRY.center.z);
  assert.equal(world.isWater(quarry), true);
  assert.equal(world.supportY(quarry), null);
  assert.equal(world.waterLevelAt(quarry), QUARRY.lakeY);
  assert.ok(QUARRY.lakeY < -6, 'quarry lake is far below sea datum');
});

test('F147 original sites, lanes, solids, map and readiness are indexed data', () => {
  const world = originalWorldSource(6);
  assert.equal(world.sitesByRole('hospital').length, 1);
  assert.equal(world.sitesByRole('police-hq').length, 1);
  assert.equal(world.sitesByRole('spawn')[0].point.x, ISLAND_SPAWN.x);
  const lanes = world.lanes();
  assert.ok(lanes.vehicle.length > 50 && lanes.foot.length > 20,
    JSON.stringify([lanes.vehicle.length, lanes.foot.length]));
  assert.ok(lanes.vehicle.every(lane => lane.points.length > 1));
  const solids = world.solidsNear(P(-299, 72), 5);
  assert.ok(solids.some(solid => solid.id === 'fuel-station' && solid.building),
    JSON.stringify(solids));
  assert.deepEqual(world.solidsNear(P(-299, 72), 5).map(s => s.id),
    world.solidsNear(P(-299, 72), 5).map(s => s.id), 'stable index answers');
  assert.ok(world.mapLayers().length > 100);
  assert.ok(world.landmarks().some(mark => mark.label === 'hospital'));
  const projected = world.project(world.spawn);
  assert.ok(projected.u > 0 && projected.u < 1 && projected.v > 0 && projected.v < 1);
  // Unbound readiness is honest; the runtime binding decides.
  assert.deepEqual(world.readinessAt(world.spawn),
    { tiles: false, collision: false, ready: false });
  world.bindReadiness(() => ({ tiles: true, collision: false, ready: false }));
  assert.equal(world.readinessAt(world.spawn).ready, false);
  world.bindReadiness(() => ({ tiles: true, collision: true, ready: true }));
  assert.equal(world.readinessAt(world.spawn).ready, true);
  world.bindReadiness(null);
  assert.equal(world.readinessAt(world.spawn).ready, false);
});

function bridgeCity() {
  const doc = createCity(512, 'Bridge', 7, 'city-bridge-1');
  doc.spawn = { x: -60, z: 30 };
  doc.roadEdges.push({ id: 'bridge-1', from: 'bridge-a', to: 'bridge-b',
    profile: 'bridge', points: [P(-40, 0), P(40, 0)], grade: 1,
    deckHeight: 4.6, geometry: 'polyline' });
  doc.roadNodes.push({ id: 'bridge-a', point: P(-40, 0), grade: 1 },
    { id: 'bridge-b', point: P(40, 0), grade: 1 });
  return doc;
}

test('F147 city bridge fixture: deck, underpass water and support agree', () => {
  const world = cityWorldSource(bridgeCity());
  const point = P(0, 0);
  const layers = world.layersAt(point);
  assert.ok(layers.some(layer => layer.role === 'bridge' && Math.abs(layer.y - 4.6) < 1e-9),
    JSON.stringify(layers));
  assert.ok(layers.some(layer => layer.water && layer.y === 0), JSON.stringify(layers));
  // One point, three actors: driver on deck, swimmer under it, top query.
  assert.equal(world.surfaceAt(point).role, 'bridge');
  assert.equal(world.supportY(point, 4.6), 4.6);
  assert.equal(world.isWater(point, 4.6), false);
  assert.equal(world.surfaceAt(point, 0).kind, 'water');
  assert.equal(world.isWater(point, 0), true);
  assert.equal(world.supportY(point, 0), null);
  assert.equal(world.waterLevelAt(point, 0), 0);
  // Open water away from the deck.
  assert.equal(world.isWater(P(0, 60)), true);
  assert.equal(world.supportY(P(0, 60)), null);
});

test('F147 city road over grass and local water level from the document', () => {
  const doc = createCity(512, 'Road', 7, 'city-road-1');
  doc.settings.waterLevel = 1.25;
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tx++)
      doc.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(2) });
  doc.roadEdges.push({ id: 'road-1', from: 'road-a', to: 'road-b',
    profile: 'local', points: [P(-60, 0), P(60, 0)], grade: 0, geometry: 'polyline' });
  doc.roadNodes.push({ id: 'road-a', point: P(-60, 0), grade: 0 },
    { id: 'road-b', point: P(60, 0), grade: 0 });
  doc.spawn = { x: 0, z: 20 };
  const world = cityWorldSource(doc);
  const layers = world.layersAt(P(0, 0));
  assert.equal(layers[0].kind, 'asphalt', JSON.stringify(layers));
  assert.ok(Math.abs(layers[0].y - 2.075) < 1e-9);
  assert.ok(layers.some(layer => layer.kind === 'grass' && layer.y === 2));
  assert.equal(world.surfaceAt(P(0, 0), 2).kind, 'grass', 'walker beside the deck level');
  assert.equal(world.surfaceAt(P(0, 0), 2.075).kind, 'asphalt', 'driver on the road');
  assert.equal(world.waterLevel, 1.25);
  assert.equal(world.waterLevelAt(P(0, 0)), 1.25);
  assert.equal(world.isWater(P(0, 20)), false);
});

test('F147 city sites, lanes, map, solids and capability gate', () => {
  const doc = bridgeCity();
  const building = catalog.entries.find(entry => entry.category === 'buildings');
  doc.placements.push(
    { id: 'b1', assetId: building.id, point: P(20, 20), yaw: 0, scale: 1,
      origin: 'manual', parcelId: null, role: 'static' },
    { id: 'car1', assetId: 'legacy:minivan', point: P(28, 20), yaw: 0, scale: 1,
      origin: 'manual', parcelId: null, role: 'vehicle-spawn' },
    { id: 'actor1', assetId: building.id, point: P(-20, 20), yaw: 0, scale: 1,
      origin: 'manual', parcelId: null, role: 'actor-marker' },
  );
  const solids = createCitySolidIndex(doc, catalog, p => playPlacementKind(catalog, p));
  const world = cityWorldSource(doc, undefined, solids);
  assert.equal(world.kind, 'city');
  assert.equal(world.id, 'city-bridge-1');
  assert.deepEqual(world.bounds, { min: { x: -256, z: -256 }, max: { x: 256, z: 256 } });
  assert.equal(world.sitesByRole('spawn').length, 1);
  assert.equal(world.sitesByRole('vehicle-spawn')[0].id, 'car1');
  assert.equal(world.sitesByRole('actor-marker')[0].id, 'actor1');
  assert.equal(world.sitesByRole('hospital').length, 0, 'no original sites on a city');
  const lanes = world.lanes();
  assert.ok(lanes.vehicle.length >= 2, 'bridge lanes both directions');
  assert.ok(world.mapLayers().some(layer => layer.kind === 'asphalt'));
  assert.deepEqual(world.landmarks(), [{ x: -60, z: 30, label: 'S' }]);
  assert.deepEqual(world.project(P(0, 0)), { u: .5, v: .5 });
  const near = world.solidsNear(P(20, 20), 6);
  assert.ok(near.some(solid => solid.id === 'b1' && solid.building), JSON.stringify(near));
  assert.equal(world.capabilities, CITY_CAPABILITIES);
  assert.equal(requireCapability(world, 'atmosphere'), true);
  assert.equal(requireCapability(world, 'life'), false);
  assert.equal(requireCapability(world, 'completeVehicles'), false);
  assert.equal(requireCapability(world, 'pois'), false);
  assert.equal(requireCapability(world, 'originalSites'), false);
  assert.equal(world.readinessAt(P(0, 0)).ready, false, 'unbound until session binds');
});
