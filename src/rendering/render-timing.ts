import { InspectorBase, NoBlending } from 'three/webgpu';
import type { Camera, Material, Object3D, RenderTarget, Scene, WebGPURenderer } from 'three/webgpu';
import type { MainDrawCounts, MainDrawGroup } from '../profiling/drive-detail.ts';
import type { CpuKind, MaterialPass, PerformanceTrace } from '../profiling/trace.ts';

type RecordElapsed = (kind: CpuKind, elapsed: number) => void;

export function createPassAccounting(record: RecordElapsed, now = () => performance.now()) {
  const stack: { kind: CpuKind | null; start: number; excluded: number }[] = [];
  return {
    begin(kind: CpuKind | null) { stack.push({ kind, start: now(), excluded: 0 }); },
    end() {
      const pass = stack.pop();
      if (!pass) return;
      const elapsed = now() - pass.start;
      const parent = stack.at(-1);
      if (parent) parent.excluded += elapsed;
      if (pass.kind) record(pass.kind, Math.max(0, elapsed - pass.excluded));
    },
    matrices(elapsed: number) {
      const pass = stack.at(-1);
      if (pass) pass.excluded += elapsed;
      record('scene-matrices', elapsed);
    },
  };
}

function hook<T extends object, K extends keyof T>(target: T, key: K, replacement: T[K]) {
  const own = Object.getOwnPropertyDescriptor(target, key);
  target[key] = replacement;
  return () => {
    if (own) Object.defineProperty(target, key, own);
    else delete target[key];
  };
}

/** Three r188 uses a depth-only shadow target and a new scene name. */
export function isShadowRender(scene: Pick<Scene, 'name'>, target: RenderTarget | null) {
  if (!target) return false;
  return (scene.name.startsWith('Shadow Map / ') && target.depthTexture?.name === 'Shadow / Depth')
    || (scene.name.startsWith('Shadow Map [ ') && target.texture?.name === 'ShadowMap');
}

