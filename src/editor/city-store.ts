import { cityJSON, citySpawnStatus, newCityId, readCityDocument, readCityJSON } from './city.ts';
import type { CityDocument } from './city.ts';
import { removeCityProgress } from './city-progress.ts';
import type { CityProgress } from './city-progress.ts';

/**
 * F133 city storage. Documents live in IndexedDB (a 2 km city far exceeds
 * localStorage quotas) under their own namespace; the original game save
 * and the v1 custom-map slot are never touched. Every save keeps the
 * previous good revision as a last-known-good backup for recovery.
 */
export type CitySummary = {
  id: string; name: string; extent: number; revision: number; updatedAt: number;
  /**
   * F147 menu list: spawn status without loading the city JSON.
   * 'unknown' = legacy/unchecked entry: selectable, fully validated on
   * Play (and refreshed once a catalog validator is available).
   */
  spawnStatus: 'ready' | 'missing' | 'invalid' | 'unknown';
  spawnReason?: string;
  /** Primary JSON corrupt; the entry plays from its backup until repaired. */
  recovered?: boolean;
};
type StoredCity = { summary: CitySummary; json: string; backup: string | null };

/** Full spawn validation (validateCitySpawn); injected where a catalog exists. */
export type CitySpawnValidator = (doc: CityDocument) =>
  { ok: true } | { ok: false; error: string };

/**
 * F147 save safety (review points 2/3): every multi-store read-modify-
 * write runs as ONE transaction through this primitive, so compare-and-
 * swap checks (city revision, progress generation) cannot be raced by
 * another tab between a separate read and write. The memory backend
 * serializes transactions and rolls back on throw, identically to
 * IndexedDB. Transaction bodies must only await their own requests:
 * awaiting anything else lets a real IndexedDB transaction auto-commit.
 */
export type CityStoreName = 'cities' | 'summaries' | 'progress';
export interface CityTx {
  get<T>(store: CityStoreName, key: string): Promise<T | undefined>;
  getAll<T>(store: CityStoreName): Promise<T[]>;
  put(store: CityStoreName, value: unknown): Promise<void>;
  /** Insert only; rejects with ConstraintError when the key exists. */
  add(store: CityStoreName, value: unknown): Promise<void>;
  delete(store: CityStoreName, key: string): Promise<void>;
}
/**
 * Per-city progress row (DB v4). `generation` is the CAS counter every
 * progress write/reset/delete must match; a deleted city keeps a
 * tombstone (`deleted: true`, checkpoint null) so a stale play session
 * can never resurrect its progress. Checkpoint shape is unchanged.
 */
export type CityProgressRecord = {
  cityId: string; generation: number;
  checkpoint: CityProgress | null; deleted?: boolean; updatedAt: number;
};
export interface CityBackend {
  transact<T>(stores: CityStoreName[], mode: 'readonly' | 'readwrite',
    body: (tx: CityTx) => Promise<T>): Promise<T>;
  list(): Promise<CitySummary[]>;
  read(id: string): Promise<StoredCity | null>;
  readProgress(id: string): Promise<CityProgressRecord | null>;
}

const KEY_PATHS: Record<CityStoreName, string> = {
  cities: 'summary.id', summaries: 'id', progress: 'cityId',
};
const keyOf = (store: CityStoreName, value: unknown): string =>
  KEY_PATHS[store].split('.').reduce<unknown>(
    (v, part) => (v as Record<string, unknown> | null)?.[part], value) as string;
const constraintError = (key: string) => {
  const error = new Error('ConstraintError: key already exists: ' + key);
  error.name = 'ConstraintError';
  return error;
};

