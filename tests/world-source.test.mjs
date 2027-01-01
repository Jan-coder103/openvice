import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import {
  originalWorldSource, requireCapability, CITY_CAPABILITIES, isSwimmableAt,
} from '../src/world/world-source.ts';
import { ISLAND_BOUNDS, ISLAND_SPAWN, surfaceInfoAt } from '../src/world/island.ts';
import { RESERVOIR, reservoirPolar } from '../src/world/reservoir.ts';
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
      // Dry top without a deck underneath: no invented water volume.
      if (expected.kind !== 'water'
        && !world.layersAt(point).some(layer => layer.role === 'deck'))
        assert.equal(world.waterAt(point), null,
          'dry volume invented at ' + JSON.stringify(point));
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
  assert.deepEqual(world.waterAt(bridge), { level: 0, bedY: null });
  assert.equal(isSwimmableAt(world, bridge, .938, .038), false,
    'standing on the bridge road is walking');
  assert.equal(isSwimmableAt(world, bridge, .35, -.55), true,
    'swimmer under the deck is in water');
  assert.equal(isSwimmableAt(world, bridge, .9, 0), false,
    'falling onto the deck lands instead of swimming');
  assert.equal(world.supportY(bridge, -.4), null);
  assert.equal(world.waterLevelAt(bridge), 0);
  // Pier timber over water: stand on it, swim under it.
  const pier = P(313.5, -230);
  assert.equal(world.surfaceAt(pier, .058).kind, 'wood');
  assert.deepEqual(world.waterAt(pier), { level: 0, bedY: null });
  assert.equal(isSwimmableAt(world, pier, .958, .058), false);
  assert.equal(isSwimmableAt(world, pier, .35, -.55), true);
});

test('F147 original local water: reservoir and quarry levels, not sea datum', () => {
  const world = originalWorldSource(6);
  const reservoir = P(RESERVOIR.center.x, RESERVOIR.center.z);
  assert.equal(world.isWater(reservoir), true);
  assert.equal(world.supportY(reservoir), null);
  assert.equal(world.waterLevelAt(reservoir), RESERVOIR.waterY);
  const bed = world.layersAt(reservoir).at(-1);
  assert.equal(bed.role, 'bed');
  assert.ok(bed.y < RESERVOIR.waterY, 'lake bed below local water: ' + JSON.stringify(bed));
  assert.equal(world.waterAt(reservoir).level, RESERVOIR.waterY);
  assert.ok(world.waterAt(reservoir).bedY < RESERVOIR.waterY);
  // Jetty timber over the reservoir: stand on it, swim beside/under it.
  const jetty = RESERVOIR.jetty;
  const jettyPoint = P((jetty.l + jetty.r) / 2, -60);
  assert.equal(world.surfaceAt(jettyPoint, jetty.y).kind, 'wood');
  assert.equal(world.surfaceAt(jettyPoint, RESERVOIR.waterY).kind, 'water');
  assert.equal(world.waterLevelAt(jettyPoint), RESERVOIR.waterY);
  // The jetty midpoint still crosses the crest: no volume at its root.
  assert.equal(world.waterAt(P((jetty.l + jetty.r) / 2,
    (jetty.n + jetty.s) / 2)), null);
  const quarry = P(QUARRY.center.x, QUARRY.center.z);
  assert.equal(world.isWater(quarry), true);
  assert.equal(world.supportY(quarry), null);
  assert.equal(world.waterLevelAt(quarry), QUARRY.lakeY);
  assert.deepEqual(world.waterAt(quarry),
    { level: QUARRY.lakeY, bedY: world.layersAt(quarry).at(-1).y });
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
  const laneIds = new Set(lanes.vehicle.map(lane => lane.id));
  assert.ok(lanes.vehicle.every(lane => lane.next.every(next => laneIds.has(next))));
  assert.ok(lanes.foot.every(lane => lane.next.length === 0),
    'authored sidewalk strips invent no junction graph');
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
  assert.ok(layers.some(layer => layer.role === 'deck' && Math.abs(layer.y - 4.6) < 1e-9),
    JSON.stringify(layers));
  assert.ok(layers.some(layer => layer.water && layer.y === 0), JSON.stringify(layers));
  // One point, three actors: driver on deck, swimmer under it, top query.
  assert.equal(world.surfaceAt(point).role, 'deck');
  assert.equal(world.supportY(point, 4.6), 4.6);
  assert.deepEqual(world.waterAt(point), { level: 0, bedY: null });
  assert.equal(isSwimmableAt(world, point, 5.5, 4.6), false,
    'standing on the city bridge deck is walking');
  assert.equal(world.surfaceAt(point, 0).kind, 'water');
  assert.equal(isSwimmableAt(world, point, .35, -.55), true,
    'swimming under the city bridge deck');
  assert.equal(world.supportY(point, 0), null);
  assert.equal(world.waterLevelAt(point), 0);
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
  // F148 topology: every declared continuation exists, foot lanes
  // connect at nodes (turn/crossing), vehicle lanes carry speed.
  const ids = new Set([...lanes.vehicle, ...lanes.foot].map(lane => lane.id));
  assert.ok([...lanes.vehicle, ...lanes.foot]
    .every(lane => lane.next.every(next => ids.has(next))));
  assert.ok(lanes.foot.some(lane => lane.next.length > 0), 'foot junction continuations');
  assert.ok(lanes.vehicle.every(lane => lane.speed > 0));
  assert.ok(world.mapLayers().some(layer => layer.kind === 'asphalt'));
  assert.deepEqual(world.landmarks(), [{ x: -60, z: 30, label: 'S' }]);
  assert.deepEqual(world.project(P(0, 0)), { u: .5, v: .5 });
  const near = world.solidsNear(P(20, 20), 6);
  assert.ok(near.some(solid => solid.id === 'b1' && solid.building), JSON.stringify(near));
  assert.equal(world.capabilities, CITY_CAPABILITIES);
  assert.equal(requireCapability(world, 'atmosphere'), true);
  assert.equal(requireCapability(world, 'life'), true);
  assert.equal(requireCapability(world, 'completeVehicles'), true);
  assert.equal(requireCapability(world, 'pois'), false);
  assert.equal(requireCapability(world, 'vehicleOwnership'), false,
    'F149: ownership explicitly unavailable until F150 POIs');
  assert.equal(requireCapability(world, 'originalSites'), false);
  assert.equal(world.readinessAt(P(0, 0)).ready, false, 'unbound until session binds');
});

