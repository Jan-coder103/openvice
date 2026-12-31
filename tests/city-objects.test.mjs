import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createCity, cityJSON, readCityJSON, createCityHistory, cityTilesPerSide } from '../src/editor/city.ts';
import { planRoads, roadFurniture } from '../src/editor/city-road-network.ts';
import {
  objectCategories, planAreaObjects, planDeleteObject, planDuplicateObject, planLineObjects,
  planMoveObject, planPlaceObject, planRotateObject, planScaleObject, protectedFromZoning,
  scaleVariants, searchObjects, snapObjectPoint, snapObjectYaw, validatePlacement,
} from '../src/editor/city-objects.ts';

const manifest = JSON.parse(await readFile(new URL('../public/models/manifest.json', import.meta.url), 'utf8'));
const catalog = createEditorCatalog(createAssetRegistry(manifest));
const P = (x, z) => ({ x, z });
function flatCity(name = 'Objects', surface = 2, height = .25) {
  const doc = createCity(512, name, 777, 'city-objects-' + name.toLowerCase().replace(/ /g, '-'));
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++) for (let tx = 0; tx < cityTilesPerSide(doc); tx++)
    doc.tiles.push({ tx, tz, surfaces: [surface, 256], heights: Array(289).fill(height) });
  return doc;
}
function apply(doc, h, plan) {
  assert.equal(plan.error, null, plan.error);
  assert.ok(plan.ops.length > 0);
  doc.nextId = Math.max(doc.nextId, plan.nextId);
  h.commit(doc, plan.ops);
  return plan;
}
const candidate = (assetId, x = 0, z = 0, extra = {}) =>
  ({ assetId, point: P(x, z), yaw: 0, scale: 1, role: 'static', ...extra });

test('F137 every catalog entry is individually placeable, full family coverage', () => {
  assert.equal(catalog.entries.length, 254);
  const categories = objectCategories(catalog);
  assert.ok(categories.length >= 14, categories.join(','));
  for (const category of categories)
    assert.ok(catalog.entries.some(e => e.category === category), category);
  // Each entry validates on its own support: dry flat land, or open water
  // for the waterline-only ship. No entry is starter-only any more.
  const land = flatCity('Coverage');
  const water = flatCity('Coverage water');
  water.tiles = [];
  for (const entry of catalog.entries) {
    assert.equal(entry.source.kind, 'model', entry.id);
    const waterOnly = entry.surfaces.length === 1 && entry.surfaces[0] === 'water';
    const check = validatePlacement(waterOnly ? water : land, catalog, candidate(entry.id));
    assert.ok(check.ok, entry.id + ': ' + check.errors.join('; '));
    for (const role of entry.roles) {
      const doc = entry.placementProfiles.find(p => p.role === role).support === 'waterline' ? water : land;
      const roleCheck = validatePlacement(doc, catalog, candidate(entry.id, 0, 0, { role }));
      assert.ok(roleCheck.ok, entry.id + ' as ' + role + ': ' + roleCheck.errors.join('; '));
    }
  }
  assert.equal(searchObjects(catalog, 'palm').some(e => e.id === 'palm-tree-a307da'), true);
  assert.ok(searchObjects(catalog, '', 'vegetation').every(e => e.category === 'vegetation'));
  assert.ok(searchObjects(catalog, '', undefined, 'vehicle-spawn').length >= 9);
  assert.ok(searchObjects(catalog, '', undefined, 'actor-marker').length >= 16);
});

