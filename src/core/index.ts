/** R032: plain startup data; no renderer, physics engine or DOM objects cross this port. */
export interface DependencyVersions {
  readonly rendering: string;
  readonly physics: string;
}

export interface StartupDependencies {
  readonly checkRendering: () => string;
  readonly initializePhysics: () => Promise<string>;
}

/** Failures propagate to the composition root, which owns user-facing reporting. */
export async function initializeApplication(
  dependencies: StartupDependencies,
): Promise<DependencyVersions> {
  const rendering = dependencies.checkRendering();
  const physics = await dependencies.initializePhysics();
  return { rendering, physics };
}

export interface FrameLoopOptions {
  readonly requestFrame: (callback: (time: number) => void) => number;
  readonly cancelFrame: (id: number) => void;
  readonly render: (time: number) => void;
  readonly onError: (error: unknown) => void;
}

/** R010: one pending frame, with cancellation before owned resources are released. */
export function startFrameLoop(options: FrameLoopOptions): { stop(): void } {
  let stopped = false;
  let pending: number | undefined;
  const stop = (): void => {
    stopped = true;
    if (pending !== undefined) options.cancelFrame(pending);
    pending = undefined;
  };
  const tick = (time: number): void => {
    pending = undefined;
    if (stopped) return;
    try { options.render(time); }
    catch (error: unknown) { stop(); options.onError(error); return; }
    if (!stopped) pending = options.requestFrame(tick);
  };
  pending = options.requestFrame(tick);
  return { stop };
}

export interface DisposableSession {
  dispose(): Promise<void>;
}

/** Serializes ownership transfers; stop invalidates even an unfinished asynchronous start. */
export function createSessionLifecycle<T extends DisposableSession>(create: () => Promise<T>): {
  start(): Promise<T | undefined>;
  stop(): Promise<void>;
  dispose(): Promise<void>;
} {
  let active: T | undefined;
  let generation = 0;
  let closed = false;
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <R>(operation: () => Promise<R>): Promise<R> => {
    const result = queue.then(operation);
    queue = result.catch(() => undefined);
    return result;
  };
  const stop = (): Promise<void> => {
    generation += 1;
    return enqueue(async () => {
      const previous = active;
      active = undefined;
      await previous?.dispose();
    });
  };
  return {
    start() {
      const token = generation;
      return enqueue(async () => {
        if (closed || token !== generation) return undefined;
        if (active) return active;
        const candidate = await create();
        if (closed || token !== generation) { await candidate.dispose(); return undefined; }
        active = candidate;
        return active;
      });
    },
    stop,
    dispose() { closed = true; return stop(); },
  };
}
