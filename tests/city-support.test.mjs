import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createCity, createCityHistory, cityTilesPerSide } from '../src/editor/city.ts';
import { planRoads, joinedRoadView, roadRoute, roadDeckY } from '../src/editor/city-road-network.ts';
import { project, roadHalf } from '../src/editor/city-road-profiles.ts';
import { cityGround } from '../src/editor/city-view-data.ts';
import { createCitySupportIndex, createCitySolidIndex } from '../src/editor/city-support.ts';
import { playPlacementKind } from '../src/editor/city-traffic.ts';

const manifest = JSON.parse(await readFile(new URL('../public/models/manifest.json', import.meta.url), 'utf8'));
const catalog = createEditorCatalog(createAssetRegistry(manifest));
const P = (x, z) => ({ x, z });

function slopedCity() {
  const doc = createCity(512, 'Support', 42, 'city-support');
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tx++)
      doc.tiles.push({ tx, tz, surfaces: [2, 256],
        heights: Array.from({ length: 289 }, (_, i) => 10 + (tz * 16 + Math.floor(i / 17)) * .05) });
  const history = createCityHistory();
  for (const [points, profile] of [
    [[P(-90, 0), P(0, 6), P(90, 0)], 'local'],
    [[P(0, -90), P(0, 90)], 'avenue'],
    [[P(-80, -50), P(-20, -30), P(40, -55), P(85, -35)], 'gravel'],
  ]) {
    const plan = planRoads(doc, [points], profile);
    assert.equal(plan.error, null, plan.error);
    doc.nextId = Math.max(doc.nextId, plan.nextId);
    history.commit(doc, plan.ops);
  }
  // Raw bridge edge: planRoads would need a water level under the
  // raised terrain; the deck height is explicit here.
  doc.roadEdges.push({ id: 'bridge-1', from: 'bridge-a', to: 'bridge-b',
    profile: 'bridge', points: [P(-80, 40), P(80, 40)], grade: 1,
    deckHeight: 20, geometry: 'polyline' });
  doc.roadNodes.push({ id: 'bridge-a', point: P(-80, 40), grade: 1 },
    { id: 'bridge-b', point: P(80, 40), grade: 1 });
  return doc;
}

/** The pre-index whole-graph scan, kept as the parity oracle. */
function bruteSupports(doc, point) {
  const ground = cityGround(doc, point);
  const found = ground.surface === 'water' ? [] : [{ y: ground.y, kind: 'ground' }];
  for (const edge of joinedRoadView(doc).roadEdges) {
    const route = roadRoute(edge);
    if (!route) continue;
    const hit = project(route.points, point);
    if (!hit || hit.d > roadHalf(route.profile)) continue;
    found.push({ y: roadDeckY(doc, route, hit.s, point),
      kind: route.profile.bridge ? 'bridge' : 'road' });
  }
  found.sort((a, b) => b.y - a.y);
  return found.filter((s, i) => i === 0 || Math.abs(s.y - found[i - 1].y) > .01);
}

test('F147 support index matches the whole-graph scan exactly (slope, deck, ties)', () => {
  const doc = slopedCity();
  const index = createCitySupportIndex(doc);
  let seed = 987654321;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const points = [P(0, 0), P(0, 40), P(0, 3), P(-45, 3), P(45, 3), P(10, -42), P(200, 200)];
  for (let i = 0; i < 600; i++) points.push(P(rnd() * 220 - 110, rnd() * 220 - 110));
  for (const point of points) {
    const expected = bruteSupports(doc, point);
    const actual = index.supports(point).map(({ y, kind }) => ({ y, kind }));
    assert.deepEqual(actual, expected, JSON.stringify(point));
  }
  // Bridge deck and underpass are distinct levels at the crossing.
  const levels = index.supports(P(0, 40));
  assert.ok(levels.some(s => s.kind === 'bridge' && s.y > 14), JSON.stringify(levels));
  assert.ok(levels.some(s => s.kind !== 'bridge'), JSON.stringify(levels));
  assert.equal(index.surfaceAt(P(0, 40)).kind, 'bridge');
  const under = levels.find(s => s.kind !== 'bridge');
  assert.equal(index.surfaceAt(P(0, 40), under.y).y, under.y,
    'preferred height selects the underpass level');
  assert.equal(index.surfaceAt(P(300, 300)), null, 'open water has no support');
});