test('F147 dry land invents no water volume (marina, median, pool, footbridge)', () => {
  const world = originalWorldSource(6);
  // Marina office concrete over grass: the reported swim-on-concrete point.
  const marina = P(314, -204);
  assert.equal(world.surfaceAt(marina).kind, 'concrete');
  assert.equal(world.waterAt(marina), null);
  assert.equal(isSwimmableAt(world, marina, .899, -.001), false);
  for (const [name, point] of [
    ['median', P(-387, 111.6)], ['spawn', P(ISLAND_SPAWN.x, ISLAND_SPAWN.z)],
    ['beach', P(-200, 158)], ['quay', P(300, -217)],
    ['stilling pool', RESERVOIR.poolCenter],
    ['footbridge', RESERVOIR.bridge],
    ['jetty root', P(1000, -70)],
  ]) {
    assert.equal(world.waterAt(point), null, name + ' has no volume');
    assert.equal(isSwimmableAt(world, point, .35, -.55), false, name);
    assert.ok(!world.layersAt(point).some(layer => layer.water),
      name + ' has no water layer: ' + JSON.stringify(world.layersAt(point)));
  }
  // Footbridge/pool report the sea datum, never the reservoir level.
  assert.equal(world.waterLevelAt(RESERVOIR.bridge), 0);
  assert.equal(world.waterLevelAt(RESERVOIR.poolCenter), 0);
  // Jetty over the lake keeps its volume; standing on it is walking.
  const jetty = P(1000, -60);
  assert.equal(world.waterAt(jetty).level, RESERVOIR.waterY);
  assert.equal(isSwimmableAt(world, jetty, RESERVOIR.jetty.y + .9, RESERVOIR.jetty.y), false);
  assert.equal(isSwimmableAt(world, jetty, RESERVOIR.waterY + .48,
    RESERVOIR.waterY - .42), true, 'swimming under the jetty');
  // Flat reservoir shore ring: top classification water, volume absent.
  const ring = reservoirPolar(-2, .82);
  assert.equal(world.surfaceAt(ring).kind, 'water');
  assert.equal(world.waterAt(ring), null, 'bed above lake level is dry');
});

test('F147 city causeway is a dam, submerged terrain is bed, dry terrain is dry', () => {
  const doc = createCity(512, 'Causeway', 7, 'city-causeway-1');
  doc.spawn = { x: -60, z: 30 };
  doc.roadEdges.push({ id: 'causeway-1', from: 'cw-a', to: 'cw-b',
    profile: 'local', points: [P(-40, 0), P(40, 0)], grade: 0, geometry: 'polyline' });
  doc.roadNodes.push({ id: 'cw-a', point: P(-40, 0), grade: 0 },
    { id: 'cw-b', point: P(40, 0), grade: 0 });
  const causeway = cityWorldSource(doc);
  assert.equal(causeway.waterAt(P(0, 0)), null, 'road over water is a solid dam');
  assert.ok(!causeway.layersAt(P(0, 0)).some(layer => layer.water));
  assert.equal(isSwimmableAt(causeway, P(0, 0), .35, -.55), false);
  assert.deepEqual(causeway.waterAt(P(0, 60)), { level: 0, bedY: null },
    'open water beside the causeway');
  // Painted terrain below the level is bed; above it, dry ground.
  const bedDoc = createCity(512, 'Bed', 7, 'city-bed-1');
  bedDoc.spawn = { x: 0, z: 20 };
  for (let tz = 0; tz < cityTilesPerSide(bedDoc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(bedDoc); tx++)
      bedDoc.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(-1) });
  const bed = cityWorldSource(bedDoc);
  assert.deepEqual(bed.waterAt(P(0, 0)), { level: 0, bedY: -1 });
  assert.equal(bed.layersAt(P(0, 0)).at(-1).role, 'bed');
  assert.equal(isSwimmableAt(bed, P(0, 0), -.1, -1), true,
    'standing on the bed wades into swimming, no depth threshold');
  const dryDoc = createCity(512, 'Dry', 7, 'city-dry-1');
  dryDoc.settings.waterLevel = 1.25;
  dryDoc.spawn = { x: 0, z: 20 };
  for (let tz = 0; tz < cityTilesPerSide(dryDoc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(dryDoc); tx++)
      dryDoc.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(2) });
  const dry = cityWorldSource(dryDoc);
  assert.equal(dry.waterAt(P(0, 0)), null, 'terrain above the level is dry');
  assert.equal(dry.waterLevelAt(P(0, 0)), 1.25, 'datum fallback');
  assert.ok(!dry.layersAt(P(0, 0)).some(layer => layer.water));
});
