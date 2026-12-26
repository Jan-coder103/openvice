import { Group, InstancedMesh, Matrix4 } from 'three/webgpu';
import type { BufferGeometry, Material, Mesh, Object3D } from 'three/webgpu';
import type { ModelTracer } from '../profiling/trace.ts';

export type PrepareMaterial = (asset: string, root: Object3D) => Promise<void>;

/** A bounded one-instance template per already cached source part. The actual
 * instanced geometry, finished material and shadow flags match live objects. */
export function instancedMaterialTemplate(asset: string, parts: readonly {
  geometry: BufferGeometry; material: Material | Material[]; matrix?: Matrix4;
}[], receiveShadow: boolean): Group {
  const root = new Group(), identity = new Matrix4();
  for (const part of parts) {
    const mesh = new InstancedMesh(part.geometry, part.material, 1);
    mesh.setMatrixAt(0, part.matrix ?? identity);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = receiveShadow;
    mesh.userData.traceAssetId = asset;
    root.add(mesh);
  }
  return root;
}
export function disposeMaterialTemplate(root: Group): void {
  for (const child of root.children) (child as InstancedMesh).dispose();
  root.clear();
}

/** The detached source is often far outside the gameplay camera. Keep the
 * live culling policy identical after the optional compile. */
export async function prepareDetachedMaterial(prepare: PrepareMaterial, asset: string, root: Object3D) {
  const flags: [Mesh, boolean][] = [];
  root.traverse(object => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    flags.push([mesh, mesh.frustumCulled]);
    mesh.frustumCulled = false;
  });
  try { await prepare(asset, root); }
  finally { for (const [mesh, culled] of flags) mesh.frustumCulled = culled; }
}

/** Serial, scene-owned preparation of live templates and the initial loaded view.
 * No level-wide asset preload; pending and active jobs drain before resource teardown. */
export function createMaterialWarmup(compile: (root: Object3D) => Promise<void>,
  trace?: () => ModelTracer | undefined) {
  let stopped = false;
  let queue = Promise.resolve();
  const jobs = new Map<string, Promise<void>>();
  // The same asset can have different processed geometry/material ownership in
  // separate loaders. Cache generic requests by the real source, not a filename.
  const sources = new WeakMap<Object3D, Promise<void>>();
  const enqueue: PrepareMaterial = (asset, root) => {
    if (stopped) return Promise.resolve();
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
    queue = job;
    return job;
  };
  const prepare: PrepareMaterial = (asset, root) => {
    if (stopped) return Promise.resolve();
    const previous = jobs.get(asset);
    if (previous) return previous;
    const job = enqueue(asset, root);
    jobs.set(asset, job);
    return job;
  };
  const prepareSource: PrepareMaterial = (asset, root) => {
    if (stopped) return Promise.resolve();
    const previous = sources.get(root);
    if (previous) return previous;
    const job = enqueue(asset, root);
    sources.set(root, job);
    return job;
  };
  return {
    prepare, prepareSource,
    stop() {
      stopped = true;
      jobs.clear();
      return queue;
    },
  };
}
