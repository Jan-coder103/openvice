import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityProgressStore, cityProgressKey } from '../src/editor/city-progress.ts';
import {
  createCityRepository, createIndexedDbCityBackend, createMemoryCityBackend,
} from '../src/editor/city-store.ts';
import { createCity } from '../src/editor/city.ts';
import { createFakeIndexedDb } from './fake-indexeddb.mjs';

const memoryStorage = () => {
  const map = new Map();
  return {
    map,
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
};
const progress = (cityId, balance = 50) => ({
  version: 2, cityId, revision: 3, place: { x: 4, z: -8 },
  balance, health: 80, dayOffset: 120, updatedAt: 1000, vehicle: null,
});
const fresh = cityId => ({
  version: 2, cityId, revision: 3, place: null,
  balance: 0, health: 100, dayOffset: 180, updatedAt: 2000, vehicle: null,
});
const savedVehicle = {
  placementId: 'car-1', x: 12.5, z: -30, yaw: 1.2, fuel: .42, integrity: .7,
};
async function backendWithCity(backend, id = 'city-a') {
  const repo = createCityRepository(backend, () => 1000);
  const doc = createCity(512, id, 1, id);
  doc.spawn = { x: 0, z: 0 };
  await repo.create(doc);
  return repo;
}
const bothBackends = () => [createMemoryCityBackend(),
  createIndexedDbCityBackend(createFakeIndexedDb())];

test('F147 per-city progress: IndexedDB row, original save sentinel untouched', async () => {
  const storage = memoryStorage();
  storage.setItem('openvice.progress', '{"original":true}');
  const backend = createMemoryCityBackend();
  await backendWithCity(backend);
  const store = createCityProgressStore(backend, () => storage, 'city-a');
  assert.equal(await store.load(), null);
  assert.equal(await store.write(progress('city-a')), true);
  assert.equal(storage.getItem('openvice.progress'), '{"original":true}');
  assert.equal(storage.getItem(cityProgressKey('city-a')), null,
    'new checkpoints never go to localStorage');
  const again = createCityProgressStore(backend, () => storage, 'city-a');
  assert.equal((await again.load()).balance, 50);
  // Another city (copy/import gets a new id) inherits nothing.
  await backendWithCity(backend, 'city-b');
  const copy = createCityProgressStore(backend, () => storage, 'city-b');
  assert.equal(await copy.load(), null);
  assert.equal(await store.write(progress('city-b')), false, 'foreign id rejected');
});

test('F147 legacy localStorage checkpoint migrates create-if-absent, key removed after commit', async () => {
  for (const backend of bothBackends()) {
    const storage = memoryStorage();
    await backendWithCity(backend);
    storage.setItem(cityProgressKey('city-a'), JSON.stringify(progress('city-a', 777)));
    // Two tabs load at once: one migrates, the other adopts the row.
    const a = createCityProgressStore(backend, () => storage, 'city-a');
    const b = createCityProgressStore(backend, () => storage, 'city-a');
    const [loadedA, loadedB] = await Promise.all([a.load(), b.load()]);
    assert.equal(loadedA.balance, 777);
    assert.equal(loadedB.balance, 777);
    assert.equal(storage.getItem(cityProgressKey('city-a')), null, 'legacy key removed');
    const record = await backend.readProgress('city-a');
    assert.equal(record.generation, 1);
    assert.equal(record.checkpoint.balance, 777);
    // Both adopted generation 1: first write wins, second conflicts.
    assert.equal(await a.write(progress('city-a', 800)), true);
    assert.equal(await b.write(progress('city-a', 900)), false);
    assert.equal(b.status(), 'conflicted');
    assert.equal((await backend.readProgress('city-a')).checkpoint.balance, 800);
  }
});

test('F147 corrupt legacy progress is unreadable until explicit reset', async () => {
  const storage = memoryStorage();
  const backend = createMemoryCityBackend();
  await backendWithCity(backend);
  storage.setItem(cityProgressKey('city-a'), '{"version":99}');
  const store = createCityProgressStore(backend, () => storage, 'city-a');
  assert.equal(await store.load(), null);
  assert.equal(store.status(), 'unreadable');
  assert.equal(await store.write(progress('city-a')), false);
  assert.equal(storage.getItem(cityProgressKey('city-a')), '{"version":99}',
    'corrupt legacy bytes kept until reset');
  assert.equal(await backend.readProgress('city-a'), null);
  assert.equal(await store.reset(fresh('city-a')), true);
  assert.equal(storage.getItem(cityProgressKey('city-a')), null);
  assert.equal(await store.write(progress('city-a')), true);
});

test('F147 corrupt stored checkpoint is unreadable until reset at its generation', async () => {
  const backend = createMemoryCityBackend();
  await backendWithCity(backend);
  const store = createCityProgressStore(backend, null, 'city-a');
  await store.load();
  await store.write(progress('city-a'));
  backend.progress.get('city-a').checkpoint = { version: 99 };
  const again = createCityProgressStore(backend, null, 'city-a');
  assert.equal(await again.load(), null);
  assert.equal(again.status(), 'unreadable');
  assert.equal(await again.write(progress('city-a', 1)), false);
  assert.equal(await again.reset(fresh('city-a')), true);
  assert.equal((await backend.readProgress('city-a')).generation, 2);
});

test('F147 two progress stores interleaved: stale tab conflicts, never overwrites', async () => {
  for (const backend of bothBackends()) {
    await backendWithCity(backend);
    const a = createCityProgressStore(backend, null, 'city-a');
    const b = createCityProgressStore(backend, null, 'city-a');
    await a.load(); await b.load();
    assert.equal(await a.write(progress('city-a', 100)), true);
    assert.equal(await b.write(progress('city-a', 200)), false);
    assert.equal(b.status(), 'conflicted');
    // Terminal: later writes and resets from the stale tab do nothing.
    assert.equal(await b.write(progress('city-a', 300)), false);
    assert.equal(await b.reset(fresh('city-a')), false);
    assert.equal((await backend.readProgress('city-a')).checkpoint.balance, 100);
    // The winning tab keeps saving.
    assert.equal(await a.write(progress('city-a', 101)), true);
    assert.equal((await backend.readProgress('city-a')).generation, 2);
  }
});

test('F147 delete tombstone: stale write/reset fail, nothing resurrects', async () => {
  for (const backend of bothBackends()) {
    const repo = await backendWithCity(backend);
    const store = createCityProgressStore(backend, null, 'city-a');
    await store.load();
    await store.write(progress('city-a', 500));
    await repo.remove('city-a');
    const tombstone = await backend.readProgress('city-a');
    assert.equal(tombstone.deleted, true);
    assert.equal(tombstone.checkpoint, null);
    assert.equal(tombstone.generation, 2);
    assert.equal(await store.write(progress('city-a', 600)), false);
    assert.equal(store.status(), 'deleted');
    assert.equal(await store.reset(fresh('city-a')), false);
    assert.equal(await repo.load('city-a'), null, 'city stays deleted');
    assert.deepEqual(await repo.list(), [], 'summary stays deleted');
    assert.equal((await backend.readProgress('city-a')).deleted, true);
    // A fresh session for the dead id also sees deleted, not fresh.
    const late = createCityProgressStore(backend, null, 'city-a');
    assert.equal(await late.load(), null);
    assert.equal(late.status(), 'deleted');
  }
});

test('F147 reset invalidates the other tab; session adopts the new generation', async () => {
  const backend = createMemoryCityBackend();
  await backendWithCity(backend);
  const a = createCityProgressStore(backend, null, 'city-a');
  const b = createCityProgressStore(backend, null, 'city-a');
  await a.load(); await b.load();
  await a.write(progress('city-a', 500));
  // b is stale already; a resets and keeps writing from the fresh row.
  assert.equal(await a.reset(fresh('city-a')), true);
  assert.equal((await backend.readProgress('city-a')).checkpoint.balance, 0);
  assert.equal(await a.write(progress('city-a', 10)), true);
  assert.equal(await b.write(progress('city-a', 999)), false);
  assert.equal(b.status(), 'conflicted');
  assert.equal((await backend.readProgress('city-a')).checkpoint.balance, 10);
  // Reset race from the same generation: exactly one wins.
  const c = createCityProgressStore(backend, null, 'city-a');
  const d = createCityProgressStore(backend, null, 'city-a');
  await c.load(); await d.load();
  const results = await Promise.all([c.reset(fresh('city-a')), d.reset(fresh('city-a'))]);
  assert.deepEqual(results.sort(), [false, true]);
});

test('F147 storage failure does not corrupt city document or original save', async () => {
  const storage = memoryStorage();
  storage.setItem('openvice.progress', 'sentinel');
  const backend = createMemoryCityBackend();
  const repo = await backendWithCity(backend);
  const failing = {
    ...backend,
    transact: () => Promise.reject(Error('quota')),
  };
  const store = createCityProgressStore(failing, () => storage, 'city-a');
  assert.equal(await store.load(), null);
  assert.equal(store.status(), 'unavailable');
  assert.equal(await store.write(progress('city-a')), false);
  assert.equal(storage.getItem('openvice.progress'), 'sentinel');
  assert.ok(await repo.load('city-a'), 'city document intact');
});

test('F147 summary list carries spawn status without loading documents', async () => {
  const backend = createMemoryCityBackend();
  const repo = createCityRepository(backend, () => 2000);
  const noSpawn = createCity(512, 'No spawn', 1, 'city-nospawn');
  await repo.create(noSpawn);
  const ready = createCity(512, 'Ready', 2, 'city-ready');
  ready.spawn = { x: 0, z: 0 };
  for (let tx = 3; tx <= 5; tx++) for (let tz = 3; tz <= 5; tz++)
    ready.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(1) });
  await repo.create(ready);
  const list = await repo.list();
  const byId = Object.fromEntries(list.map(s => [s.id, s]));
  assert.equal(byId['city-nospawn'].spawnStatus, 'missing');
  assert.match(byId['city-nospawn'].spawnReason, /start point/i);
  assert.equal(byId['city-ready'].spawnStatus, 'ready');
  await repo.rename('city-ready', 'Ready Prime');
  assert.equal((await repo.list()).find(s => s.id === 'city-ready').name, 'Ready Prime');
  const copy = await repo.copy('city-ready');
  assert.notEqual(copy.id, 'city-ready');
});

