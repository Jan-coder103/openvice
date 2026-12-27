import { mapBuffers } from './map-preparation-buffers.ts';
import type { IslandMesh } from './island.ts';
import type { CustomPreparation, PreparationPayload, PreparationReply, PreparationRequest, TileRequest, MapRequest } from './map-preparation-kernel.ts';

export const MAP_DATA_BYTES = 8 * 1024 * 1024;
export const MAP_DATA_ENTRIES = 96;
type Answer<T = PreparationPayload> = { data: T; source: 'worker' | 'cache' | 'fallback' };

export function createMapDataCache(maxBytes = MAP_DATA_BYTES, maxEntries = MAP_DATA_ENTRIES) {
  const entries = new Map<string, { data: PreparationPayload; bytes: number }>();
  let bytes = 0;
  return {
    has: (key: string) => entries.has(key),
    get(key: string) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      entries.delete(key); entries.set(key, entry);
      return entry.data;
    },
    put(key: string, data: PreparationPayload) {
      const size = mapBuffers(data).reduce((sum, buffer) => sum + buffer.byteLength, key.length * 2);
      if (size > maxBytes || maxEntries < 1) return;
      const previous = entries.get(key);
      if (previous) { entries.delete(key); bytes -= previous.bytes; }
      while (entries.size && (entries.size >= maxEntries || bytes + size > maxBytes)) {
        const [old, entry] = entries.entries().next().value!;
        entries.delete(old); bytes -= entry.bytes;
      }
      entries.set(key, { data, bytes: size }); bytes += size;
    },
    drop(key: string) {
      const entry = entries.get(key);
      if (entry) { entries.delete(key); bytes -= entry.bytes; }
    },
    snapshot: () => ({ bytes, entries: entries.size, maxBytes, maxEntries }),
    clear() { entries.clear(); bytes = 0; },
  };
}

const cancelled = () => new DOMException('Map preparation cancelled.', 'AbortError');
function withAbort<T>(value: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return value;
  return new Promise<T>((resolve, reject) => {
    const abort = () => { signal.removeEventListener('abort', abort); reject(cancelled()); };
    if (signal.aborted) { abort(); return; }
    signal.addEventListener('abort', abort, { once: true });
    value.then(result => { signal.removeEventListener('abort', abort); resolve(result); },
      error => { signal.removeEventListener('abort', abort); reject(error); });
  });
}

/** One transferable payload at a time. Only idle workers take speculative work. */
export function createMapPreparation(makeWorker = () => new Worker(new URL('./map-preparation.worker.ts', import.meta.url), {type:'module'})) {
  const cache = createMapDataCache();
  let worker: Worker | undefined, broken = false, disposed = false;
  let active: { key: string; promise: Promise<Answer> } | undefined;
  let rejectWorker: ((error: Error) => void) | undefined;
  let customKey: string | undefined;
  let workerBuilds = 0, fallbackBuilds = 0, cacheHits = 0, prefetches = 0;
  class WorkerUnavailable extends Error {}
  const loseWorker = () => {
    broken = true;
    worker?.terminate(); worker = undefined;
    rejectWorker?.(new WorkerUnavailable('Map worker unavailable.'));
  };
  function requestWorker(request: PreparationRequest): Promise<PreparationPayload> {
    return new Promise((resolve, reject) => {
      if (broken || disposed) { reject(new WorkerUnavailable()); return; }
      try { worker ??= makeWorker(); }
      catch { loseWorker(); reject(new WorkerUnavailable()); return; }
      const target = worker;
      const timer = setTimeout(loseWorker, 10_000);
      const finish = () => {
        clearTimeout(timer);
        target.onmessage = target.onerror = target.onmessageerror = null;
        rejectWorker = undefined;
      };
      rejectWorker = error => { finish(); reject(error); };
      target.onerror = event => { event.preventDefault(); loseWorker(); };
      target.onmessageerror = loseWorker;
      target.onmessage = (event: MessageEvent<PreparationReply>) => {
        finish();
        if (event.data.ok) resolve(event.data.data);
        else reject(new Error(event.data.message));
      };
      try { target.postMessage(request); }
      catch { loseWorker(); }
    });
  }
  function launch(key: string, request: PreparationRequest, speculative: boolean): Promise<Answer> {
    const promise = (async (): Promise<Answer> => {
      let result: Answer;
      try {
        result = { data: await requestWorker(request), source: 'worker' };
        workerBuilds++;
      } catch (error) {
        if (disposed || speculative || !(error instanceof WorkerUnavailable)) throw error;
        const { prepareMapDataAsync } = await import('./map-preparation-kernel.ts');
        if (disposed) throw cancelled();
        result = { data: await prepareMapDataAsync(request), source: 'fallback' };
        fallbackBuilds++;
      }
      if (!disposed && (request.kind !== 'custom' || key === customKey)) cache.put(key, result.data);
      return result;
    })().finally(() => { if (active?.promise === promise) active = undefined; });
    active = { key, promise };
    return promise;
  }
  function prepare(key: string, request: TileRequest, signal?: AbortSignal): Promise<Answer<IslandMesh>>;
  function prepare(key: string, request: MapRequest, signal?: AbortSignal): Promise<Answer<CustomPreparation>>;
  function prepare(key: string, request: PreparationRequest, signal?: AbortSignal): Promise<Answer>;
  function prepare(key: string, request: PreparationRequest, signal?: AbortSignal): Promise<Answer> {
    if (disposed || signal?.aborted) return Promise.reject(cancelled());
    if (request.kind === 'custom' && customKey !== key) {
      if (customKey) cache.drop(customKey);
      customKey = key;
    }
    const cached = cache.get(key);
    if (cached) { cacheHits++; return Promise.resolve({ data: cached, source: 'cache' }); }
    if (active?.key === key) {
      // A demand can meet a speculative job. If the worker failed, retry on demand.
      return withAbort(active.promise, signal).catch(error =>
        error instanceof WorkerUnavailable && !disposed ? prepare(key, request, signal) : Promise.reject(error));
    }
    if (active) return withAbort(active.promise.catch(() => undefined), signal).then(() => prepare(key, request, signal));
    return withAbort(launch(key, request, false), signal);
  }
  return {
    prepare,
    cachedTile(key: string) {
      const result = cache.get(key);
      if (result !== undefined) cacheHits++;
      return result as IslandMesh | undefined;
    },
    prefetch(key: string, request: TileRequest) {
      if (disposed || broken || active || cache.has(key)) return false;
      prefetches++;
      void launch(key, request, true).catch(() => undefined);
      return true;
    },
    canPrefetch: () => !disposed && !broken && !active,
    snapshot: () => ({ ...cache.snapshot(), workerBuilds, fallbackBuilds, cacheHits, prefetches, busy: Boolean(active) }),
    dispose() { disposed = true; loseWorker(); cache.clear(); },
  };
}

export type MapPreparation = ReturnType<typeof createMapPreparation>;
