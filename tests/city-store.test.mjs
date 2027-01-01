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
  assert.match(byId['legacy-corrupt'].spawnReason, /corrupt.*export the raw data or delete/);
  assert.equal(byId['legacy-corrupt'].corrupt, true);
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

test('F147 import always creates a new identity and never inherits orphan progress', async () => {
  const { createCityProgressStore, cityProgressKey } =
    await import('../src/editor/city-progress.ts');
  const storage = new Map();
  const port = {
    getItem: k => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: k => storage.delete(k),
  };
  // Orphan legacy progress of a deleted city with the file's id: $1,234.
  port.setItem(cityProgressKey('deleted-city'), JSON.stringify({
    version: 1, cityId: 'deleted-city', revision: 9, place: { x: 1, z: 1 },
    balance: 1234, health: 90, dayOffset: 300, updatedAt: 1,
  }));
  const backend = createMemoryCityBackend();
  const repo = createCityRepository(backend, () => 5);
  const file = landCity('deleted-city');
  file.revision = 9;
  const imported = await repo.importJSON(cityJSON(file));
  assert.notEqual(imported.id, 'deleted-city');
  assert.equal(imported.revision, 1);
  const store = createCityProgressStore(backend, () => port, imported.id);
  assert.equal(await store.load(), null, 'imported city starts without progress');
  assert.ok(storage.has(cityProgressKey('deleted-city')), 'orphan untouched');
  // Rename keeps the identity (and therefore the progress).
  const renamed = await repo.rename(imported.id, 'Renamed');
  assert.equal(renamed.id, imported.id);
});

test('F147 IndexedDB writes resolve on transaction completion, not request success', async () => {
  const factory = createFakeIndexedDb();
  const backend = createIndexedDbCityBackend(factory);
  const repo = createCityRepository(backend, () => 1000);
  const doc = landCity('tx-city');
  await repo.create(doc);
  const before = await backend.read('tx-city');

  // Quota abort after the put requests succeeded: save must reject and
  // primary + backup + summary must stay exactly as before.
  const quota = Error('quota exceeded'); quota.name = 'QuotaExceededError';
  factory.abortNextTransaction(quota);
  doc.name = 'Should not persist'; doc.revision++;
  await assert.rejects(repo.save(doc, 1), /quota exceeded/);
  assert.deepEqual(await backend.read('tx-city'), before);
  assert.equal((await repo.list())[0].name, 'tx-city');

  factory.abortNextTransaction(Error('AbortError: injected'));
  await assert.rejects(repo.remove('tx-city'), /AbortError/);
  assert.deepEqual(await backend.read('tx-city'), before, 'delete rolled back');
  assert.equal((await repo.list()).length, 1);

  // Without injection the same operations commit.
  await repo.save(doc, 1);
  assert.equal((await repo.list())[0].name, 'Should not persist');
  await repo.remove('tx-city');
  assert.equal(await backend.read('tx-city'), null);
  assert.equal((await repo.list()).length, 0);
});

test('F147 backend transact: serialized read-modify-write, add constraint, rollback', async () => {
  for (const backend of [createMemoryCityBackend(),
    createIndexedDbCityBackend(createFakeIndexedDb())]) {
    await backend.transact(['progress'], 'readwrite', tx =>
      tx.put('progress', { cityId: 'c', generation: 1, checkpoint: null, updatedAt: 1 }));
    // Two interleaved CAS bodies: the second must observe the first
    // commit and lose, never read the stale generation.
    const cas = expected => backend.transact(['progress'], 'readwrite', async tx => {
      const row = await tx.get('progress', 'c');
      if (row.generation !== expected) return 'conflict';
      await tx.put('progress', { ...row, generation: expected + 1 });
      return 'won';
    });
    assert.deepEqual(await Promise.all([cas(1), cas(1)]), ['won', 'conflict']);
    assert.equal((await backend.readProgress('c')).generation, 2);
    // add() inserts only.
    await assert.rejects(backend.transact(['progress'], 'readwrite', tx =>
      tx.add('progress', { cityId: 'c', generation: 9, checkpoint: null, updatedAt: 2 })),
      /ConstraintError/);
    assert.equal((await backend.readProgress('c')).generation, 2, 'failed add rolled back');
    // A throwing body rolls back its earlier writes.
    await assert.rejects(backend.transact(['progress'], 'readwrite', async tx => {
      await tx.put('progress', { cityId: 'c', generation: 99, checkpoint: null, updatedAt: 3 });
      throw Error('body failed');
    }), /body failed/);
    assert.equal((await backend.readProgress('c')).generation, 2);
  }
});