test('F147 reset applies fresh state only after the fresh checkpoint commits', async () => {
  const { resetCityProgress, cityProgressWarning, normalizeLoadedCityProgress } =
    await import('../src/editor/city-progress.ts');
  const backend = createMemoryCityBackend();
  await backendWithCity(backend);
  const store = createCityProgressStore(backend, null, 'city-a');
  await store.load();
  await store.write(progress('city-a', 777));
  // Another tab advances the generation: reset must fail, apply nothing.
  const other = createCityProgressStore(backend, null, 'city-a');
  await other.load();
  await other.write(progress('city-a', 888));
  let applied = 0;
  assert.equal(await resetCityProgress(store, fresh('city-a'), () => applied++), false);
  assert.equal(applied, 0, 'no wallet/health/state mutation on conflict');
  assert.equal(store.status(), 'conflicted');
  assert.equal((await backend.readProgress('city-a')).checkpoint.balance, 888);
  assert.match(cityProgressWarning(store.status()),
    /changed in another tab — this session will not save/);
  assert.match(cityProgressWarning('deleted'),
    /deleted in another tab — this session will not save/);
  assert.equal(cityProgressWarning('ready'), null);
  assert.match(cityProgressWarning('unreadable'), /unreadable.*Reset progress/);
  assert.equal(normalizeLoadedCityProgress(progress('city-a')).respawned, false);
});