test('F137 support, material, slope, road and overlap validation with warnings', () => {
  const doc = flatCity('Validate'), h = createCityHistory();
  // Water support: boat floats, house does not; ship needs water.
  const water = flatCity('Validate water'); water.tiles = [];
  assert.ok(validatePlacement(water, catalog, candidate('small-fishing-boat-4ac0e3', 0, 0, { role: 'vehicle-spawn' })).ok);
  assert.ok(validatePlacement(water, catalog, candidate('procedural-coast-guard-rescue-ship')).ok);
  assert.equal(validatePlacement(water, catalog, candidate('procedural-village-chapel')).ok, false);
  assert.equal(validatePlacement(doc, catalog, candidate('procedural-coast-guard-rescue-ship')).ok, false);
  // Road access is a warning, not a rejection, when no road exists.
  const chapel = validatePlacement(doc, catalog, candidate('procedural-village-chapel'));
  assert.ok(chapel.ok && chapel.warnings.some(w => /road access/i.test(w)), chapel.warnings.join());
  apply(doc, h, planPlaceObject(doc, catalog, candidate('procedural-village-chapel')));
  // Overlap rejection (oriented footprint), furnishing exempt inside a shell.
  const overlap = validatePlacement(doc, catalog, candidate('procedural-village-chapel', 2, 0));
  assert.equal(overlap.ok, false);
  assert.match(overlap.errors[0], /Overlaps/);
  const interior = catalog.entries.find(e => e.category === 'props/interior');
  assert.ok(validatePlacement(doc, catalog, candidate(interior.id)).ok, interior.id);
  // Roads: building on carriageway/sidewalk rejected, lamp on sidewalk ok,
  // vehicle spawn may use the carriageway.
  const roadDoc = flatCity('Roads'), rh = createCityHistory();
  apply(roadDoc, rh, planRoads(roadDoc, [[P(-70, 60), P(70, 60)]], 'local'));
  assert.equal(validatePlacement(roadDoc, catalog, candidate('procedural-village-chapel', 0, 60)).ok, false);
  assert.ok(validatePlacement(roadDoc, catalog, candidate('cobra-head-street-light-3e25b8', -40, 64.1, { yaw: Math.PI / 2 })).ok);
  assert.equal(validatePlacement(roadDoc, catalog, candidate('cobra-head-street-light-3e25b8', -40, 60)).ok, false);
  assert.ok(validatePlacement(roadDoc, catalog,
    candidate('family-minivan-924de0', 20, 60, { role: 'vehicle-spawn' })).ok);
  // Slope: steep ramp rejects a building.
  const steep = flatCity('Steep');
  for (const tile of steep.tiles)
    tile.heights = tile.heights.map((_, i) => .25 + (tile.tx * 16 + (i % 17)) * .35);
  assert.equal(validatePlacement(steep, catalog, candidate('procedural-village-chapel')).ok, false);
  // Snap helpers and scale variants.
  assert.deepEqual(snapObjectPoint(P(1.4, -2.6), true), P(1, -3));
  assert.deepEqual(snapObjectPoint(P(1.4, -2.6), false), P(1.4, -2.6));
  assert.equal(snapObjectYaw(.3, true), Math.PI / 12);
  assert.deepEqual(scaleVariants(catalog.get('palm-tree-a307da')), [.5, .75, 1, 1.25, 1.5, 2]);
  assert.deepEqual(scaleVariants(catalog.get('procedural-village-chapel')), [1]);
  assert.equal(validatePlacement(doc, catalog,
    candidate('procedural-village-chapel', 80, 80, { scale: 2 })).ok, false);
});

test('F137 move, rotate, duplicate, scale, delete; manual ownership and save roundtrip', () => {
  const doc = flatCity('Edit'), h = createCityHistory();
  const placed = apply(doc, h, planPlaceObject(doc, catalog, candidate('palm-tree-a307da', -30, -30)));
  const id = placed.placement.id;
  assert.equal(doc.placements[0].origin, 'manual');
  assert.equal(protectedFromZoning(doc.placements[0]), true);
  apply(doc, h, planMoveObject(doc, catalog, id, P(-20, -30)));
  assert.deepEqual(doc.placements[0].point, P(-20, -30));
  apply(doc, h, planRotateObject(doc, catalog, id, Math.PI / 12));
  assert.ok(Math.abs(doc.placements[0].yaw - Math.PI / 12) < 1e-9);
  apply(doc, h, planScaleObject(doc, catalog, id, 1.5));
  assert.equal(doc.placements[0].scale, 1.5);
  const copy = apply(doc, h, planDuplicateObject(doc, catalog, id));
  assert.equal(doc.placements.length, 2);
  assert.notEqual(copy.placement.id, id);
  // Actor marker and vehicle spawn roles persist as metadata, inert in editor.
  apply(doc, h, planPlaceObject(doc, catalog,
    candidate('arched-black-cat-407cf6', 30, 30, { role: 'actor-marker' })));
  apply(doc, h, planPlaceObject(doc, catalog,
    candidate('family-minivan-924de0', 50, 30, { role: 'vehicle-spawn' })));
  const roundtrip = readCityJSON(cityJSON(doc));
  assert.deepEqual(roundtrip.placements, doc.placements);
  assert.deepEqual(roundtrip.placements.map(p => p.role).sort(),
    ['actor-marker', 'static', 'static', 'vehicle-spawn']);
  apply(doc, h, planDeleteObject(doc, copy.placement.id));
  assert.equal(doc.placements.length, 3);
  h.undo(doc); assert.equal(doc.placements.length, 4);
  h.redo(doc); assert.equal(doc.placements.length, 3);
  // Unknown asset / unsupported role are explicit errors, nothing placed.
  assert.match(planPlaceObject(doc, catalog, candidate('nope')).error, /Unknown/);
  assert.match(planPlaceObject(doc, catalog,
    candidate('palm-tree-a307da', 90, 90, { role: 'vehicle-spawn' })).error, /does not support/);
});

