import { readCityPoiProgress } from './city-poi-progress.ts';
import type { CityPoiProgress } from './city-poi-progress.ts';
import type { CityBackend, CityProgressRecord } from './city-store.ts';

/**
 * F147 per-city progress contract (D-203). Row = immutable city ID in
 * the IndexedDB `progress` store (DB v4), generation-CAS guarded; the
 * original save key/bytes are never touched. Copies/imports receive a
 * new city ID in the repository, so they can never inherit another
 * city's wallet or progress. Rename keeps the ID and therefore the
 * progress. Corrupt progress is never replaced until explicit reset.
 * Schema v2 (F149) adds the last driven placed vehicle; copies/imports
 * get a new city ID, so they inherit no vehicle either.
 * Pre-v4 localStorage checkpoints (key below) migrate lazily.
 */
export const CITY_PROGRESS_VERSION = 2;
export const cityProgressKey = (cityId: string) => 'openvice.city-progress.' + cityId;

/** F149: last driven placed vehicle on this map (menu Play only).
 * Position is the art datum x/z plus yaw; optional y identifies the
 * saved support/water layer (older v2 rows omit it). Height is re-derived and
 * validated against support/water/landing on load, so an edited map
 * can never resurrect the vehicle inside a house or under terrain.
 * Fuel/integrity are fractions 0..1. Adopted traffic cars have no
 * placement and are never stored. */
export type CityProgressVehicle = Readonly<{
  placementId: string;
  x: number; z: number; yaw: number; y?: number;
  fuel: number;
  integrity: number;
}>;

export type CityProgress = Readonly<{
  version: typeof CITY_PROGRESS_VERSION;
  cityId: string;
  /** City document revision the checkpoint was written against. */
  revision: number;
  /** Last-known-safe standing place; `y` is its support height, so a
   * deck/underpass level survives and re-terraformed ground is caught.
   * Absent in checkpoints written before the height was recorded. */
  place: Readonly<{ x: number; z: number; y?: number }> | null;
  balance: number;
  health: number;
  /** Day/night cycle offset seconds, so time of day survives restart. */
  dayOffset: number;
  updatedAt: number;
  /** Last driven placed vehicle (schema v2); null = authored state.
   * Absent in v1 checkpoints, which validate as null. */
  vehicle: CityProgressVehicle | null;
  /** Optional F150 per-map POI ledger, added to the compatible v2 row. */
  poi?: CityPoiProgress;
}>;

type StoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A corrupt vehicle field never poisons the whole checkpoint: it
 * drops to null and the vehicle returns to its authored state. */
function validateCityProgressVehicle(value: unknown): CityProgressVehicle | null {
  if (!isRecord(value)) return null;
  const { placementId, x, z, yaw, y, fuel, integrity } = value;
  if (typeof placementId !== 'string' || placementId.length < 1
    || placementId.length > 128 || placementId.startsWith('adopted:')
    || !finite(x) || !finite(z) || !finite(yaw)
    || (y !== undefined && !finite(y))
    || !finite(fuel) || fuel < 0 || fuel > 1
    || !finite(integrity) || integrity < 0 || integrity > 1) return null;
  return { placementId, x, z, yaw, ...(y !== undefined ? { y } : {}), fuel, integrity };
}

/** Validate a checkpoint object (IndexedDB row or decoded legacy JSON).
 * Schema v1 (no vehicle) upgrades in memory to v2 with vehicle null;
 * the stored row is rewritten as v2 on the next confirmed write. */
export function validateCityProgress(value: unknown, cityId: string): CityProgress {
  if (!isRecord(value) || (value.version !== 1
      && value.version !== CITY_PROGRESS_VERSION) ||
    value.cityId !== cityId || !finite(value.revision) || value.revision < 1 ||
    !finite(value.balance) || !Number.isSafeInteger(value.balance) || value.balance < 0 ||
    !finite(value.health) || value.health < 0 || value.health > 100 ||
    !finite(value.dayOffset) || value.dayOffset < 0 || !finite(value.updatedAt))
    throw Error('Unsupported or invalid city progress.');
  const place = isRecord(value.place) && finite(value.place.x) && finite(value.place.z)
    ? { x: value.place.x, z: value.place.z,
        ...(finite(value.place.y) ? { y: value.place.y } : {}) } : null;
  return {
    version: CITY_PROGRESS_VERSION, cityId, revision: value.revision, place,
    balance: value.balance, health: value.health,
    dayOffset: value.dayOffset, updatedAt: value.updatedAt,
    vehicle: value.version === CITY_PROGRESS_VERSION
      ? validateCityProgressVehicle(value.vehicle) : null,
    ...(value.poi !== undefined ? { poi: readCityPoiProgress(value.poi,validateCityProgressVehicle) } : {}),
  };
}

