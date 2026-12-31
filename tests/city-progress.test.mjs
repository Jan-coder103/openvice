import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityProgressStore, cityProgressKey, removeCityProgress } from '../src/editor/city-progress.ts';
import { createCityRepository, createMemoryCityBackend } from '../src/editor/city-store.ts';
import { createCity } from '../src/editor/city.ts';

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
  version: 1, cityId, revision: 3, place: { x: 4, z: -8 },
  balance, health: 80, dayOffset: 120, updatedAt: 1000,
});

test('F147 per-city progress: own key, original save sentinel untouched', () => {
  const storage = memoryStorage();
  storage.setItem('openvice.progress', '{"original":true}');
  const store = createCityProgressStore(() => storage, 'city-a');
  assert.equal(store.load(), null);
  assert.equal(store.write(progress('city-a')), true);
  assert.equal(storage.getItem('openvice.progress'), '{"original":true}');
  const again = createCityProgressStore(() => storage, 'city-a');
  assert.equal(again.load().balance, 50);
  // Another city (copy/import gets a new id) inherits nothing.
  const copy = createCityProgressStore(() => storage, 'city-b');
  assert.equal(copy.load(), null);
  assert.equal(store.write(progress('city-b')), false, 'foreign id rejected');
});

test('F147 corrupt progress is never overwritten until explicit reset', () => {
  const storage = memoryStorage();
  storage.setItem(cityProgressKey('city-a'), '{"version":99}');
  const store = createCityProgressStore(() => storage, 'city-a');
  assert.equal(store.load(), null);
  assert.equal(store.status(), 'unreadable');
  assert.equal(store.write(progress('city-a')), false);
  assert.equal(storage.getItem(cityProgressKey('city-a')), '{"version":99}');
  assert.equal(store.reset(), true);
  assert.equal(store.write(progress('city-a')), true);
});

test('F147 storage failure does not corrupt city document or original save', async () => {
  const storage = memoryStorage();
  storage.setItem('openvice.progress', 'sentinel');
  const failing = { ...storage, setItem() { throw Error('quota'); } };
  const store = createCityProgressStore(() => failing, 'city-a');
  store.load();
  assert.equal(store.write(progress('city-a')), false);
  assert.equal(store.status(), 'unavailable');
  assert.equal(storage.getItem('openvice.progress'), 'sentinel');
  removeCityProgress(() => storage, 'city-a');
  assert.equal(storage.getItem(cityProgressKey('city-a')), null);
});

test('F147 summary list carries spawn status without loading documents', async () => {
  const backend = createMemoryCityBackend();
  const repo = createCityRepository(backend, () => 2000);
  const noSpawn = createCity(512, 'No spawn', 1, 'city-nospawn');
  await repo.create(noSpawn);
  const ready = createCity(512, 'Ready', 2, 'city-ready');
  ready.spawn = { x: 0, z: 0 };
  // Land around the spawn (shore/slope samples included).
  for (let tx = 3; tx <= 5; tx++) for (let tz = 3; tz <= 5; tz++)
    ready.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(1) });
  await repo.create(ready);
  const list = await repo.list();
  const byId = Object.fromEntries(list.map(s => [s.id, s]));
  assert.equal(byId['city-nospawn'].spawnStatus, 'missing');
  assert.match(byId['city-nospawn'].spawnReason, /start point/i);
  assert.equal(byId['city-ready'].spawnStatus, 'ready');
  // Rename keeps id (and thus progress); copy gets a new id.
  await repo.rename('city-ready', 'Ready Prime');
  assert.equal((await repo.list()).find(s => s.id === 'city-ready').name, 'Ready Prime');
  const copy = await repo.copy('city-ready');
  assert.notEqual(copy.id, 'city-ready');
});