export function createMemoryCityBackend(): CityBackend & {
  records: Map<string, StoredCity>;
  summaries: Map<string, CitySummary>;
  progress: Map<string, CityProgressRecord>;
} {
  const stores: Record<CityStoreName, Map<string, unknown>> = {
    cities: new Map(), summaries: new Map(), progress: new Map(),
  };
  // Serialized like overlapping IndexedDB readwrite transactions: a
  // transaction body observes every earlier commit, never a half-write.
  let queue: Promise<unknown> = Promise.resolve();
  const backend: CityBackend = {
    transact<T>(_stores: CityStoreName[], _mode: 'readonly' | 'readwrite',
        body: (tx: CityTx) => Promise<T>): Promise<T> {
      const run = queue.then(async () => {
        const snapshot = new Map(Object.entries(stores).map(([name, rows]) =>
          [name, new Map([...rows].map(([k, v]) => [k, structuredClone(v)]))]));
        const tx: CityTx = {
          async get(store, key) {
            const row = stores[store].get(key);
            return row === undefined ? undefined : structuredClone(row) as never;
          },
          async getAll(store) {
            return [...stores[store].values()].map(row => structuredClone(row)) as never;
          },
          async put(store, value) { stores[store].set(keyOf(store, value), structuredClone(value)); },
          async add(store, value) {
            const key = keyOf(store, value);
            if (stores[store].has(key)) throw constraintError(key);
            stores[store].set(key, structuredClone(value));
          },
          async delete(store, key) { stores[store].delete(key); },
        };
        try { return await body(tx); }
        catch (error) {
          // Roll back in place so exposed maps keep their identity.
          for (const [name, rows] of snapshot) {
            const live = stores[name as CityStoreName];
            live.clear();
            for (const [k, v] of rows) live.set(k, v);
          }
          throw error;
        }
      });
      queue = run.catch(() => undefined);
      return run;
    },
    list: () => backend.transact(['summaries'], 'readonly',
      tx => tx.getAll<CitySummary>('summaries')),
    async read(id) {
      return await backend.transact(['cities'], 'readonly',
        tx => tx.get<StoredCity>('cities', id)) ?? null;
    },
    async readProgress(id) {
      return await backend.transact(['progress'], 'readonly',
        tx => tx.get<CityProgressRecord>('progress', id)) ?? null;
    },
  };
  return {
    ...backend,
    records: stores.cities as Map<string, StoredCity>,
    summaries: stores.summaries as Map<string, CitySummary>,
    progress: stores.progress as Map<string, CityProgressRecord>,
  };
}

const RECOVERED_REASON = 'Recovered from backup — open the City editor and save to repair';
const CORRUPT_REASON = 'Saved map data is corrupt — open the City editor to repair or delete it';

/** Summary for a document; exact when a catalog validator is injected. */
export function summarizeCity(doc: CityDocument, updatedAt: number,
  validateSpawn?: CitySpawnValidator, recovered = false): CitySummary {
  let status: CitySummary['spawnStatus'], reason: string | undefined;
  if (validateSpawn) {
    const check = validateSpawn(doc);
    status = check.ok ? 'ready' : doc.spawn ? 'invalid' : 'missing';
    if (!check.ok) reason = check.error;
  } else {
    const spawn = citySpawnStatus(doc);
    status = spawn.status;
    if (spawn.status !== 'ready') reason = spawn.reason;
  }
  if (recovered) {
    // Playable from the backup, but never silently 'ready': the repair
    // hint stays until an editor save rewrites the primary.
    if (status === 'ready') status = 'unknown';
    reason = reason ? reason + ' · ' + RECOVERED_REASON : RECOVERED_REASON;
  }
  return {
    id: doc.id, name: doc.name, extent: doc.extent, revision: doc.revision, updatedAt,
    spawnStatus: status,
    ...(reason ? { spawnReason: reason } : {}),
    ...(recovered ? { recovered: true } : {}),
  };
}

/**
 * One-time legacy backfill: validate primary, then backup JSON, instead
 * of marking every pre-F147 map unplayable. The document is the truth
 * for name/extent/revision, so a stale stored summary is refreshed.
 */
export function summarizeStoredCity(record: StoredCity): CitySummary {
  const updatedAt = record.summary?.updatedAt ?? 0;
  try { return summarizeCity(readCityJSON(record.json), updatedAt); }
  catch { /* fall through to the backup */ }
  if (record.backup) {
    try { return summarizeCity(readCityJSON(record.backup), updatedAt, undefined, true); }
    catch { /* both corrupt */ }
  }
  const stale = record.summary;
  return {
    id: stale?.id ?? 'unknown', name: stale?.name ?? 'Saved map',
    extent: stale?.extent ?? 0, revision: stale?.revision ?? 0, updatedAt,
    spawnStatus: 'invalid', spawnReason: CORRUPT_REASON,
  };
}