export function decodeCityProgress(raw: string, cityId: string): CityProgress {
  if (raw.length > 512 * 1024) throw Error('Oversized city progress.');
  return validateCityProgress(JSON.parse(raw) as unknown, cityId);
}

/**
 * Session progress status. 'conflicted'/'deleted' are terminal for the
 * session: another tab won the generation CAS (or deleted the city),
 * this session keeps playing locally and never writes again. No merge.
 */
export type CityProgressStatus =
  'ready' | 'unavailable' | 'unreadable' | 'conflicted' | 'deleted';

/**
 * Per-city progress in IndexedDB (DB v4 `progress` store), CAS-guarded
 * by a generation counter shared with city deletion: every write/reset
 * runs in one transaction with the city row, so a stale tab, a reset in
 * another tab, or a delete can never be overwritten or resurrected.
 * Legacy localStorage checkpoints migrate lazily, create-if-absent, on
 * first load; the legacy key is removed only after that commit (a
 * corrupt legacy checkpoint stays unreadable, key kept, until reset).
 */
export function createCityProgressStore(
  backend: CityBackend,
  legacyStorage: (() => StoragePort) | null,
  cityId: string,
) {
  const key = cityProgressKey(cityId);
  let status: CityProgressStatus = 'ready';
  let generation: number | null = null;
  let confirmed: string | null = null;
  const terminal = () => status === 'conflicted' || status === 'deleted';
  const removeLegacy = () => {
    try { legacyStorage?.().removeItem(key); } catch { /* inert orphan */ }
  };
  type Outcome =
    | { kind: 'ok'; generation: number; checkpoint: CityProgress | null }
    | { kind: 'unreadable'; generation: number }
    | { kind: 'conflicted' | 'deleted' };
  return {
    async load(): Promise<CityProgress | null> {
      let legacyRaw: string | null = null;
      try { legacyRaw = legacyStorage?.().getItem(key) ?? null; }
      catch { legacyRaw = null; }
      let outcome: Outcome & { removeLegacy?: boolean };
      try {
        outcome = await backend.transact(['cities', 'progress'],
          legacyRaw === null ? 'readonly' : 'readwrite', async tx => {
            const city = await tx.get('cities', cityId);
            const record = await tx.get<CityProgressRecord>('progress', cityId);
            if (!city || record?.deleted)
              return { kind: 'deleted', removeLegacy: legacyRaw !== null } as const;
            if (record) {
              // A stored row wins over any stale legacy key.
              if (record.checkpoint === null)
                return { kind: 'ok', generation: record.generation, checkpoint: null,
                  removeLegacy: legacyRaw !== null } as const;
              try {
                return { kind: 'ok', generation: record.generation,
                  checkpoint: validateCityProgress(record.checkpoint, cityId),
                  removeLegacy: legacyRaw !== null } as const;
              } catch {
                return { kind: 'unreadable', generation: record.generation,
                  removeLegacy: legacyRaw !== null } as const;
              }
            }
            if (legacyRaw === null)
              return { kind: 'ok', generation: 0, checkpoint: null } as const;
            let checkpoint: CityProgress;
            try { checkpoint = decodeCityProgress(legacyRaw, cityId); }
            catch { return { kind: 'unreadable', generation: 0 } as const; }
            // Create-if-absent migration: serialized with every other
            // progress transaction, so a concurrent tab either wins
            // this row or adopts it; the key goes only after commit.
            await tx.put('progress', {
              cityId, generation: 1, checkpoint, updatedAt: checkpoint.updatedAt,
            } satisfies CityProgressRecord);
            return { kind: 'ok', generation: 1, checkpoint, removeLegacy: true } as const;
          });
      } catch {
        status = 'unavailable';
        generation ??= 0;
        return null;
      }
      if (outcome.removeLegacy) removeLegacy();
      if (outcome.kind === 'ok') {
        status = 'ready';
        generation = outcome.generation;
        confirmed = outcome.checkpoint ? JSON.stringify(outcome.checkpoint) : null;
        return outcome.checkpoint;
      }
      if (outcome.kind === 'unreadable') {
        status = 'unreadable';
        generation = outcome.generation;
        return null;
      }
      status = outcome.kind;
      return null;
    },
    async write(progress: CityProgress): Promise<boolean> {
      if (terminal() || status === 'unreadable' || progress.cityId !== cityId)
        return false;
      if (generation === null) await this.load();
      if (terminal() || (status as CityProgressStatus) === 'unreadable') return false;
      const next = JSON.stringify(progress);
      if (next === confirmed && status === 'ready') return true;
      const expected = generation ?? 0;
      let outcome: Outcome;
      try {
        outcome = await backend.transact(['cities', 'progress'], 'readwrite', async tx => {
          const city = await tx.get('cities', cityId);
          const record = await tx.get<CityProgressRecord>('progress', cityId);
          if (!city || record?.deleted) return { kind: 'deleted' } as const;
          if ((record?.generation ?? 0) !== expected)
            return { kind: 'conflicted' } as const;
          await tx.put('progress', {
            cityId, generation: expected + 1, checkpoint: progress,
            updatedAt: progress.updatedAt,
          } satisfies CityProgressRecord);
          return { kind: 'ok', generation: expected + 1, checkpoint: progress } as const;
        });
      } catch {
        status = 'unavailable';
        return false;
      }
      if (outcome.kind === 'ok') {
        status = 'ready';
        generation = outcome.generation;
        confirmed = next;
        return true;
      }
      if (outcome.kind === 'conflicted' || outcome.kind === 'deleted')
        status = outcome.kind;
      return false;
    },
    /**
     * Explicit reset: fresh checkpoint at generation+1 in one
     * transaction. Works from 'unreadable' (that is its purpose), never
     * from a stale generation: a reset/delete/write in another tab
     * makes this session conflicted/deleted and nothing is applied.
     */
    async reset(fresh: CityProgress): Promise<boolean> {
      if (terminal() || fresh.cityId !== cityId) return false;
      if (generation === null) await this.load();
      if (terminal()) return false;
      const expected = generation ?? 0;
      let outcome: Outcome;
      try {
        outcome = await backend.transact(['cities', 'progress'], 'readwrite', async tx => {
          const city = await tx.get('cities', cityId);
          const record = await tx.get<CityProgressRecord>('progress', cityId);
          if (!city || record?.deleted) return { kind: 'deleted' } as const;
          if ((record?.generation ?? 0) !== expected)
            return { kind: 'conflicted' } as const;
          await tx.put('progress', {
            cityId, generation: expected + 1, checkpoint: fresh,
            updatedAt: fresh.updatedAt,
          } satisfies CityProgressRecord);
          return { kind: 'ok', generation: expected + 1, checkpoint: fresh } as const;
        });
      } catch {
        if (status !== 'unreadable') status = 'unavailable';
        return false;
      }
      if (outcome.kind === 'ok') {
        status = 'ready';
        generation = outcome.generation;
        confirmed = JSON.stringify(fresh);
        removeLegacy();
        return true;
      }
      if (outcome.kind === 'conflicted' || outcome.kind === 'deleted')
        status = outcome.kind;
      return false;
    },
    status: () => status,
    generation: () => generation,
  };
}
export type CityProgressStore = ReturnType<typeof createCityProgressStore>;