test('F137 generated road fixture override and suppression survive regeneration', () => {
  const doc = flatCity('Fixture'), h = createCityHistory();
  apply(doc, h, planRoads(doc, [[P(-80, 0), P(80, 0)]], 'local'));
  const fixtures = doc.placements.filter(p => p.role === 'road-fixture');
  assert.ok(fixtures.length > 2);
  const fixture = fixtures[0];
  // Move a generated lamp: suppression + manual copy, stable manual identity.
  const moved = apply(doc, h, planMoveObject(doc, catalog, fixture.id,
    P(fixture.point.x, fixture.point.z + 14)));
  assert.ok(doc.roadFurnitureSuppressions.includes(fixture.id));
  assert.equal(moved.placement.origin, 'manual');
  assert.equal(moved.placement.role, 'static');
  assert.ok(!doc.placements.some(p => p.id === fixture.id));
  // Regeneration (road edit) neither resurrects nor duplicates it.
  const regenerated = roadFurniture(doc, doc.roadEdges, doc.roadNodes);
  assert.ok(!regenerated.some(p => p.id === fixture.id));
  apply(doc, h, planRoads(doc, [[P(-80, 80), P(80, 80)]], 'local',
    p => catalog.get(p.assetId)?.footprint ?? null));
  assert.ok(!doc.placements.some(p => p.id === fixture.id));
  assert.equal(doc.placements.filter(p => p.id === moved.placement.id).length, 1);
  // Delete another fixture: suppression persists through save roundtrip.
  const other = doc.placements.find(p => p.role === 'road-fixture');
  apply(doc, h, planDeleteObject(doc, other.id));
  assert.ok(readCityJSON(cityJSON(doc)).roadFurnitureSuppressions.includes(other.id));
  assert.ok(!roadFurniture(doc, doc.roadEdges, doc.roadNodes).some(p => p.id === other.id));
  h.undo(doc);
  assert.ok(doc.placements.some(p => p.id === other.id));
});

test('F137 line and seeded area brushes are deterministic single transactions', () => {
  const doc = flatCity('Brush'), h = createCityHistory();
  const line = apply(doc, h, planLineObjects(doc, catalog,
    { assetId: 'cobra-head-street-light-3e25b8', yaw: 0, scale: 1, role: 'static' },
    P(-60, -60), P(60, -60), 20));
  assert.equal(line.placed, 7);
  assert.equal(doc.placements.length, 7);
  h.undo(doc); assert.equal(doc.placements.length, 0);
  h.redo(doc); assert.equal(doc.placements.length, 7);

  const scatter = () => {
    const fresh = flatCity('Scatter');
    const plan = planAreaObjects(fresh, catalog,
      { assetId: 'palm-tree-a307da', yaw: 0, scale: 1, role: 'static' }, P(0, 40), 32, 4242);
    assert.equal(plan.error, null, plan.error);
    return plan.ops.map(op => op.value);
  };
  const first = scatter(), second = scatter();
  assert.ok(first.length > 4, 'seeded scatter places several palms');
  assert.deepEqual(first, second, 'same seed, same scatter');
  assert.ok(first.every(p => Math.hypot(p.point.x, p.point.z - 40) <= 32));
  const applied = apply(doc, h, planAreaObjects(doc, catalog,
    { assetId: 'palm-tree-a307da', yaw: 0, scale: 1, role: 'static' }, P(0, 40), 32, 4242));
  assert.equal(applied.placed, first.length);
  h.undo(doc);
  assert.equal(doc.placements.length, 7, 'one undo removes the whole scatter');
});