const DB_NAME = 'openvice-cities';
const STORE = 'cities';
const SUMMARIES = 'summaries';
const DB_VERSION = 4;
const PROGRESS = 'progress';
export function createIndexedDbCityBackend(factory: IDBFactory = indexedDB): CityBackend {
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    let settled = false;
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      reject(error instanceof Error ? error : new Error('City storage unavailable.'));
    };
    let request: IDBOpenDBRequest;
    try { request = factory.open(DB_NAME, DB_VERSION); }
    catch (error) { fail(error); return; }
    request.onupgradeneeded = event => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE))
        db.createObjectStore(STORE, { keyPath: 'summary.id' });
      if (!db.objectStoreNames.contains(SUMMARIES))
        db.createObjectStore(SUMMARIES, { keyPath: 'id' });
      // F147 save safety (v4): per-city progress moves from localStorage
      // into IndexedDB so progress writes/deletes share one transaction
      // (and one CAS generation) with the city document. Existing
      // localStorage checkpoints migrate lazily on first load.
      if (!db.objectStoreNames.contains(PROGRESS))
        db.createObjectStore(PROGRESS, { keyPath: 'cityId' });
      if (event.oldVersion >= 3) return;
      // F147 migration (v1/v2 -> v3): backfill summaries by validating
      // each stored primary/backup once, so the Play menu list never
      // has to load every city JSON again. v2 summaries written by the
      // first F147 build marked every legacy map 'missing'; recompute.
      // Later upgrades must not recompute: exact validator summaries
      // would silently downgrade to 'unknown'.
      const summaries = request.transaction!.objectStore(SUMMARIES);
      const cursor = request.transaction!.objectStore(STORE).openCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        summaries.put(summarizeStoredCity(row.value as StoredCity));
        row.continue();
      };
    };
    // Another tab holds an older version: fail fast with an actionable
    // error instead of hanging the Play list forever. If the upgrade
    // later proceeds, close the late connection immediately.
    request.onblocked = () => fail(new Error(
      'Saved maps are blocked by another tab — close it and retry.'));
    request.onsuccess = () => {
      const db = request.result;
      // Let a future upgrade in another tab proceed instead of blocking it.
      db.onversionchange = () => db.close();
      if (settled) { db.close(); return; }
      settled = true;
      resolve(db);
    };
    request.onerror = () => fail(request.error ?? new Error('City storage unavailable.'));
  });
  const backend: CityBackend = {
    async transact<T>(stores: CityStoreName[], mode: 'readonly' | 'readwrite',
        body: (tx: CityTx) => Promise<T>): Promise<T> {
      const db = await open();
      try {
        return await new Promise<T>((resolve, reject) => {
          // Resolve on transaction completion, not request/body success:
          // a later abort (quota, constraint) must not report saved for
          // a write that was rolled back. A body that throws (CAS
          // conflict) aborts, rolling back any requests it already made.
          const tx = db.transaction(stores, mode);
          let result: T, bodyError: unknown = null, settled = false;
          const request = <R>(req: IDBRequest<R>) => new Promise<R>((res, rej) => {
            req.onsuccess = () => res(req.result);
            req.onerror = () => rej(req.error);
          });
          const api: CityTx = {
            get: (store, key) => request(tx.objectStore(store).get(key)),
            getAll: store => request(tx.objectStore(store).getAll()),
            put: async (store, value) => { await request(tx.objectStore(store).put(value)); },
            add: async (store, value) => { await request(tx.objectStore(store).add(value)); },
            delete: async (store, key) => { await request(tx.objectStore(store).delete(key)); },
          };
          tx.oncomplete = () => {
            if (settled) return;
            settled = true;
            if (bodyError) reject(bodyError); else resolve(result);
          };
          tx.onabort = () => {
            if (settled) return;
            settled = true;
            reject(bodyError ?? tx.error
              ?? new Error('City storage transaction aborted.'));
          };
          tx.onerror = () => { /* request promises carry the error */ };
          Promise.resolve().then(() => body(api)).then(
            value => { result = value; },
            error => {
              bodyError = error;
              try { tx.abort(); }
              catch {
                // Already committed (body awaited non-transaction work):
                // surface the body error; callers must not do that.
                if (!settled) { settled = true; reject(error); }
              }
            });
        });
      } finally { db.close(); }
    },
    // Summary store only: no city JSON or backup is read for the menu.
    list: () => backend.transact(['summaries'], 'readonly',
      tx => tx.getAll<CitySummary>('summaries')),
    async read(id) {
      return await backend.transact(['cities'], 'readonly',
        tx => tx.get<StoredCity>('cities', id)) ?? null;
    },
    async readProgress(id) {
      return await backend.transact(['progress'], 'readonly',
        tx => tx.get<CityProgressRecord>('progress', id)) ?? null;
    },
  };
  return backend;
}

