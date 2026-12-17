/** R005/R048: immutable spatial definition, independent of a running scene session. */
export interface WorldDefinition {
  readonly id: string;
  readonly revision: number;
  readonly seed: string;
  readonly tileSize: number;
}

export interface TileCoordinates {
  readonly x: number;
  readonly z: number;
}

export interface TileIdentity {
  readonly id: string;
  readonly worldId: string;
  readonly worldRevision: number;
  readonly coordinates: TileCoordinates;
  readonly bounds: { readonly min: TileCoordinates; readonly max: TileCoordinates };
}

export interface WorldContextSnapshot {
  readonly worldId: string;
  readonly revision: number;
  readonly disposed: boolean;
}

export interface WorldContext {
  readonly definition: WorldDefinition;
  getTile(coordinates: TileCoordinates): TileIdentity;
  getTileAt(position: TileCoordinates): TileIdentity;
  getSnapshot(): WorldContextSnapshot;
  dispose(): void;
}

/** A revision identifies both the seed and spatial grid; change it when either changes. */
export function createWorldDefinition(options: WorldDefinition): WorldDefinition {
  if (typeof options.id !== 'string' || options.id.length > 64
    || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(options.id)
    || !Number.isSafeInteger(options.revision) || options.revision < 1
    || typeof options.seed !== 'string' || options.seed.length === 0 || options.seed.length > 128
    || options.seed.trim() !== options.seed
    || !Number.isFinite(options.tileSize) || options.tileSize <= 0) {
    throw new Error('Invalid world definition.');
  }
  return Object.freeze({ id: options.id, revision: options.revision, seed: options.seed, tileSize: options.tileSize });
}

function axisBounds(coordinate: number, size: number): readonly [number, number] {
  if (!Number.isSafeInteger(coordinate) || !Number.isSafeInteger(coordinate + 1)) {
    throw new Error('Invalid tile coordinate.');
  }
  const min = coordinate * size;
  const max = (coordinate + 1) * size;
  if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) {
    throw new Error('Tile bounds are not representable.');
  }
  return [min === 0 ? 0 : min, max === 0 ? 0 : max];
}

/** Half-open bounds use the same multiplication on either side of every shared seam. */
function axisAt(position: number, size: number): number {
  if (!Number.isFinite(position)) throw new Error('Invalid world position.');
  let coordinate = Math.floor(position / size);
  const [min, max] = axisBounds(coordinate, size);
  // Correct division rounding at a representable seam, including negative underflow to -0.
  if (position < min) coordinate -= 1;
  else if (position >= max) coordinate += 1;
  else return coordinate === 0 ? 0 : coordinate;
  const [correctedMin, correctedMax] = axisBounds(coordinate, size);
  if (position < correctedMin || position >= correctedMax) {
    throw new Error('World position cannot be assigned to a tile.');
  }
  return coordinate === 0 ? 0 : coordinate;
}

/** Owns session validity only; adapters and their resources remain owned by the root. */
export function createWorldContext(source: WorldDefinition): WorldContext {
  const definition = createWorldDefinition(source);
  // Session-local direct-mapped cache. The hash selects a slot, never an identity:
  // full coordinates still have to match, including beyond the 32-bit range.
  const cache = new Array<TileIdentity | undefined>(1024);
  const prefix = `${definition.id}@${definition.revision}:`;
  let disposed = false;
  const assertActive = (): void => { if (disposed) throw new Error('World context disposed.'); };
  const getTile = (coordinates: TileCoordinates): TileIdentity => {
    assertActive();
    const x = coordinates.x === 0 ? 0 : coordinates.x;
    const z = coordinates.z === 0 ? 0 : coordinates.z;
    const index = (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) & (cache.length - 1);
    const cached = cache[index];
    if (cached && cached.coordinates.x === x && cached.coordinates.z === z) return cached;
    const [minX, maxX] = axisBounds(x, definition.tileSize);
    const [minZ, maxZ] = axisBounds(z, definition.tileSize);
    return cache[index] = Object.freeze({ id: `${prefix}${x},${z}`,
      worldId: definition.id, worldRevision: definition.revision,
      coordinates: Object.freeze({ x, z }),
      bounds: Object.freeze({ min: Object.freeze({ x: minX, z: minZ }), max: Object.freeze({ x: maxX, z: maxZ }) }) });
  };
  return Object.freeze({
    definition, getTile,
    getTileAt(position: TileCoordinates): TileIdentity {
      assertActive();
      return getTile({ x: axisAt(position.x, definition.tileSize), z: axisAt(position.z, definition.tileSize) });
    },
    getSnapshot: (): WorldContextSnapshot => Object.freeze({ worldId: definition.id, revision: definition.revision, disposed }),
    dispose() { disposed = true; cache.fill(undefined); },
  });
}