test('F147 zero-health checkpoint respawns healed at the authored spawn', async () => {
  const { normalizeLoadedCityProgress } = await import('../src/editor/city-progress.ts');
  const dead = { ...progress('city-a', 321), health: 0 };
  const { progress: loaded, respawned } = normalizeLoadedCityProgress(dead);
  assert.equal(respawned, true);
  assert.equal(loaded.health, 100);
  assert.equal(loaded.place, null);
  assert.equal(loaded.balance, 321, 'balance survives');
  assert.deepEqual(normalizeLoadedCityProgress(null), { progress: null, respawned: false });
});

test('F147 inspect and editor play never get a production progress store', async () => {
  const { progressStoreForPlay } = await import('../src/editor/city-progress.ts');
  const storage = memoryStorage();
  const backend = createMemoryCityBackend();
  await backendWithCity(backend, 'c');
  assert.equal(progressStoreForPlay(
    { mode: 'menu', savesEnabled: false, backend, storage: () => storage, cityId: 'c' }), null,
    '?inspect=1 without save opt-in writes nothing');
  assert.equal(progressStoreForPlay(
    { mode: 'editor', savesEnabled: true, backend, storage: () => storage, cityId: 'c' }), null,
    'editor test Play stays non-writing');
  const store = progressStoreForPlay(
    { mode: 'menu', savesEnabled: true, backend, storage: () => storage, cityId: 'c' });
  await store.load();
  assert.equal(await store.write(progress('c')), true);
});

