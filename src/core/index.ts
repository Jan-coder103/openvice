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

/** Plain simulation pose shared by adapters; no engine objects cross this port. */
export interface PhysicsPose {
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly rotation: { readonly x: number; readonly y: number; readonly z: number; readonly w: number };
}

export const PHYSICS_STEP_SECONDS = 1 / 60;
/** Maximum fixed steps executed per animation frame; remaining debt stays in the backlog. */
export const MAX_FIXED_STEPS_PER_FRAME = 8;

/** R017: bound work per frame while retaining all simulation debt, never skipping collisions. */
export function createFixedStepClock(step: () => void | boolean): {
  reset(): void;
  advance(timeMs: number): { readonly steps: number; readonly alpha: number; readonly backlogSeconds: number };
} {
  let previous: number | undefined;
  let accumulator = 0;
  return {
    reset() { previous = undefined; accumulator = 0; },
    advance(timeMs) {
      if (!Number.isFinite(timeMs)) throw new Error('Frame time must be finite.');
      if (previous !== undefined && timeMs < previous) throw new Error('Frame time must be monotonic.');
      if (previous !== undefined) accumulator += (timeMs - previous) / 1000;
      previous = timeMs;
      let steps = 0;
      while (accumulator + 1e-10 >= PHYSICS_STEP_SECONDS && steps < MAX_FIXED_STEPS_PER_FRAME) {
        if (step() === false) break;
        accumulator = Math.max(0, accumulator - PHYSICS_STEP_SECONDS);
        if (accumulator < 1e-10) accumulator = 0;
        steps += 1;
      }
      return { steps, alpha: Math.min(1, accumulator / PHYSICS_STEP_SECONDS),
        backlogSeconds: accumulator };
    },
  };
}

/** Serializes ownership transfers; stop invalidates even an unfinished asynchronous start. */
export function createSessionLifecycle<T extends DisposableSession>(create: () => Promise<T>): {
  start(): Promise<T | undefined>;
  /** Serialized ownership transfer: dispose the current session, create
   * a candidate locally and publish it only if this transition is still
   * current. A stop/replace during creation drains it, disposes the
   * candidate unpublished and resolves undefined. */
  replace(createNext: () => Promise<T>): Promise<T | undefined>;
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
    replace(createNext) {
      const token = ++generation;
      return enqueue(async () => {
        const previous = active;
        active = undefined;
        await previous?.dispose();
        if (closed || token !== generation) return undefined;
        const candidate = await createNext();
        if (closed || token !== generation) { await candidate.dispose(); return undefined; }
        active = candidate;
        return active;
      });
    },
    stop,
    dispose() { closed = true; return stop(); },
  };
}

/** Horizontal screen directions supplied by rendering, independent of engine objects. */
export interface GroundDirections {
  readonly right: { readonly x: number; readonly z: number };
  readonly up: { readonly x: number; readonly z: number };
}
export interface SceneBox {
  readonly position: PhysicsPose['position'];
  readonly halfExtents: PhysicsPose['position'];
}

/** A fixed upright primitive. */
export interface FixedCylinder {
  readonly position: PhysicsPose['position'];
  readonly radius: number;
  readonly halfHeight: number;
}

/** Plain indexed triangle geometry shared at the rendering/physics boundary. */
export interface StaticTriangleMesh {
  readonly vertices: Float32Array;
  readonly indices: Uint32Array;
}