export interface TileResource { dispose(): void }
/** Preparation cannot attach scene objects/bodies. Activation transfers runtime ownership. */
export interface PreparedTile extends TileResource { activate(): TileResource }
export interface TileRelevance {
  readonly wanted: readonly TileIdentity[];
  readonly retained: readonly TileIdentity[];
  readonly protected: readonly TileIdentity[];
}

/** Keep an actor's complete collision footprint, or defer the entire actor.
 * The caller orders candidates by gameplay importance and owns their lifetime. */
export function fitCollisionFootprints<T extends { readonly tiles: readonly TileIdentity[] }>(
  essential: readonly TileIdentity[], candidates: readonly T[], maxResident: number,
): { tiles: TileIdentity[]; deferred: T[] } {
  const tiles = new Map(essential.map(tile => [tile.id, tile]));
  if (tiles.size > maxResident) throw new Error('Essential collision exceeds streaming budget.');
  const deferred: T[] = [];
  for (const candidate of candidates) {
    const extra = new Map(candidate.tiles.filter(tile => !tiles.has(tile.id)).map(tile => [tile.id, tile]));
    if (tiles.size + extra.size > maxResident) deferred.push(candidate);
    else for (const [id, tile] of extra) tiles.set(id, tile);
  }
  return { tiles: [...tiles.values()], deferred };
}

/**
 * Prioritize optional scenery into the resident budget.
 * Collision protection must already fit, and is never partially accepted.
 * Visible tiles win over retained-only; nearer tiles win inside each class.
 */
export function capTileRelevance(relevance: TileRelevance, maxResident: number,
  center: TileCoordinates): TileRelevance {
  const distance = (tile: TileIdentity): number => Math.hypot(
    (tile.bounds.min.x + tile.bounds.max.x) / 2 - center.x,
    (tile.bounds.min.z + tile.bounds.max.z) / 2 - center.z);
  const take = (seed: readonly TileIdentity[], extra: readonly TileIdentity[]): TileIdentity[] => {
    const seen = new Set(seed.map(tile => tile.id));
    const rest = [...new Map(extra.filter(tile => !seen.has(tile.id))
      .map(tile => [tile.id, tile])).values()].sort((a, b) => distance(a) - distance(b));
    return [...seed, ...rest].slice(0, maxResident);
  };
  const protectedTiles = [...new Map(relevance.protected.map(tile => [tile.id, tile])).values()];
  if (protectedTiles.length > maxResident) throw new Error('Protected collision exceeds streaming budget.');
  const wanted = take(protectedTiles, relevance.wanted);
  const retained = take(wanted, relevance.retained);
  return { protected: protectedTiles, wanted, retained };
}

export interface TileStreamingOptions {
  readonly maxResident: number;
  readonly maxConcurrentLoads: number;
  readonly workPerUpdate: number;
  readonly load: (tile: TileIdentity, signal: AbortSignal) => PreparedTile | Promise<PreparedTile>;
  readonly onError: (error: unknown) => void;
}

