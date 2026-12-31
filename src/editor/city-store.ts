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
  /** F147 menu list: spawn status without loading the city JSON. */
  spawnStatus: 'ready' | 'missing' | 'invalid';
  spawnReason?: string;
};
type StoredCity = { summary: CitySummary; json: string; backup: string | null };

export interface CityBackend {
  list(): Promise<CitySummary[]>;
  read(id: string): Promise<StoredCity | null>;
  write(record: StoredCity): Promise<void>;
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
    async remove(id) { records.delete(id); summaries.delete(id); },
  };
}

const DB_NAME = 'openvice-cities';
const STORE = 'cities';
const SUMMARIES = 'summaries';
export function createIndexedDbCityBackend(factory: IDBFactory = indexedDB): CityBackend {
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE))
        db.createObjectStore(STORE, { keyPath: 'summary.id' });
      if (!db.objectStoreNames.contains(SUMMARIES)) {
        const summaries = db.createObjectStore(SUMMARIES, { keyPath: 'id' });
        // F147 migration: backfill summaries so the Play menu list never
        // has to load every city JSON (incl. backups) again.
        const cursor = request.transaction!.objectStore(STORE).openCursor();
        cursor.onsuccess = () => {
          const row = cursor.result;
          if (!row) return;
          const summary = (row.value as StoredCity).summary as Partial<CitySummary> & CitySummary;
          summaries.put({ ...summary, spawnStatus: summary.spawnStatus ?? 'missing' });
          row.continue();
        };
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('City storage unavailable.'));
  });
  const run = async <T>(mode: IDBTransactionMode, stores: string[],
    action: (tx: IDBTransaction) => IDBRequest<T>): Promise<T> => {
    const db = await open();
    try {
      return await new Promise<T>((resolve, reject) => {
        const request = action(db.transaction(stores, mode));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('City storage failed.'));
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
    async remove(id) {
      await run('readwrite', [STORE, SUMMARIES], tx => {
        tx.objectStore(SUMMARIES).delete(id);
        return tx.objectStore(STORE).delete(id);
      });
    },
  };
}

export function createCityRepository(backend: CityBackend, now: () => number = Date.now) {
  const summaryOf = (doc: CityDocument): CitySummary => {
    const spawn = citySpawnStatus(doc);
    return {
      id: doc.id, name: doc.name, extent: doc.extent, revision: doc.revision, updatedAt: now(),
      spawnStatus: spawn.status,
      ...(spawn.status === 'ready' ? {} : { spawnReason: spawn.reason }),
    };
  };
  async function persist(doc: CityDocument, backup: string | null) {
    const checked = readCityDocument(doc);
    await backend.write({ summary: summaryOf(checked), json: cityJSON(checked), backup });
    return checked;
  }
  return {
    async list(): Promise<CitySummary[]> {
      return (await backend.list()).sort((a, b) => b.updatedAt - a.updatedAt);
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
    /** Import is validated before it can replace or join the library. */
    async importJSON(text: string): Promise<CityDocument> {
      const doc = readCityJSON(text);
      if (await backend.read(doc.id)) doc.id = newCityId(doc.seed);
      doc.revision = Math.max(1, doc.revision);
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

export function browserCityRepository(): CityRepository {
  return createCityRepository(createIndexedDbCityBackend());
}
