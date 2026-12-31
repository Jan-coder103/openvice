/**
 * F147 per-city progress contract (D-203). Key = immutable city ID in a
 * separate versioned namespace; the original save key/bytes are never
 * touched. Copies/imports receive a new city ID in the repository, so
 * they can never inherit another city's wallet or progress. Rename keeps
 * the ID and therefore the progress. Corrupt progress is never replaced
 * until the player explicitly resets it.
 */
export const CITY_PROGRESS_VERSION = 1;
export const cityProgressKey = (cityId: string) => 'openvice.city-progress.' + cityId;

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
}>;

type StoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function decodeCityProgress(raw: string, cityId: string): CityProgress {
  if (raw.length > 4096) throw Error('Oversized city progress.');
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value) || value.version !== CITY_PROGRESS_VERSION ||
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
  };
}

export function createCityProgressStore(storage: () => StoragePort, cityId: string) {
  const key = cityProgressKey(cityId);
  let availability: 'ready' | 'unavailable' | 'unreadable' = 'ready';
  let last: string | null = null;
  let loaded = false;
  return {
    load(): CityProgress | null {
      try { last = storage().getItem(key); }
      catch { availability = 'unavailable'; return null; }
      loaded = true;
      if (last === null) return null;
      try { return decodeCityProgress(last, cityId); }
      catch { availability = 'unreadable'; return null; }
    },
    write(progress: CityProgress): boolean {
      if (!loaded || availability === 'unreadable' || progress.cityId !== cityId) return false;
      const next = JSON.stringify(progress);
      if (next === last && availability === 'ready') return true;
      try { storage().setItem(key, next); }
      catch { availability = 'unavailable'; return false; }
      availability = 'ready';
      last = next;
      return true;
    },
    reset(): boolean {
      try { storage().removeItem(key); }
      catch { if (availability !== 'unreadable') availability = 'unavailable'; return false; }
      availability = 'ready';
      last = null;
      loaded = true;
      return true;
    },
    status: () => availability,
  };
}
export type CityProgressStore = ReturnType<typeof createCityProgressStore>;

/** Delete removes progress explicitly; a later city never reuses it. */
export function removeCityProgress(storage: () => StoragePort, cityId: string): void {
  try { storage().removeItem(cityProgressKey(cityId)); } catch { /* orphan is inert: keyed by dead id */ }
}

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

/** Scoped, actionable warning for the city pause menu; null when healthy. */
export function cityProgressWarning(status: 'ready' | 'unavailable' | 'unreadable'): string | null {
  if (status === 'unreadable')
    return 'Saved progress for this map is unreadable and will not be overwritten. '
      + 'Use Reset progress below to start fresh.';
  if (status === 'unavailable')
    return 'Progress for this map cannot be saved in this browser session.';
  return null;
}

/**
 * Reset semantics: the fresh state (spawn place, empty wallet, full
 * health, fresh day offset) is applied only after the stored progress
 * was actually deleted. On a storage failure nothing is applied and
 * the caller must not report success.
 */
export function resetCityProgress(store: CityProgressStore, applyFresh: () => void): boolean {
  if (!store.reset()) return false;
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
  storage: () => StoragePort; cityId: string;
}): CityProgressStore | null {
  if (options.mode !== 'menu' || !options.savesEnabled) return null;
  return createCityProgressStore(options.storage, options.cityId);
}