test('F147 checkpoint support height round-trips, legacy places stay readable', async () => {
  const storage = memoryStorage();
  const backend = createMemoryCityBackend();
  await backendWithCity(backend);
  const store = createCityProgressStore(backend, () => storage, 'city-a');
  await store.load();
  const withHeight = { ...progress('city-a'), place: { x: 20, z: 20, y: 10.25 } };
  assert.equal(await store.write(withHeight), true);
  assert.deepEqual(
    (await createCityProgressStore(backend, () => storage, 'city-a').load()).place,
    { x: 20, z: 20, y: 10.25 });
  // Pre-height legacy checkpoints decode without a level and migrate.
  const backend2 = createMemoryCityBackend();
  await backendWithCity(backend2);
  storage.setItem(cityProgressKey('city-a'), JSON.stringify(progress('city-a')));
  assert.deepEqual(
    (await createCityProgressStore(backend2, () => storage, 'city-a').load()).place,
    { x: 4, z: -8 });
});

test('F147 progress quota abort rolls back; retry at same generation succeeds', async () => {
  const factory = createFakeIndexedDb();
  const backend = createIndexedDbCityBackend(factory);
  await backendWithCity(backend);
  const store = createCityProgressStore(backend, null, 'city-a');
  await store.load();
  assert.equal(await store.write(progress('city-a', 100)), true);
  const quota = Error('quota exceeded'); quota.name = 'QuotaExceededError';
  factory.abortNextTransaction(quota);
  assert.equal(await store.write(progress('city-a', 200)), false);
  assert.equal(store.status(), 'unavailable');
  const record = await backend.readProgress('city-a');
  assert.equal(record.generation, 1, 'aborted write did not advance generation');
  assert.equal(record.checkpoint.balance, 100, 'aborted write rolled back');
  assert.equal(await store.write(progress('city-a', 200)), true, 'retry succeeds');
  assert.equal((await backend.readProgress('city-a')).checkpoint.balance, 200);
});

test('F147 ownership gate: no write/reset before activate, dispose writes nothing', async () => {
  const { createCityProgressWriter } = await import('../src/editor/city-progress.ts');
  const backend = createMemoryCityBackend();
  await backendWithCity(backend);
  const store = createCityProgressStore(backend, null, 'city-a');
  await store.load();
  const writer = createCityProgressWriter(store);
  assert.equal(await writer.request(progress('city-a', 100)), false);
  assert.equal(await writer.flush(progress('city-a', 100)), false);
  assert.equal(await writer.reset(fresh('city-a'), () => {}), false);
  writer.dispose();
  assert.equal(await backend.readProgress('city-a'), null,
    'never-activated session wrote nothing');
  // Activated session writes and flushes.
  const store2 = createCityProgressStore(backend, null, 'city-a');
  await store2.load();
  const writer2 = createCityProgressWriter(store2);
  writer2.activate();
  assert.equal(await writer2.flush(progress('city-a', 100)), true);
  assert.equal((await backend.readProgress('city-a')).checkpoint.balance, 100);
  writer2.dispose();
  assert.equal(await writer2.request(progress('city-a', 200)), false,
    'disposed writer writes nothing');
  assert.equal((await backend.readProgress('city-a')).checkpoint.balance, 100);
});