test('F147 lot dressing recolours ground support only, road keeps its finish', () => {
  const doc = slopedCity();
  const index = createCitySupportIndex(doc, {
    lotPatchAt: () => ({ surface: 'dirt', lift: .022 }),
  });
  const grass = index.surfaceAt(P(-40, 20));
  assert.equal(grass.surface, 'dirt');
  assert.ok(Math.abs(grass.y - (cityGround(doc, P(-40, 20)).y + .022)) < 1e-9);
  const road = index.surfaceAt(P(0, 20));
  assert.equal(road.kind, 'road');
  assert.equal(road.surface, 'asphalt');
});

test('F147 2 km fork fixture: queries touch a bounded candidate set', () => {
  const doc = createCity(2048, 'Bench', 7, 'bench');
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tx++)
      doc.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(10) });
  for (let r = 0; r < 173; r++) {
    const horizontal = r % 2 === 0;
    const at = -1000 + (r >> 1) * 23 + (horizontal ? 0 : 11);
    const count = r < 149 ? 6 : 5;
    const points = [];
    for (let i = 0; i < count; i++) {
      const t = -1000 + i * (2000 / (count - 1)) + ((r * 37 + i * 13) % 17) - 8;
      points.push(horizontal ? P(t, at + (i % 2 ? 6 : -6)) : P(at + (i % 2 ? 6 : -6), t));
    }
    const bridge = r % 23 === 0;
    doc.roadEdges.push({ id: 'e' + r, from: 'a' + r, to: 'b' + r,
      profile: bridge ? 'bridge' : 'local', points, grade: bridge ? 1 : 0,
      ...(bridge ? { deckHeight: 30 } : {}), geometry: 'polyline' });
    doc.roadNodes.push({ id: 'a' + r, point: points[0], grade: 0 },
      { id: 'b' + r, point: points.at(-1), grade: 0 });
  }
  const index = createCitySupportIndex(doc);
  const stats = index.stats();
  assert.ok(stats.segments >= 841, 'joined view splits crossings: ' + stats.segments);
  assert.ok(stats.routes >= 173);
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  let maxCandidates = 0;
  for (let i = 0; i < 2000; i++) {
    const point = P(rnd() * 1960 - 980, rnd() * 1960 - 980);
    index.supports(point);
    maxCandidates = Math.max(maxCandidates, index.stats().lastCandidates);
    if (i % 200 === 0)
      assert.deepEqual(index.supports(point).map(({ y, kind }) => ({ y, kind })),
        bruteSupports(doc, point), JSON.stringify(point));
  }
  assert.ok(maxCandidates < 120,
    `bounded candidates per query, saw ${maxCandidates} of ${stats.segments} segments`);
});

test('F147 solid index separates buildings from vegetation and vehicles', () => {
  const doc = slopedCity();
  const building = catalog.entries.find(e => e.category === 'buildings');
  const plant = catalog.entries.find(e => e.category === 'vegetation');
  doc.placements.push(
    { id: 'b1', assetId: building.id, point: P(20, 20), yaw: 0, scale: 1,
      origin: 'manual', parcelId: null, role: 'static' },
    { id: 'p1', assetId: plant.id, point: P(24, 20), yaw: 0, scale: 1,
      origin: 'manual', parcelId: null, role: 'static' },
    { id: 'car1', assetId: 'legacy:minivan', point: P(28, 20), yaw: 0, scale: 1,
      origin: 'manual', parcelId: null, role: 'vehicle-spawn' },
  );
  const solids = createCitySolidIndex(doc, catalog, p => playPlacementKind(catalog, p));
  const near = solids.near(P(20, 20));
  const byId = Object.fromEntries(near.map(s => [s.placement.id, s]));
  assert.equal(byId.b1.building, true);
  assert.ok(byId.b1.top > byId.b1.bottom + 2);
  if (byId.p1) assert.equal(byId.p1.building, false);
  if (byId.car1) assert.equal(byId.car1.building, false);
});