/** R005/R042: bounded residency with transactional activation and stale-load cancellation. */
export function createTileStreamer(context: WorldContext, options: TileStreamingOptions) {
  const { maxResident, maxConcurrentLoads, workPerUpdate } = options;
  if (![maxResident, maxConcurrentLoads, workPerUpdate].every(value => Number.isSafeInteger(value) && value > 0)
    || maxConcurrentLoads > maxResident) throw new Error('Invalid streaming budget.');
  type Entry = { tile: TileIdentity; state: 'requested' | 'loading' | 'active' | 'inactive';
    controller?: AbortController; prepared?: PreparedTile; resource?: TileResource };
  const entries = new Map<string, Entry>();
  const tasks = new Set<Promise<void>>();
  let disposed = false;
  let disposal: Promise<void> | undefined;
  let failure: unknown;
  const cleanupErrors: unknown[] = [];
  let loaded = 0;
  let unloaded = 0;
  let cancelled = 0;
  let peakResident = 0;
  let wanted = new Set<string>();
  let retained = new Set<string>();
  let protectedIds = new Set<string>();
  const report = (error: unknown): void => {
    failure ??= error;
    if (!disposed) options.onError(error);
  };
  const clean = (resource: TileResource): void => {
    try { resource.dispose(); }
    catch (error: unknown) { cleanupErrors.push(error); report(error); }
  };
  const assertActive = (): void => {
    if (disposed || context.getSnapshot().disposed) throw new Error('Tile streamer disposed.');
    if (failure !== undefined) throw failure;
  };
  const canonical = (tile: TileIdentity): TileIdentity => {
    const result = context.getTile(tile.coordinates);
    if (tile.id !== result.id || tile.worldId !== result.worldId || tile.worldRevision !== result.worldRevision) {
      throw new Error('Foreign tile identity.');
    }
    return result;
  };
  const resident = (): number => [...entries.values()].filter(entry => entry.state !== 'requested').length;
  const release = (entry: Entry): void => {
    if (entry.resource) { clean(entry.resource); delete entry.resource; unloaded++; }
    if (entry.prepared) { clean(entry.prepared); delete entry.prepared; }
    entries.delete(entry.tile.id);
  };
  const receive = (entry: Entry, prepared: PreparedTile): void => {
    if (disposed || entry.controller?.signal.aborted || entries.get(entry.tile.id) !== entry) {
      clean(prepared);
      if (entries.get(entry.tile.id) === entry) entries.delete(entry.tile.id);
    } else entry.prepared = prepared;
  };
  return {
    update(relevance: TileRelevance): void {
      assertActive();
      // Validate before changing residency. Truncation applies only to optional
      // work: refusing part of a protected footprint can deadlock its caller.
      const validated = {
        protected: relevance.protected.map(canonical),
        wanted: relevance.wanted.map(canonical),
        retained: relevance.retained.map(canonical),
      };
      const desired = new Map<string, TileIdentity>();
      const protectedNext = new Set<string>();
      for (const valid of validated.protected) {
        protectedNext.add(valid.id);
        desired.set(valid.id, valid);
      }
      if (protectedNext.size > maxResident) throw new Error('Protected collision exceeds streaming budget.');
      for (const valid of validated.wanted) {
        if (desired.size >= maxResident && !desired.has(valid.id)) continue;
        desired.set(valid.id, valid);
      }
      const keep = new Set<string>(desired.keys());
      for (const valid of validated.retained) {
        if (keep.size >= maxResident && !keep.has(valid.id)) continue;
        keep.add(valid.id);
      }
      protectedIds = protectedNext;
      wanted = new Set(desired.keys());
      retained = keep;
      let removals = 0;
      for (const entry of entries.values()) {
        const needed = wanted.has(entry.tile.id);
        if (entry.state === 'requested') {
          if (!needed) entries.delete(entry.tile.id);
        } else if (entry.state === 'loading') {
          if (!needed && !entry.controller?.signal.aborted) {
            entry.controller?.abort();
            cancelled++;
            if (entry.prepared) release(entry);
          }
        } else {
          entry.state = needed ? 'active' : 'inactive';
          if (!needed && !retained.has(entry.tile.id) && removals < workPerUpdate) { release(entry); removals++; }
        }
      }
      for (const tile of desired.values()) {
        if (!entries.has(tile.id)) entries.set(tile.id, { tile, state: 'requested' });
      }
      let activations = 0;
      // Protected work is always considered before visible/prefetch work.
      const ordered = [...entries.values()].sort((a, b) => Number(protectedIds.has(b.tile.id)) - Number(protectedIds.has(a.tile.id)));
      for (const entry of ordered) {
        if (entry.state !== 'loading' || !entry.prepared || entry.controller?.signal.aborted || activations >= workPerUpdate) continue;
        const prepared = entry.prepared;
        delete entry.prepared;
        try {
          entry.resource = prepared.activate();
          entry.state = wanted.has(entry.tile.id) ? 'active' : 'inactive';
          loaded++;
          activations++;
        } catch (error: unknown) { entries.delete(entry.tile.id); report(error); }
        finally { clean(prepared); }
      }
      let starts = 0;
      for (const entry of ordered) {
        if (entry.state !== 'requested' || !wanted.has(entry.tile.id) || starts >= workPerUpdate) continue;
        if (resident() >= maxResident) {
          const victim = [...entries.values()].find(candidate => candidate.state === 'inactive' && !wanted.has(candidate.tile.id));
          if (!victim || removals >= workPerUpdate) break;
          release(victim); removals++;
        }
        const loading = [...entries.values()].filter(candidate => candidate.state === 'loading').length;
        if (loading >= maxConcurrentLoads) break;
        entry.state = 'loading';
        entry.controller = new AbortController();
        starts++;
        peakResident = Math.max(peakResident, resident());
        try {
          const result = options.load(entry.tile, entry.controller.signal);
          if ('then' in result) {
            const task = Promise.resolve(result).then(prepared => receive(entry, prepared), (error: unknown) => {
              if (!entry.controller?.signal.aborted && !disposed) report(error);
              if (entries.get(entry.tile.id) === entry) entries.delete(entry.tile.id);
            });
            tasks.add(task);
            void task.finally(() => tasks.delete(task));
          } else receive(entry, result);
        } catch (error: unknown) { entries.delete(entry.tile.id); report(error); }
      }
      if (failure !== undefined) throw failure;
    },
    isReady(tiles: readonly TileIdentity[]): boolean {
      assertActive();
      return tiles.every(tile => Boolean(entries.get(canonical(tile).id)?.resource));
    },
    async waitForLoads(): Promise<void> { await Promise.all([...tasks]); },
    getSnapshot() {
      const tiles = [...entries.values()].map(entry => ({ id: entry.tile.id, state: entry.state, coordinates: entry.tile.coordinates,
        protected: protectedIds.has(entry.tile.id), ready: Boolean(entry.resource) })).sort((a, b) => a.id.localeCompare(b.id));
      return { disposed, resident: resident(), pendingLoads: tasks.size, loaded, unloaded, cancelled, peakResident,
        requested: tiles.filter(tile => tile.state === 'requested').length,
        active: tiles.filter(tile => tile.state === 'active').length,
        inactive: tiles.filter(tile => tile.state === 'inactive').length,
        loading: tiles.filter(tile => tile.state === 'loading').length, tiles };
    },
    dispose(): Promise<void> {
      if (disposal) return disposal;
      disposed = true;
      for (const entry of entries.values()) {
        entry.controller?.abort();
        if (entry.state !== 'loading' || entry.prepared) release(entry);
      }
      wanted.clear(); retained.clear(); protectedIds.clear();
      disposal = (async () => {
        await Promise.all([...tasks]);
        for (const entry of entries.values()) release(entry);
        if (cleanupErrors.length) throw new AggregateError(cleanupErrors, 'Tile cleanup failed.');
      })();
      return disposal;
    },
  };
}
