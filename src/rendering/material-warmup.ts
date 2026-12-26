import type { Object3D } from 'three/webgpu';
import type { ModelTracer } from '../profiling/trace.ts';

export type PrepareMaterial = (asset: string, root: Object3D) => Promise<void>;

/** Serial, scene-owned preparation of live templates and the initial loaded view.
 * No level-wide asset preload; pending and active jobs drain before resource teardown. */
export function createMaterialWarmup(compile: (root: Object3D) => Promise<void>,
  trace?: () => ModelTracer | undefined) {
  let stopped = false;
  let queue = Promise.resolve();
  const jobs = new Map<string, Promise<void>>();
  const prepare: PrepareMaterial = (asset, root) => {
    if (stopped) return Promise.resolve();
    const previous = jobs.get(asset);
    if (previous) return previous;
    const job = queue.then(async () => {
      if (stopped) return;
      const report = trace?.(), span = report?.span();
      try {
        await compile(root);
        if (!stopped && span) report?.event('material-prepare', asset, span);
      } catch {
        // Preparation is optional. Ordinary renderer submission is the fallback.
      }
    });
    jobs.set(asset, job);
    queue = job;
    return job;
  };
  return {
    prepare,
    stop() {
      stopped = true;
      jobs.clear();
      return queue;
    },
  };
}
