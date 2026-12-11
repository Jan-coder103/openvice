import { InspectorBase } from 'three/webgpu';
import type { Camera, RenderTarget, Scene, WebGPURenderer } from 'three/webgpu';
import type { CpuKind, PerformanceTrace } from '../profiling/trace.ts';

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

// The pinned Three inspector identifies the outer scene and nested shadow
// renders. Output/auxiliary passes and the renderer's outer setup stay in the
// total, not in main-pass submission. Nothing is patched outside this call.
export function measureRender(renderer: WebGPURenderer, world: Scene, trace: PerformanceTrace,
  webgl: boolean, submit: () => void) {
  const previous = renderer.inspector;
  // Three's backend exposes these methods at runtime, but omits them from its types.
  type PipelineBackend = { createProgram(...args: unknown[]): unknown; createRenderPipeline(...args: unknown[]): unknown };
  const backend = renderer.backend as unknown as Partial<PipelineBackend>;
  const restorations: (() => void)[] = [];
  const passes = createPassAccounting(trace.cpuElapsed);
  let depth = 0;
  let pipelineDepth = 0;
  class TimingInspector extends InspectorBase {
    override beginRender(_uid: string, scene: Scene, _camera: Camera, target: RenderTarget | null) {
      const kind = depth++ === 0 && scene === world ? 'main-pass-submission'
        : target?.texture.name === 'ShadowMap' && scene.name.startsWith('Shadow Map [ ') ? 'shadow-pass-submission' : null;
      passes.begin(kind);
    }
    override finishRender() { passes.end(); depth--; }
  }
  const updateMatrices = world.updateMatrixWorld;
  const createProgram = backend.createProgram;
  const createPipeline = backend.createRenderPipeline;
  const timePipeline = <T>(run: () => T): T => {
    if (pipelineDepth++ > 0) {
      try { return run(); } finally { pipelineDepth--; }
    }
    const start = performance.now();
    try { return run(); } finally { pipelineDepth--; trace.cpu('shader-pipeline-submit', start); }
  };
  try {
    renderer.inspector = new TimingInspector();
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
  } finally {
    for (const restore of restorations.reverse()) restore();
    renderer.inspector = previous;
  }
}
