import test from 'node:test';
import assert from 'node:assert/strict';
import { createCity, cityJSON } from '../src/editor/city.ts';
import {
  createCityRepository, createIndexedDbCityBackend, createMemoryCityBackend,
} from '../src/editor/city-store.ts';
import { createFakeIndexedDb, seedLegacyCities } from './fake-indexeddb.mjs';

// Flat grass tile at the centre of a 512 m city (cells 64..79).
function landCity(id, name = id) {
  const doc = createCity(512, name, 7, id);
  for (let tx = 3; tx <= 5; tx++) for (let tz = 3; tz <= 5; tz++)
    doc.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(1) });
  doc.spawn = { x: 0, z: 0 };
  return doc;
}
const legacyRecord = (doc, overrides = {}) => ({
  summary: {
    id: doc.id, name: doc.name, extent: doc.extent,
    revision: doc.revision, updatedAt: 1000, ...overrides,
  },
  json: cityJSON(doc), backup: null,
});

test('F147 legacy v1 upgrade validates primary/backup instead of disabling every map', async () => {
  const factory = createFakeIndexedDb();
  const ready = landCity('legacy-ready');
  const unchecked = landCity('legacy-unchecked');
  unchecked.placements.push({
    id: 'house-1', assetId: 'legacy:house', point: { x: 8, z: 0 },
    yaw: 0, scale: 1, origin: 'manual', parcelId: null, role: 'static',
  });
  const missing = landCity('legacy-missing'); missing.spawn = null;
  const wet = landCity('legacy-wet'); wet.spawn = { x: -200, z: -200 };
  const steep = landCity('legacy-steep');
  steep.spawn = { x: 63, z: 0 };
  for (const tile of steep.tiles) if (tile.tx >= 5) tile.heights = Array(289).fill(11);
  const recoveredDoc = landCity('legacy-recovered');
  const recovered = legacyRecord(recoveredDoc);
  recovered.backup = recovered.json; recovered.json = '{"version":2,"broken":true}';
  const corrupt = legacyRecord(landCity('legacy-corrupt'));
  corrupt.json = 'not json'; corrupt.backup = '{"version":99}';
  const stale = legacyRecord(landCity('legacy-stale', 'Fresh name'), { name: 'Stale name', revision: 99 });
  await seedLegacyCities(factory, [
    legacyRecord(ready), legacyRecord(unchecked), legacyRecord(missing),
    legacyRecord(wet), legacyRecord(steep), recovered, corrupt, stale,
  ]);

  const repo = createCityRepository(createIndexedDbCityBackend(factory));
  const byId = Object.fromEntries((await repo.list()).map(s => [s.id, s]));
  assert.equal(byId['legacy-ready'].spawnStatus, 'ready');
  // Catalog footprint unchecked: selectable 'unknown', never false-ready/missing.
  assert.equal(byId['legacy-unchecked'].spawnStatus, 'unknown');
  assert.match(byId['legacy-unchecked'].spawnReason, /select to validate/);
  assert.equal(byId['legacy-missing'].spawnStatus, 'missing');
  assert.match(byId['legacy-missing'].spawnReason, /City editor/);
  assert.equal(byId['legacy-wet'].spawnStatus, 'invalid');
  assert.match(byId['legacy-wet'].spawnReason, /water/);
  assert.equal(byId['legacy-steep'].spawnStatus, 'invalid');
  assert.match(byId['legacy-steep'].spawnReason, /flatter dry ground/);
  assert.equal(byId['legacy-recovered'].spawnStatus, 'unknown');
  assert.equal(byId['legacy-recovered'].recovered, true);
  assert.match(byId['legacy-recovered'].spawnReason, /Recovered from backup.*save to repair/);
  assert.equal(byId['legacy-corrupt'].spawnStatus, 'invalid');
  assert.match(byId['legacy-corrupt'].spawnReason, /corrupt.*repair or delete/);
  // Stale summary fields refreshed from the document.
  assert.equal(byId['legacy-stale'].name, 'Fresh name');
  assert.equal(byId['legacy-stale'].revision, stale.json ? JSON.parse(stale.json).revision : 0);
  assert.equal(byId['legacy-stale'].spawnStatus, 'ready');

  // Afterwards the list is summary-only: no city JSON is read again.
  const readsAfterUpgrade = factory.stats.storeReads.cities ?? 0;
  await repo.list();
  assert.equal(factory.stats.storeReads.cities ?? 0, readsAfterUpgrade);
});

test('F147 unknown summaries refresh once when a catalog validator exists', async () => {
  const factory = createFakeIndexedDb();
  const doc = landCity('legacy-obstructed');
  doc.placements.push({
    id: 'house-1', assetId: 'legacy:house', point: { x: 0, z: 0 },
    yaw: 0, scale: 1, origin: 'manual', parcelId: null, role: 'static',
  });
  await seedLegacyCities(factory, [legacyRecord(doc)]);
  const backend = createIndexedDbCityBackend(factory);
  // Menu list without catalog: selectable unknown.
  assert.equal((await createCityRepository(backend).list())[0].spawnStatus, 'unknown');
  // Editor list with the full validator: exact status, persisted.
  const validate = d => d.placements.some(p => p.point.x === d.spawn.x && p.point.z === d.spawn.z)
    ? { ok: false, error: 'The start point is inside a placed object. Move it clear.' }
    : { ok: true };
  const editorRepo = createCityRepository(backend, Date.now, validate);
  const refreshed = (await editorRepo.list())[0];
  assert.equal(refreshed.spawnStatus, 'invalid');
  assert.match(refreshed.spawnReason, /inside a placed object/);
  const reads = factory.stats.storeReads.cities ?? 0;
  assert.equal((await editorRepo.list())[0].spawnStatus, 'invalid');
  assert.equal(factory.stats.storeReads.cities ?? 0, reads, 'second list is summary-only');
});

test('F147 save-time summary is exact with a validator, unknown without one', async () => {
  const obstructed = landCity('save-obstructed');
  obstructed.placements.push({
    id: 'house-1', assetId: 'legacy:house', point: { x: 0, z: 0 },
    yaw: 0, scale: 1, origin: 'manual', parcelId: null, role: 'static',
  });
  const plain = createCityRepository(createMemoryCityBackend(), () => 5);
  await plain.create(structuredClone(obstructed));
  assert.equal((await plain.list())[0].spawnStatus, 'unknown');
  const exact = createCityRepository(createMemoryCityBackend(), () => 5,
    () => ({ ok: false, error: 'The start point is inside a placed object. Move it clear.' }));
  await exact.create(structuredClone(obstructed));
  const summary = (await exact.list())[0];
  assert.equal(summary.spawnStatus, 'invalid');
  assert.match(summary.spawnReason, /inside a placed object/);
});
