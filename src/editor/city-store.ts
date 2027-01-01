import { cityJSON, citySpawnStatus, newCityId, readCityDocument, readCityJSON } from './city.ts';
import type { CityDocument } from './city.ts';
import { cityProgressKey } from './city-progress.ts';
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
  /** Primary and backup both corrupt: only raw export/delete remain. */
  corrupt?: boolean;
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
const CORRUPT_REASON = 'Saved map data is corrupt — open the City editor to export the raw data or delete it';
export const CITY_CORRUPT_MESSAGE =
  'Saved map data is corrupt (primary and backup). Export the raw data or delete it in the City editor.';

/** Summary for a document; exact when a catalog validator is injected. */
export function summarizeCity(doc: CityDocument, updatedAt: number,
  validateSpawn?: CitySpawnValidator, recovered = false,
  revisionOverride?: number): CitySummary {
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
    id: doc.id, name: doc.name, extent: doc.extent,
    revision: revisionOverride ?? doc.revision, updatedAt,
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
    try {
      // The summary revision stays the (corrupt) primary revision: it is
      // the CAS basis a later repair must match, not the backup revision.
      return summarizeCity(readCityJSON(record.backup), updatedAt, undefined, true,
        record.summary?.revision);
    } catch { /* both corrupt */ }
  }
  const stale = record.summary;
  return {
    id: stale?.id ?? 'unknown', name: stale?.name ?? 'Saved map',
    extent: stale?.extent ?? 0, revision: stale?.revision ?? 0, updatedAt,
    spawnStatus: 'invalid', spawnReason: CORRUPT_REASON, corrupt: true,
  };
}

/** CAS failure: another tab changed/deleted the city first. No merge. */
export class CityConflictError extends Error {
  readonly code = 'city-conflict';
  constructor(message: string) { super(message); this.name = 'CityConflictError'; }
}
export const isCityConflict = (error: unknown): error is CityConflictError =>
  error instanceof CityConflictError
  || (error as { code?: unknown } | null)?.code === 'city-conflict';
const conflict = (message: string) => new CityConflictError(message);
const CHANGED_ELSEWHERE =
  'This city was changed in another tab. Reopen it before saving again.';

/** Revision a CAS must match: valid primary doc, else the summary. */
function basisRevision(record: StoredCity): number {
  try { return readCityJSON(record.json).revision; }
  catch { return record.summary?.revision ?? 0; }
}
const parses = (json: string | null): CityDocument | null => {
  if (!json) return null;
  try { return readCityJSON(json); } catch { return null; }
};