export function createCityRepository(backend: CityBackend, now: () => number = Date.now,
  validateSpawn?: CitySpawnValidator) {
  const summaryOf = (doc: CityDocument): CitySummary => summarizeCity(doc, now(), validateSpawn);
  async function persist(doc: CityDocument, backup: string | null) {
    const checked = readCityDocument(doc);
    const record = { summary: summaryOf(checked), json: cityJSON(checked), backup };
    await backend.transact(['cities', 'summaries'], 'readwrite', async tx => {
      await tx.put('summaries', record.summary);
      await tx.put('cities', record);
    });
    return checked;
  }
  return {
    async list(): Promise<CitySummary[]> {
      let summaries = await backend.list();
      // One-time refresh of unchecked legacy entries when a catalog
      // validator is available (editor); afterwards list() is
      // summary-only again. Without a validator they stay selectable
      // as 'unknown' and are validated on Play.
      if (validateSpawn && summaries.some(s => s.spawnStatus === 'unknown' && !s.recovered)) {
        summaries = await Promise.all(summaries.map(async summary => {
          if (summary.spawnStatus !== 'unknown' || summary.recovered) return summary;
          const record = await backend.read(summary.id);
          if (!record) return summary;
          let refreshed: CitySummary;
          try {
            refreshed = summarizeCity(readCityJSON(record.json), summary.updatedAt, validateSpawn);
          } catch {
            refreshed = summarizeStoredCity(record);
          }
          await backend.transact(['summaries'], 'readwrite',
            tx => tx.put('summaries', refreshed));
          return refreshed;
        }));
      }
      return summaries.sort((a, b) => b.updatedAt - a.updatedAt);
    },
    /** Create fails instead of overwriting an existing city with the same id. */
    async create(doc: CityDocument): Promise<CityDocument> {
      if (await backend.read(doc.id)) throw new Error('A city with this id already exists.');
      return persist(doc, null);
    },
    /**
     * Autosave/explicit save. The previous stored revision becomes the
     * last-known-good backup; a stale writer (lower revision) is rejected
     * so two editor tabs cannot silently clobber each other.
     */
    async save(doc: CityDocument): Promise<CityDocument> {
      const existing = await backend.read(doc.id);
      if (existing && existing.summary.revision > doc.revision)
        throw new Error('This city was saved by a newer revision elsewhere. Reopen it first.');
      return persist(doc, existing?.json ?? null);
    },
    /** Load, recovering the last-known-good backup if the primary is corrupt. */
    async load(id: string): Promise<{ doc: CityDocument; recovered: boolean } | null> {
      const record = await backend.read(id);
      if (!record) return null;
      try { return { doc: readCityJSON(record.json), recovered: false }; }
      catch (error) {
        if (!record.backup) throw error;
        return { doc: readCityJSON(record.backup), recovered: true };
      }
    },
    async copy(id: string, name?: string): Promise<CityDocument> {
      const loaded = await this.load(id);
      if (!loaded) throw new Error('City not found.');
      const doc = loaded.doc;
      doc.id = newCityId(doc.seed);
      doc.name = (name?.trim() || doc.name + ' copy').slice(0, 64);
      doc.revision = 1;
      return this.create(doc);
    },
    async rename(id: string, name: string): Promise<CityDocument> {
      const loaded = await this.load(id);
      if (!loaded) throw new Error('City not found.');
      const doc = loaded.doc;
      doc.name = name.trim().slice(0, 64) || doc.name;
      doc.revision++;
      return this.save(doc);
    },
    async remove(id: string): Promise<void> {
      await backend.transact(['cities', 'summaries'], 'readwrite', async tx => {
        await tx.delete('summaries', id);
        await tx.delete('cities', id);
      });
      // F147: progress dies with the city; no silent reuse by a later id.
      if (typeof localStorage !== 'undefined') removeCityProgress(() => localStorage, id);
    },
    /**
     * Import always creates a new identity, like copy (D-203): the
     * file's id may belong to a deleted city whose orphan progress must
     * never be inherited. Rename is the only operation keeping the id.
     */
    async importJSON(text: string): Promise<CityDocument> {
      const doc = readCityJSON(text);
      doc.id = newCityId(doc.seed);
      doc.revision = 1;
      return this.create(doc);
    },
    async exportJSON(id: string): Promise<string> {
      const loaded = await this.load(id);
      if (!loaded) throw new Error('City not found.');
      return cityJSON(loaded.doc);
    },
  };
}
export type CityRepository = ReturnType<typeof createCityRepository>;

export function browserCityBackend(): CityBackend {
  return createIndexedDbCityBackend();
}

export function browserCityRepository(validateSpawn?: CitySpawnValidator): CityRepository {
  return createCityRepository(browserCityBackend(), Date.now, validateSpawn);
}