// The pinned Three inspector identifies the outer scene and nested shadow
// renders. Output/auxiliary passes and the renderer's outer setup stay in the
// total, not in main-pass submission. Nothing is patched outside this call.
export function measureRender(renderer: WebGPURenderer, world: Scene, trace: PerformanceTrace,
  webgl: boolean, submit: () => void, terrainMaterial?: Material, fallbackMaterial?: Material) {
  const previous = renderer.inspector;
  // Three's backend exposes these methods at runtime, but omits them from its types.
  type DrawObject = { object: Object3D & { isSkinnedMesh?: boolean; isInstancedMesh?: boolean; isBatchedMesh?: boolean }; material: Material };
  type PipelineBackend = { createProgram(...args: unknown[]): unknown; createRenderPipeline(...args: unknown[]): unknown;
    draw(renderObject: DrawObject, info?: unknown): unknown };
  const backend = renderer.backend as unknown as Partial<PipelineBackend>;
  const restorations: (() => void)[] = [];
  const passes = createPassAccounting(trace.cpuElapsed);
  const passStack: { pass: MaterialPass; drawStart: number; nestedDraws: number }[] = [];
  const previousBuilder = renderer.debug.onNodeBuilderCreated;
  const draw = backend.draw;
  const submittedMain: MainDrawCounts | undefined = draw && trace.drawGroupsActive() ? {} : undefined;
  // The pinned runtime exposes these fields, but its declarations omit them.
  type RuntimeBuilder = { material: Material; objectSpecific: boolean; build(): unknown };
  type RuntimeRenderObject = { object: Object3D; initialCacheKey: number };
  const label = (value: unknown) => typeof value === 'string' && value ? value.slice(0, 120) : null;
  let pipelineDepth = 0;
  class TimingInspector extends InspectorBase {
    override beginRender(_uid: string, scene: Scene, _camera: Camera, target: RenderTarget | null) {
      // Three can reuse the world scene while rendering its shadow target.
      const kind = isShadowRender(scene, target)
        ? 'shadow-pass-submission' : scene === world ? 'main-pass-submission' : null;
      passStack.push({ pass: kind === 'main-pass-submission' ? 'main' : kind === 'shadow-pass-submission' ? 'shadow' : 'other',
        drawStart: renderer.info.render.drawCalls, nestedDraws: 0 });
      passes.begin(kind);
    }
    override finishRender() {
      passes.end();
      const completed = passStack.pop();
      if (!completed) return;
      const inclusive = renderer.info.render.drawCalls - completed.drawStart;
      const parent = passStack.at(-1);
      if (parent) parent.nestedDraws += inclusive;
      trace.passDrawCalls(completed.pass, inclusive - completed.nestedDraws);
    }
  }
  const updateMatrices = world.updateMatrixWorld;
  const createProgram = backend.createProgram;
  const createPipeline = backend.createRenderPipeline;
  const timePipeline = <T>(run: () => T): T => {
    if (pipelineDepth++ > 0) {
      try { return run(); } finally { pipelineDepth--; }
    }
    const start = performance.now();
    trace.pipelineCall();
    try { return run(); } finally { pipelineDepth--; trace.cpu('shader-pipeline-submit', start); }
  };
  try {
    renderer.inspector = new TimingInspector();
    if (submittedMain && draw) {
      const stats = renderer.info.render;
      restorations.push(hook(backend, 'draw', function (this: typeof backend, renderObject: DrawObject, info?: unknown) {
        if (passStack.at(-1)?.pass !== 'main') return draw.call(this, renderObject, info);
        const beforeDraws = stats.drawCalls, beforeTriangles = stats.triangles;
        const result = draw.call(this, renderObject, info);
        const draws = stats.drawCalls - beforeDraws;
        if (draws <= 0) return result;
        const { object, material } = renderObject;
        const group: MainDrawGroup = material === terrainMaterial || material === fallbackMaterial ? 'surfaceShader'
          : material.transparent && material.blending !== NoBlending ? 'blended'
          : material.alphaTest > 0 ? 'cutout'
          : object.isSkinnedMesh ? 'skinned'
          : object.isInstancedMesh || object.isBatchedMesh ? 'instanced' : 'otherOpaque';
        const counts = submittedMain[group] ??= { draws: 0, triangles: 0 };
        counts.draws += draws;
        counts.triangles += stats.triangles - beforeTriangles;
        return result;
      }));
    }
    restorations.push(hook(renderer.debug, 'onNodeBuilderCreated', function (this: WebGPURenderer['debug'], node, renderObject) {
      previousBuilder?.call(this, node, renderObject);
      const builder = node as unknown as RuntimeBuilder;
      const { object, initialCacheKey } = renderObject as RuntimeRenderObject;
      const build = builder.build;
      restorations.push(hook(builder, 'build', function (this: RuntimeBuilder) {
        const material = this.material;
        const span = trace.span();
        if (!span) return build.call(this);
        let failed = true;
        try {
          const result = build.call(this);
          failed = false;
          return result;
        } finally {
          const end = performance.now();
          trace.materialBuild(span, end, {
            pass: passStack.at(-1)?.pass ?? 'other', cacheKey: initialCacheKey, objectId: object.id, objectType: object.type,
            assetId: label(object.userData.traceAssetId), subjectId: label(object.userData.traceSubjectId),
            objectName: label(object.name), materialId: material.id, materialType: material.type,
            materialName: label(material.name), materialVersion: material.version,
            objectSpecific: failed ? null : this.objectSpecific, failed,
          });
        }
      }));
    }));
    restorations.push(hook(world, 'updateMatrixWorld', function (this: Scene, ...args) {
      const start = performance.now();
      try { return updateMatrices.apply(this, args); }
      finally { passes.matrices(performance.now() - start); }
    }));
    if (webgl && createProgram && createPipeline) {
      restorations.push(hook(backend, 'createProgram', function (this: typeof backend, ...args) {
        return timePipeline(() => createProgram.apply(this, args));
      }));
      restorations.push(hook(backend, 'createRenderPipeline', function (this: typeof backend, ...args) {
        return timePipeline(() => createPipeline.apply(this, args));
      }));
    }
    submit();
    if (submittedMain) trace.setSubmittedMain(submittedMain);
  } finally {
    for (const restore of restorations.reverse()) restore();
    renderer.inspector = previous;
  }
}