/** Fresh-start state after an explicit reset (place = authored spawn). */
export const CITY_PROGRESS_FRESH_DAY_OFFSET = 180;

/**
 * A zero-health checkpoint means the player died as it was written:
 * respawn healed at the authored spawn instead of loading dead.
 * Balance and time of day survive.
 */
export function normalizeLoadedCityProgress(progress: CityProgress | null):
  { progress: CityProgress | null; respawned: boolean } {
  if (!progress || progress.health > 0) return { progress, respawned: false };
  return { progress: { ...progress, health: 100, place: null }, respawned: true };
}

/** Scoped, actionable warning for HUD banner / pause menu; null when healthy. */
export function cityProgressWarning(status: CityProgressStatus): string | null {
  if (status === 'conflicted')
    return 'Progress was changed in another tab — this session will not save.';
  if (status === 'deleted')
    return 'This map was deleted in another tab — this session will not save.';
  if (status === 'unreadable')
    return 'Saved progress for this map is unreadable and will not be overwritten. '
      + 'Use Reset progress below to start fresh.';
  if (status === 'unavailable')
    return 'Progress for this map cannot be saved in this browser session.';
  return null;
}

/**
 * Reset semantics: the fresh state (spawn place, empty wallet, full
 * health, fresh day offset) is applied only after the fresh checkpoint
 * actually committed at the next generation. On conflict/storage
 * failure nothing is applied and the caller must not report success.
 */
export async function resetCityProgress(
  store: CityProgressStore, fresh: CityProgress, applyFresh: () => void,
): Promise<boolean> {
  if (!await store.reset(fresh)) return false;
  applyFresh();
  return true;
}

/**
 * Inspect/no-write policy: editor test Play never writes progress, and
 * menu Play writes only when saves are enabled for the session (an
 * ?inspect=1 route without save opt-in gets no production store).
 */