test('F147 document CAS: equal-revision tabs conflict instead of clobbering', async () => {
  for (const backend of [createMemoryCityBackend(),
    createIndexedDbCityBackend(createFakeIndexedDb())]) {
    const repoA = createCityRepository(backend, () => 1000);
    const repoB = createCityRepository(backend, () => 1000);
    await repoA.create(landCity('cas-city'));
    const a = (await repoA.load('cas-city')).doc;
    const b = (await repoB.load('cas-city')).doc;
    a.name = 'Tab A'; a.revision++;
    b.name = 'Tab B'; b.revision++;
    await repoA.save(a, 1);
    // Same revision number, different content: must not silently win.
    await assert.rejects(repoB.save(b, 1), /changed in another tab/);
    assert.equal((await repoA.load('cas-city')).doc.name, 'Tab A');
    // Deleted in another tab: save conflicts, city stays deleted.
    await repoA.remove('cas-city');
    await assert.rejects(repoB.save(b, 2), /deleted in another tab/);
    assert.equal(await repoA.load('cas-city'), null);
    assert.equal((await repoA.list()).length, 0);
  }
});

test('F147 create race: exactly one add wins', async () => {
  for (const backend of [createMemoryCityBackend(),
    createIndexedDbCityBackend(createFakeIndexedDb())]) {
    const repo = createCityRepository(backend, () => 1000);
    const results = await Promise.allSettled([
      repo.create(landCity('race-city', 'One')),
      repo.create(landCity('race-city', 'Two')),
    ]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.match(results.find(r => r.status === 'rejected').reason.message, /already exists/);
    assert.equal((await repo.list()).length, 1);
  }
});

test('F147 summary refresh never resurrects a deleted city', async () => {
  const backend = createMemoryCityBackend();
  const plain = createCityRepository(backend, () => 1000);
  const doc = landCity('refresh-city');
  doc.placements.push({
    id: 'house-1', assetId: 'legacy:house', point: { x: 8, z: 0 },
    yaw: 0, scale: 1, origin: 'manual', parcelId: null, role: 'static',
  });
  await plain.create(doc);
  assert.equal((await plain.list())[0].spawnStatus, 'unknown');
  // Refresh (validator repo) racing a delete: whichever order the
  // transactions serialize in, no summary may survive the delete.
  const editor = createCityRepository(backend, () => 1000, () => ({ ok: true }));
  await Promise.all([editor.list(), plain.remove('refresh-city')]);
  assert.deepEqual(await plain.list(), []);
  assert.equal(await backend.read('refresh-city'), null);
});

test('F147 recovery repair: corrupt primary rev2, backup rev1, repair rev3', async () => {
  for (const backend of [createMemoryCityBackend(),
    createIndexedDbCityBackend(createFakeIndexedDb())]) {
    const repo = createCityRepository(backend, () => 1000);
    const doc = landCity('repair-city', 'Original');
    await repo.create(doc);
    const edited = structuredClone(doc);
    edited.name = 'Edited'; edited.revision = 2;
    await repo.save(edited, 1);
    // Corrupt the primary in place (rev2), backup holds rev1.
    const stored = await backend.read('repair-city');
    const backupBytes = stored.backup;
    assert.equal(JSON.parse(backupBytes).revision, 1);
    await backend.transact(['cities'], 'readwrite', tx =>
      tx.put('cities', { ...stored, json: '{"version":2,"broken":true}' }));
    const loaded = await repo.load('repair-city');
    assert.equal(loaded.recovered, true);
    assert.equal(loaded.primaryRevision, 2);
    assert.equal(loaded.backupRevision, 1);
    assert.equal(loaded.doc.name, 'Original');
    // Repair without any edit: not a no-op, lands at rev3.
    const repaired = await repo.saveRecovered(loaded.doc, loaded.primaryRevision);
    assert.equal(repaired.revision, 3);
    const after = await backend.read('repair-city');
    assert.equal(JSON.parse(after.json).revision, 3);
    assert.equal(after.backup, backupBytes, 'backup byte-identical');
    assert.equal(after.summary.revision, 3);
    assert.equal(after.summary.recovered, undefined, 'summary no longer recovered');
    assert.equal((await repo.load('repair-city')).recovered, false);
  }
});

test('F147 recovery repair conflict writes nothing; corrupt primary never rotates into backup', async () => {
  const backend = createMemoryCityBackend();
  const repo = createCityRepository(backend, () => 1000);
  const doc = landCity('repair-conflict', 'Original');
  await repo.create(doc);
  const edited = structuredClone(doc);
  edited.revision = 2;
  await repo.save(edited, 1);
  const stored = await backend.read('repair-conflict');
  await backend.transact(['cities'], 'readwrite', tx =>
    tx.put('cities', { ...stored, json: 'corrupt-primary' }));
  const loaded = await repo.load('repair-conflict');
  // Wrong expected primary revision: visible conflict, bytes unchanged.
  const before = await backend.read('repair-conflict');
  await assert.rejects(repo.saveRecovered(loaded.doc, 99), /changed in another tab/);
  assert.deepEqual(await backend.read('repair-conflict'), before);
  // Defense in depth: a plain CAS save over the corrupt primary keeps
  // the last-known-good backup instead of rotating corruption into it.
  const forced = structuredClone(loaded.doc);
  forced.revision = 3;
  await repo.save(forced, 2);
  const after = await backend.read('repair-conflict');
  assert.equal(after.backup, before.backup, 'backup preserved');
  assert.equal(JSON.parse(after.json).revision, 3);
  // Repair after someone already repaired: conflict, nothing written.
  await assert.rejects(repo.saveRecovered(loaded.doc, 2), /changed in another tab/);
});

test('F147 rename of a recovered city repairs; both-corrupt exports raw', async () => {
  const backend = createMemoryCityBackend();
  const repo = createCityRepository(backend, () => 1000);
  const doc = landCity('rename-recovered', 'Original');
  await repo.create(doc);
  const edited = structuredClone(doc);
  edited.revision = 2;
  await repo.save(edited, 1);
  const stored = await backend.read('rename-recovered');
  await backend.transact(['cities'], 'readwrite', tx =>
    tx.put('cities', { ...stored, json: 'corrupt-primary' }));
  const renamed = await repo.rename('rename-recovered', 'Renamed');
  assert.equal(renamed.name, 'Renamed');
  assert.equal(renamed.revision, 3, 'max(primary 2, backup 1) + 1');
  const after = await backend.read('rename-recovered');
  assert.equal(after.backup, stored.backup, 'backup byte-identical');
  assert.equal((await repo.load('rename-recovered')).recovered, false);

  // Both corrupt: honest error, raw export carries both byte strings.
  await backend.transact(['cities'], 'readwrite', tx =>
    tx.put('cities', { ...after, json: 'corrupt-a', backup: 'corrupt-b' }));
  await assert.rejects(repo.load('rename-recovered'),
    /corrupt \(primary and backup\)\. Export the raw data or delete/);
  const raw = JSON.parse(await repo.exportRaw('rename-recovered'));
  assert.equal(raw.json, 'corrupt-a');
  assert.equal(raw.backup, 'corrupt-b');
});

test('F147 downgrade open raises VersionError, data intact, rollback read works', async () => {
  const factory = createFakeIndexedDb();
  const repo = createCityRepository(createIndexedDbCityBackend(factory), () => 1000);
  await repo.create(landCity('downgrade-city'));
  const rawOpen = version => new Promise((resolve, reject) => {
    const req = version === undefined
      ? factory.open('openvice-cities') : factory.open('openvice-cities', version);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  // Pre-F147 (v1) and first F147 (v3) builds cannot open the v4 DB.
  await assert.rejects(rawOpen(1), /VersionError/);
  await assert.rejects(rawOpen(3), /VersionError/);
  // Rollback build: versionless open, cities store only, progress untouched.
  const db = await rawOpen(undefined);
  assert.equal(db.version, 4);
  const rows = await new Promise((resolve, reject) => {
    const tx = db.transaction(['cities'], 'readonly');
    const req = tx.objectStore('cities').getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].summary.id, 'downgrade-city');
  db.close();
  // Current build still reads everything; nothing was deleted.
  assert.equal((await repo.list()).length, 1);
  assert.ok(await repo.load('downgrade-city'));
});

test('F147 VersionError surfaces the scoped newer-version message', async () => {
  const factory = createFakeIndexedDb();
  // Simulate a future DB version, then open with this build (v4).
  const future = await new Promise((resolve, reject) => {
    const req = factory.open('openvice-cities', 99);
    req.onupgradeneeded = () => req.result.createObjectStore('cities', { keyPath: 'summary.id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  future.close();
  const backend = createIndexedDbCityBackend(factory);
  await assert.rejects(backend.list(),
    /Saved maps were created by a newer version of the game and are still stored — update the game to open them\. Do not delete site data\./);
});
