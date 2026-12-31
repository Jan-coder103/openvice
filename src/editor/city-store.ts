import { cityJSON, citySpawnStatus, newCityId, readCityDocument, readCityJSON } from './city.ts';
import { removeCityProgress } from './city-progress.ts';
import type { CityDocument } from './city.ts';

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

export interface CityBackend {
  list(): Promise<CitySummary[]>;
  read(id: string): Promise<StoredCity | null>;
  write(record: StoredCity): Promise<void>;
  writeSummary(summary: CitySummary): Promise<void>;
  remove(id: string): Promise<void>;
}

export function createMemoryCityBackend(): CityBackend & { records: Map<string, StoredCity> } {
  const records = new Map<string, StoredCity>();
  const summaries = new Map<string, CitySummary>();
  return {
    records,
    async list() { return [...summaries.values()].map(r => ({ ...r })); },
    async read(id) {
      const record = records.get(id);
      return record ? structuredClone(record) : null;
    },
    async write(record) { records.set(record.summary.id, structuredClone(record)); summaries.set(record.summary.id, { ...record.summary }); },
    async writeSummary(summary) { summaries.set(summary.id, { ...summary }); },
    async remove(id) { records.delete(id); summaries.delete(id); },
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
const DB_VERSION = 3;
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
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE))
        db.createObjectStore(STORE, { keyPath: 'summary.id' });
      if (!db.objectStoreNames.contains(SUMMARIES))
        db.createObjectStore(SUMMARIES, { keyPath: 'id' });
      // F147 migration (v1/v2 -> v3): backfill summaries by validating
      // each stored primary/backup once, so the Play menu list never
      // has to load every city JSON again. v2 summaries written by the
      // first F147 build marked every legacy map 'missing'; recompute.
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
  const run = async <T>(mode: IDBTransactionMode, stores: string[],
    action: (tx: IDBTransaction) => IDBRequest<T>): Promise<T> => {
    const db = await open();
    try {
      return await new Promise<T>((resolve, reject) => {
        // Resolve on transaction completion, not request success: a
        // later abort (quota, constraint) must not report saved/deleted
        // for a write that was rolled back.
        const tx = db.transaction(stores, mode);
        let result: T;
        let requestError: unknown = null;
        const request = action(tx);
        request.onsuccess = () => { result = request.result; };
        request.onerror = () => { requestError = request.error; };
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(tx.error ?? requestError
          ?? new Error('City storage transaction aborted.'));
        tx.onerror = () => { requestError ??= tx.error; };
      });
    } finally { db.close(); }
  };
  return {
    async list() {
      // Summary store only: no city JSON or backup is read for the menu.
      return run<CitySummary[]>('readonly', [SUMMARIES],
        tx => tx.objectStore(SUMMARIES).getAll() as IDBRequest<CitySummary[]>);
    },
    async read(id) {
      const record = await run<StoredCity | undefined>('readonly', [STORE],
        tx => tx.objectStore(STORE).get(id) as IDBRequest<StoredCity | undefined>);
      return record ?? null;
    },
    async write(record) {
      await run('readwrite', [STORE, SUMMARIES], tx => {
        tx.objectStore(SUMMARIES).put(record.summary);
        return tx.objectStore(STORE).put(record);
      });
    },
    async writeSummary(summary) {
      await run('readwrite', [SUMMARIES], tx => tx.objectStore(SUMMARIES).put(summary));
    },
    async remove(id) {
      await run('readwrite', [STORE, SUMMARIES], tx => {
        tx.objectStore(SUMMARIES).delete(id);
        return tx.objectStore(STORE).delete(id);
      });
    },
  };
}

export function createCityRepository(backend: CityBackend, now: () => number = Date.now,
  validateSpawn?: CitySpawnValidator) {
  const summaryOf = (doc: CityDocument): CitySummary => summarizeCity(doc, now(), validateSpawn);
  async function persist(doc: CityDocument, backup: string | null) {
    const checked = readCityDocument(doc);
    await backend.write({ summary: summaryOf(checked), json: cityJSON(checked), backup });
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
          await backend.writeSummary(refreshed);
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
      await backend.remove(id);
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

export function browserCityRepository(validateSpawn?: CitySpawnValidator): CityRepository {
  return createCityRepository(createIndexedDbCityBackend(), Date.now, validateSpawn);
}