export function progressStoreForPlay(options: {
  mode: 'editor' | 'menu'; savesEnabled: boolean;
  backend: CityBackend; storage: () => StoragePort; cityId: string;
}): CityProgressStore | null {
  if (options.mode !== 'menu' || !options.savesEnabled) return null;
  return createCityProgressStore(options.backend, options.storage, options.cityId);
}

/**
 * Session writer: ownership gate + write coalescing.
 *
 * A session is `playable` once constructed but only `owned` once the
 * lifecycle actually published it (modes.ts activate() after replace).
 * No progress write or reset happens before activation, and disposing a
 * never-activated (cancelled) session writes nothing. Writes coalesce:
 * one transaction in flight, only the newest pending snapshot follows;
 * a snapshot counts as saved only once its write confirmed, so dirty
 * state never clears on an unconfirmed or superseded snapshot.
 */
export function createCityProgressWriter(
  store: Pick<CityProgressStore, 'write' | 'reset' | 'status'> | null,
  onStatus: (status: CityProgressStatus) => void = () => {},
) {
  let owned = false, disposed = false, resetting = false;
  let seq = 0, confirmedSeq = 0;
  let pending: { snapshot: CityProgress; seq: number; epoch: number } | null = null;
  let epoch = 0;
  let inFlight: Promise<boolean> | null = null;
  let resetPromise: Promise<boolean> | null = null;
  const notify = () => { if (store) onStatus(store.status()); };
  function pump(): Promise<boolean> {
    if (inFlight) return inFlight;
    if (!pending || !owned || disposed || resetting || !store)
      return Promise.resolve(confirmedSeq >= seq);
    const { snapshot, seq: snapshotSeq } = pending;
    pending = null;
    inFlight = (async () => {
      const ok = await store.write(snapshot).catch(() => false);
      inFlight = null;
      if (ok) confirmedSeq = Math.max(confirmedSeq, snapshotSeq);
      notify();
      // Newest pending snapshot follows a confirmed write; after a
      // failure it waits for the next request/flush instead of looping.
      if (pending && ok) return pump();
      return ok;
    })();
    return inFlight;
  }
  async function drain(): Promise<void> {
    while (inFlight || pending) {
      if (resetting && resetPromise) { await resetPromise.catch(() => false); continue; }
      const before = inFlight;
      await pump();
      // A failed attempt with nothing newer pending ends the drain;
      // the unconfirmed snapshot stays dirty for the next request.
      if (!inFlight && !pending) break;
      if (before === inFlight && !pending) break;
    }
  }
  return {
    activate() { owned = true; notify(); },
    owned: () => owned,
    dirty: () => seq > confirmedSeq,
    status: (): CityProgressStatus => store?.status() ?? 'unavailable',
    /** Queue a snapshot; resolves true once it (or a newer one) saved. */
    async request(snapshot: CityProgress): Promise<boolean> {
      if (!store || !owned || disposed) return false;
      const mySeq = ++seq;
      pending = { snapshot, seq: mySeq, epoch };
      await drain();
      return confirmedSeq >= mySeq;
    },
    /** Await the final flush (exit/dispose): newest snapshot, one attempt. */
    async flush(snapshot?: CityProgress): Promise<boolean> {
      if (!store || !owned || disposed) return false;
      if (snapshot) {
        const mySeq = ++seq;
        pending = { snapshot, seq: mySeq, epoch };
        await drain();
        return confirmedSeq >= mySeq;
      }
      await drain();
      return confirmedSeq >= seq;
    },
    /**
     * Reset serialized with writes: in-flight write settles first,
     * pre-reset pending snapshots are discarded, fresh state applies
     * only after the fresh checkpoint commits.
     */
    async reset(fresh: CityProgress, applyFresh: () => void): Promise<boolean> {
      if (!store || !owned || disposed) return false;
      resetting = true;
      resetPromise = (async () => {
        if (inFlight) await inFlight.catch(() => false);
        pending = null;
        const ok = await resetCityProgress(store as CityProgressStore, fresh, applyFresh);
        if (ok) confirmedSeq = seq;
        notify();
        return ok;
      })();
      try { return await resetPromise; }
      finally {
        resetting = false;
        resetPromise = null;
        // Snapshots requested before/during the reset carry pre-reset
        // state; writing them would resurrect what reset just cleared.
        epoch++;
        if (pending && pending.epoch < epoch) pending = null;
        if (pending) void pump();
      }
    },
    /** Never-activated sessions dispose without any write. */
    dispose() { disposed = true; pending = null; },
  };
}
export type CityProgressWriter = ReturnType<typeof createCityProgressWriter>;