export const CITY_VERSION_ERROR_MESSAGE =
  'Saved maps were created by a newer version of the game and are still '
  + 'stored — update the game to open them. Do not delete site data.';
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
      // Downgrade (rollback build opening a newer DB): scoped, honest
      // error. Data stays stored; only custom maps are unavailable,
      // the original world never touches this database.
      if ((error as { name?: unknown } | null)?.name === 'VersionError') {
        const mapped = new Error(CITY_VERSION_ERROR_MESSAGE, { cause: error });
        mapped.name = 'VersionError';
        reject(mapped);
        return;
      }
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
  const recordOf = (doc: CityDocument, backup: string | null): StoredCity =>
    ({ summary: summaryOf(doc), json: cityJSON(doc), backup });
  return {
    async list(): Promise<CitySummary[]> {
      let summaries = await backend.list();
      // One-time refresh of unchecked legacy entries when a catalog
      // validator is available (editor); afterwards list() is
      // summary-only again. Without a validator they stay selectable
      // as 'unknown' and are validated on Play. The refresh writes in
      // one transaction guarded by existence + revision, so a city
      // deleted or saved in another tab is never resurrected/clobbered
      // by a stale refresh.
      if (validateSpawn && summaries.some(s => s.spawnStatus === 'unknown' && !s.recovered)) {
        const refreshed = await Promise.all(summaries.map(async summary => {
          if (summary.spawnStatus !== 'unknown' || summary.recovered) return summary;
          return backend.transact(['cities', 'summaries'], 'readwrite', async tx => {
            const record = await tx.get<StoredCity>('cities', summary.id);
            if (!record) {
              await tx.delete('summaries', summary.id);
              return null;
            }
            if (basisRevision(record) !== summary.revision)
              return await tx.get<CitySummary>('summaries', summary.id) ?? null;
            let next: CitySummary;
            try {
              next = summarizeCity(readCityJSON(record.json), summary.updatedAt, validateSpawn);
            } catch {
              next = summarizeStoredCity(record);
            }
            await tx.put('summaries', next);
            return next;
          });
        }));
        summaries = refreshed.filter((s): s is CitySummary => s !== null);
      }
      return summaries.sort((a, b) => b.updatedAt - a.updatedAt);
    },
    /**
     * Create inserts only (add), never overwriting an existing city.
     * An orphan summary/progress row of a deleted city with the same id
     * is retired in the same transaction: progress generation advances
     * past any stale session, checkpoint cleared, nothing inherited.
     */
    async create(doc: CityDocument): Promise<CityDocument> {
      const checked = readCityDocument(doc);
      const record = recordOf(checked, null);
      try {
        await backend.transact(['cities', 'summaries', 'progress'], 'readwrite', async tx => {
          if (await tx.get<StoredCity>('cities', checked.id))
            throw conflict('A city with this id already exists.');
          const orphan = await tx.get<CityProgressRecord>('progress', checked.id);
          if (orphan) await tx.put('progress', {
            cityId: checked.id, generation: orphan.generation + 1,
            checkpoint: null, updatedAt: now(),
          } satisfies CityProgressRecord);
          await tx.delete('summaries', checked.id);
          await tx.add('cities', record);
          await tx.add('summaries', record.summary);
        });
      } catch (error) {
        if ((error as { name?: string })?.name === 'ConstraintError')
          throw conflict('A city with this id already exists.');
        throw error;
      }
      return checked;
    },
    /**
     * Autosave/explicit save as compare-and-swap in one transaction:
     * the stored basis revision must still equal `expectedRevision`
     * (the revision this tab last loaded/saved), so an equal-revision
     * save from another tab is a visible conflict, never a clobber.
     * The previous primary becomes the backup only when it still
     * parses; a corrupt primary never replaces the last-known-good
     * backup.
     */
    async save(doc: CityDocument, expectedRevision: number): Promise<CityDocument> {
      const checked = readCityDocument(doc);
      await backend.transact(['cities', 'summaries'], 'readwrite', async tx => {
        const existing = await tx.get<StoredCity>('cities', checked.id);
        if (!existing) throw conflict('This city was deleted in another tab.');
        if (basisRevision(existing) !== expectedRevision) throw conflict(CHANGED_ELSEWHERE);
        const backup = parses(existing.json) ? existing.json : existing.backup;
        const record = recordOf(checked, backup);
        await tx.put('summaries', record.summary);
        await tx.put('cities', record);
      });
      return checked;
    },
    /**
     * Repair a recovered city in one transaction: primary must still be
     * corrupt, backup must still parse, and the summary revision must
     * still equal the primary revision observed at load. Writes the
     * document as the new primary at max(doc, primary, backup)+1 and
     * keeps the backup byte-identical. Any mismatch is a visible
     * conflict and writes nothing.
     */
    async saveRecovered(doc: CityDocument,
        expectedPrimaryRevision: number): Promise<CityDocument> {
      const checked = readCityDocument(doc);
      return backend.transact(['cities', 'summaries'], 'readwrite', async tx => {
        const existing = await tx.get<StoredCity>('cities', checked.id);
        if (!existing) throw conflict('This city was deleted in another tab.');
        const summary = await tx.get<CitySummary>('summaries', checked.id);
        const backupDoc = parses(existing.backup);
        if (parses(existing.json) || !backupDoc
            || summary?.revision !== expectedPrimaryRevision)
          throw conflict('This city changed in another tab. Reopen it before repairing.');
        const repaired = readCityDocument({
          ...checked,
          revision: Math.max(checked.revision, expectedPrimaryRevision,
            backupDoc.revision) + 1,
        });
        const record = recordOf(repaired, existing.backup);
        await tx.put('summaries', record.summary);
        await tx.put('cities', record);
        return repaired;
      });
    },
    /**
     * Load, recovering the last-known-good backup if the primary is
     * corrupt. Revisions report both sides so the editor can route the
     * first save through saveRecovered with the exact CAS basis.
     */
    async load(id: string): Promise<{
      doc: CityDocument; recovered: boolean;
      primaryRevision: number | null; backupRevision: number | null;
    } | null> {
      const record = await backend.read(id);
      if (!record) return null;
      const backupDoc = parses(record.backup);
      const backupRevision = backupDoc?.revision ?? null;
      try {
        const doc = readCityJSON(record.json);
        return { doc, recovered: false, primaryRevision: doc.revision, backupRevision };
      } catch {
        if (!backupDoc) throw new Error(CITY_CORRUPT_MESSAGE);
        return {
          doc: backupDoc, recovered: true,
          primaryRevision: record.summary?.revision ?? null, backupRevision,
        };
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
    /**
     * Rename loads and saves in one transaction (no cross-tab window).
     * A recovered city renames through the repair path: new primary at
     * max+1, backup byte-identical.
     */
    async rename(id: string, name: string): Promise<CityDocument> {
      return backend.transact(['cities', 'summaries'], 'readwrite', async tx => {
        const existing = await tx.get<StoredCity>('cities', id);
        if (!existing) throw new Error('City not found.');
        const primary = parses(existing.json);
        const backupDoc = parses(existing.backup);
        const source = primary ?? backupDoc;
        if (!source) throw new Error(CITY_CORRUPT_MESSAGE);
        const renamed = readCityDocument({
          ...source,
          name: name.trim().slice(0, 64) || source.name,
          revision: primary
            ? primary.revision + 1
            : Math.max(existing.summary?.revision ?? 0, backupDoc!.revision) + 1,
        });
        const record = recordOf(renamed, primary ? existing.json : existing.backup);
        await tx.put('summaries', record.summary);
        await tx.put('cities', record);
        return renamed;
      });
    },
    /**
     * Delete in one transaction: city + summary go, progress becomes a
     * tombstone at generation+1 so a play session in another tab sees
     * 'deleted' on its next write/reset and can never resurrect either.
     */
    async remove(id: string): Promise<void> {
      await backend.transact(['cities', 'summaries', 'progress'], 'readwrite', async tx => {
        const record = await tx.get<CityProgressRecord>('progress', id);
        await tx.delete('summaries', id);
        await tx.delete('cities', id);
        await tx.put('progress', {
          cityId: id, generation: (record?.generation ?? 0) + 1,
          checkpoint: null, deleted: true, updatedAt: now(),
        } satisfies CityProgressRecord);
      });
      // Legacy checkpoint of the dead id: inert, removed best-effort.
      try {
        if (typeof localStorage !== 'undefined')
          localStorage.removeItem(cityProgressKey(id));
      } catch { /* orphan is inert: keyed by dead id, tombstone guards it */ }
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
    /** Raw stored bytes for a both-corrupt city: honest salvage path. */
    async exportRaw(id: string): Promise<string> {
      const record = await backend.read(id);
      if (!record) throw new Error('City not found.');
      return JSON.stringify({
        id, summary: record.summary, json: record.json, backup: record.backup,
      }, null, 2);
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