test('F147 writer coalesces: one in flight, newest snapshot, dirty only when confirmed', async () => {
  const { createCityProgressWriter } = await import('../src/editor/city-progress.ts');
  const writes = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const store = {
    status: () => 'ready',
    async write(cp) { writes.push(cp.balance); await gate; return true; },
    async reset() { return true; },
  };
  const writer = createCityProgressWriter(store);
  writer.activate();
  const first = writer.request(progress('city-a', 1));
  const second = writer.request(progress('city-a', 2));
  const third = writer.request(progress('city-a', 3));
  assert.equal(writer.dirty(), true, 'unconfirmed snapshot stays dirty');
  release();
  assert.deepEqual(await Promise.all([first, second, third]), [true, true, true]);
  assert.deepEqual(writes, [1, 3], 'middle snapshot coalesced away');
  assert.equal(writer.dirty(), false);
});

test('F147 writer reset discards pre-reset pending snapshot', async () => {
  const { createCityProgressWriter } = await import('../src/editor/city-progress.ts');
  const backend = createMemoryCityBackend();
  await backendWithCity(backend);
  const store = createCityProgressStore(backend, null, 'city-a');
  await store.load();
  const writer = createCityProgressWriter(store);
  writer.activate();
  await writer.flush(progress('city-a', 500));
  let applied = 0;
  assert.equal(await writer.reset(fresh('city-a'), () => applied++), true);
  assert.equal(applied, 1);
  assert.equal(writer.dirty(), false);
  assert.equal((await backend.readProgress('city-a')).checkpoint.balance, 0);
  assert.equal(await writer.flush(progress('city-a', 10)), true,
    'session adopts reset generation and keeps saving');
});

test('F147 writer discards snapshots requested during reset', async () => {
  const { createCityProgressWriter } = await import('../src/editor/city-progress.ts');
  const writes = [];
  let releaseReset;
  const gate = new Promise(resolve => { releaseReset = resolve; });
  const store = {
    status: () => 'ready',
    async write(cp) { writes.push(cp.balance); return true; },
    async reset() { await gate; return true; },
  };
  const writer = createCityProgressWriter(store);
  writer.activate();
  const resetting = writer.reset(fresh('city-a'), () => {});
  const during = writer.request(progress('city-a', 999));
  releaseReset();
  assert.equal(await resetting, true);
  await during;
  assert.deepEqual(writes, [], 'pre-reset snapshot never written after reset');
  assert.equal(await writer.flush(progress('city-a', 10)), true);
  assert.deepEqual(writes, [10], 'post-reset snapshots write normally');
});

test('F149 schema v2 vehicle round-trips; copy inherits nothing, rename keeps, reset clears', async () => {
  for (const backend of bothBackends()) {
    const storage = memoryStorage();
    storage.setItem('openvice.progress', '{"original":true}');
    const repo = await backendWithCity(backend);
    const store = createCityProgressStore(backend, () => storage, 'city-a');
    await store.load();
    assert.equal(await store.write(
      { ...progress('city-a'), vehicle: savedVehicle }), true);
    const again = createCityProgressStore(backend, () => storage, 'city-a');
    assert.deepEqual((await again.load()).vehicle, savedVehicle);
    assert.equal(storage.getItem('openvice.progress'), '{"original":true}',
      'original save sentinel untouched');
    // Rename keeps the immutable id, therefore the vehicle.
    await repo.rename('city-a', 'Renamed');
    const renamed = createCityProgressStore(backend, null, 'city-a');
    assert.deepEqual((await renamed.load()).vehicle, savedVehicle);
    // A copy is a new city: no wallet, no vehicle.
    const copy = await repo.copy('city-a');
    const copyStore = createCityProgressStore(backend, null, copy.id);
    assert.equal(await copyStore.load(), null);
    // Explicit per-city reset clears the vehicle with everything else.
    assert.equal(await renamed.reset(fresh('city-a')), true);
    assert.equal((await backend.readProgress('city-a')).checkpoint.vehicle, null);
    // Delete tombstones the vehicle with the checkpoint.
    assert.equal(await renamed.write(
      { ...progress('city-a'), vehicle: savedVehicle }), true);
    await repo.remove('city-a');
    const tombstone = await backend.readProgress('city-a');
    assert.equal(tombstone.deleted, true);
    assert.equal(tombstone.checkpoint, null);
  }
});

