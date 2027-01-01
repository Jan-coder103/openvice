import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayListLoader } from '../src/ui/play-list.ts';
import { createIndexedDbCityBackend } from '../src/editor/city-store.ts';
import { createFakeIndexedDb, seedLegacyCities } from './fake-indexeddb.mjs';

const entry = id => ({ id, name: id, detail: '512 m' });
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

test('F147 play list: storage failure is scoped to custom entries and retryable', async () => {
  const states = [];
  let attempt = 0;
  const loader = createPlayListLoader(async () => {
    if (++attempt === 1) throw Error('SecurityError: storage denied');
    return [entry('city-a')];
  }, state => states.push(state.kind));
  await loader.open();
  assert.deepEqual(states, ['loading', 'error']);
  await loader.open(); // Retry
  assert.deepEqual(states, ['loading', 'error', 'loading', 'ready']);
});

test('F147 play list: late response never mutates a closed or newer list', async () => {
  const pending = [];
  const states = [];
  const loader = createPlayListLoader(
    () => { const d = deferred(); pending.push(d); return d.promise; },
    state => states.push(state.kind === 'ready' ? state.entries[0].id : state.kind));
  const first = loader.open();
  loader.close(); // user went Back before storage answered
  pending[0].resolve([entry('stale')]);
  await first;
  assert.deepEqual(states, ['loading'], 'closed list untouched');

  const second = loader.open();
  const third = loader.open(); // reopened: only the newest may render
  pending[2].resolve([entry('fresh')]);
  await third;
  pending[1].resolve([entry('older')]);
  await second;
  assert.deepEqual(states, ['loading', 'loading', 'loading', 'fresh']);
});

test('F147 blocked IndexedDB upgrade fails fast instead of hanging', async () => {
  const factory = createFakeIndexedDb();
  await seedLegacyCities(factory, []);
  // Another tab holds the v1 database open without a versionchange close.
  const holder = await new Promise((resolve, reject) => {
    const req = factory.open('openvice-cities', 1);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const backend = createIndexedDbCityBackend(factory);
  await assert.rejects(backend.list(), /blocked by another tab/);
  holder.close();
  assert.deepEqual(await backend.list(), [], 'upgrade proceeds once unblocked');
});

test('F147 versionchange close lets another tab upgrade proceed', async () => {
  const factory = createFakeIndexedDb();
  await seedLegacyCities(factory, []);
  const holder = await new Promise((resolve, reject) => {
    const req = factory.open('openvice-cities', 1);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  holder.onversionchange = () => holder.close();
  assert.deepEqual(await createIndexedDbCityBackend(factory).list(), []);
});
