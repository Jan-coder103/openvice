import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import prefabMetadata from '../src/assets/catalog-prefab-bounds.json' with { type: 'json' };
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createAssetRegistry } from '../src/assets/index.ts';
import { renderedPrefabArt } from '../src/rendering/prefab-parts.ts';
import { prefabArt } from '../src/world/prefab-art.ts';
import { emitPortside } from '../src/world/portside.ts';

const manifest = JSON.parse(await readFile(new URL('../public/models/manifest.json', import.meta.url), 'utf8'));
const registry = createAssetRegistry(manifest);
const catalog = createEditorCatalog(registry);

test('F132 indexes the reviewed manifest and procedural recipes exactly once', () => {
  assert.equal(catalog.entries.length, registry.models.length);
  assert.deepEqual(Object.keys({ ...prefabArt, ...renderedPrefabArt }).sort(),
    registry.models.filter(model => model.licenseEvidence === 'original-openvice-prefab-owner-approved')
      .map(model => model.id).sort());
  for (const asset of registry.models) {
    const entry = catalog.get(asset.id);
    assert.deepEqual(entry.source, { kind: 'model', modelId: asset.id });
    assert.equal(entry.thumbnail.source, entry.source);
    assert.ok(entry.dimensions.every(value => Number.isFinite(value) && value >= 0));
    assert.ok(entry.dimensions.some(value => value > 0));
    assert.ok(Object.isFrozen(entry) && Object.isFrozen(entry.dimensions));
  }
  assert.equal(catalog.get('unregistered'), undefined);
  assert.equal(catalog.search('MINIVAN land', 'vehicles/land')[0]?.id, 'family-minivan-924de0');
  assert.deepEqual(catalog.get('family-minivan-924de0').roles, ['static', 'vehicle-spawn']);
  assert.deepEqual(catalog.get('arched-black-cat-407cf6').roles, ['static', 'actor-marker']);
  assert.equal(catalog.get('procedural-house').collision.kind, 'authored-boxes');
});

test('F132 refuses measured geometry bound to different model bytes', () => {
  const changed = structuredClone(manifest);
  changed.models[0].sha256 = '0'.repeat(64);
  changed.models[0].redistribution.sha256 = changed.models[0].sha256;
  assert.throws(() => createEditorCatalog(createAssetRegistry(changed)), /Missing current catalog bounds/);
});

test('F132 warehouse export preserves authored faces, roof grouping and open entrances', () => {
  const all = new Set();
  emitPortside((...face) => all.add(JSON.stringify(face.slice(0, 4))));
  let count = 0;
  let roofCount = 0;
  prefabArt['procedural-warehouse-shell'].emit((a, b, c, color, slot) => {
    count++;
    if (slot === 'roof') roofCount++;
    const world = ([x, y, z]) => [x + 262.5, y, z - 164.5];
    assert.ok(all.has(JSON.stringify([world(a), world(b), world(c), color])));
  });
  assert.ok(count > roofCount && roofCount > 0 && count < all.size);
  const warehouse = catalog.get('procedural-warehouse-shell');
  assert.equal(warehouse.access.length, 2);
  assert.equal(warehouse.collision.kind, 'authored-boxes');
  const insideBox = (point, box) => point.every((value, axis) => value >= box.min[axis] && value <= box.max[axis]);
  for (const point of [[-.25, 1, 6.8], [9.9, 1, 5]]) {
    assert.ok(!warehouse.collision.boxes.some(box => insideBox(point, box)));
  }
});

test('F132 gives every source finite local placement geometry and an explicit support policy', () => {
  for (const entry of catalog.entries) {
    assert.ok(entry.placementProfiles.length > 0, entry.id);
    assert.ok(entry.footprint.minX <= entry.footprint.maxX, entry.id);
    assert.ok(entry.footprint.minZ <= entry.footprint.maxZ, entry.id);
    for (const profile of entry.placementProfiles) {
      assert.ok(profile.surfaces.length > 0 && profile.maxSlopeDegrees >= 0, entry.id);
      if (profile.support === 'waterline') assert.deepEqual(profile.groundMaterials, []);
      else assert.ok(profile.groundMaterials.length > 0, entry.id);
      if (profile.role === 'vehicle-spawn') assert.equal(profile.collision.kind, 'engine-profile');
    }
  }
  const boat = catalog.get('small-fishing-boat-4ac0e3');
  assert.equal(boat.placementProfiles.find(profile => profile.role === 'vehicle-spawn').support, 'waterline');
  const ship = catalog.get('procedural-coast-guard-rescue-ship');
  assert.deepEqual(ship.roles, ['static']);
  assert.deepEqual(ship.surfaces, ['water']);
  assert.equal(catalog.get('procedural-sunline-diner').interior, 'sunline-diner');
  assert.equal(catalog.get('procedural-house').parameters.styleCount, 6);
  assert.equal(catalog.get('procedural-warehouse-shell').zoning.kind, 'industrial');
});

test('F132 resolves a hash-matched reviewed prefab under the same catalog identity', () => {
  const id = 'procedural-house';
  const original = { ...manifest, models: manifest.models.filter(model => model.id !== id) };
  const draft = createEditorCatalog(createAssetRegistry(original));
  assert.equal(draft.entries.length, catalog.entries.length);
  assert.deepEqual(draft.get(id).source, { kind: 'procedural', recipe: id });
  assert.deepEqual(catalog.get(id).source, { kind: 'model', modelId: id });
  assert.deepEqual(draft.get(id).placementProfiles, catalog.get(id).placementProfiles);

  const changed = structuredClone(manifest);
  const approved = changed.models.find(model => model.id === id);
  assert.equal(approved.sha256, prefabMetadata[id].sha256);
  approved.sha256 = approved.redistribution.sha256 = 'f'.repeat(64);
  assert.throws(() => createEditorCatalog(createAssetRegistry(changed)), /Approved prefab does not match/);
});