test('F149 schema v1 checkpoint upgrades with vehicle null', async () => {
  const backend = createMemoryCityBackend();
  await backendWithCity(backend);
  const store = createCityProgressStore(backend, null, 'city-a');
  await store.load();
  const v1 = { version: 1, cityId: 'city-a', revision: 3,
    place: { x: 1, z: 2 }, balance: 90, health: 55, dayOffset: 40,
    updatedAt: 500 };
  assert.equal(await store.write(v1), true);
  const loaded = await createCityProgressStore(backend, null, 'city-a').load();
  assert.equal(loaded.version, 2);
  assert.equal(loaded.vehicle, null, 'authored vehicle state');
  assert.equal(loaded.balance, 90);
});

test('F149 corrupt vehicle field drops to authored, checkpoint stays readable', async () => {
  const { validateCityProgress } = await import('../src/editor/city-progress.ts');
  const corrupt = [
    'car-1', 42, [], { ...savedVehicle, placementId: '' },
    { ...savedVehicle, placementId: 'adopted:traffic-3' },
    { ...savedVehicle, placementId: 'x'.repeat(129) },
    { ...savedVehicle, x: NaN }, { ...savedVehicle, yaw: Infinity },
    { ...savedVehicle, fuel: 1.5 }, { ...savedVehicle, fuel: -0.1 },
    { ...savedVehicle, integrity: 'full' },
    { placementId: 'car-1' },
  ];
  for (const vehicle of corrupt) {
    const loaded = validateCityProgress(
      { ...progress('city-a', 123), vehicle }, 'city-a');
    assert.equal(loaded.vehicle, null, JSON.stringify(vehicle));
    assert.equal(loaded.balance, 123, 'rest of checkpoint intact');
  }
  const ok = validateCityProgress(
    { ...progress('city-a'), vehicle: { ...savedVehicle, fuel: 0, integrity: 0 } },
    'city-a');
  assert.equal(ok.vehicle.fuel, 0, 'empty tank is a real state');
  assert.equal(ok.vehicle.integrity, 0, 'disabled is a real state');
});

test('F149 vehicle write storage failure keeps sentinel and city document', async () => {
  const storage = memoryStorage();
  storage.setItem('openvice.progress', 'sentinel');
  const backend = createMemoryCityBackend();
  const repo = await backendWithCity(backend);
  const failing = { ...backend, transact: () => Promise.reject(Error('quota')) };
  const store = createCityProgressStore(failing, () => storage, 'city-a');
  assert.equal(await store.load(), null);
  assert.equal(await store.write(
    { ...progress('city-a'), vehicle: savedVehicle }), false);
  assert.equal(store.status(), 'unavailable');
  assert.equal(storage.getItem('openvice.progress'), 'sentinel');
  assert.ok(await repo.load('city-a'), 'city document intact');
});

test('F149 review: optional saved vehicle support height survives v2 validation', async () => {
  const { validateCityProgress } = await import('../src/editor/city-progress.ts');
  const vehicle = { ...savedVehicle, y: 4.6 };
  assert.deepEqual(validateCityProgress({ ...progress('city-a'), vehicle }, 'city-a').vehicle, vehicle);
  assert.deepEqual(validateCityProgress({ ...progress('city-a'), vehicle: savedVehicle }, 'city-a').vehicle, savedVehicle);
  assert.equal(validateCityProgress({ ...progress('city-a'), vehicle: { ...vehicle, y: Infinity } }, 'city-a').vehicle, null);
});
