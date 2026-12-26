import { InspectorBase } from 'three/webgpu';
import type { Camera, RenderTarget, Scene, WebGPURenderer } from 'three/webgpu';
import type { GpuTimingDiagnostics } from '../profiling/trace.ts';
import { isShadowRender } from './render-timing.ts';

// Three r187 publishes pass UIDs through InspectorBase, but its adapter's timestamp
// accessors are not included in the companion TypeScript declarations.
type AdapterInfo = { isFallbackAdapter?: boolean; vendor?: string; architecture?: string; device?: string; description?: string };
type TimedBackend = {
  device?: {
    adapterInfo?: AdapterInfo;
    features?: Iterable<string>;
    queue?: { onSubmittedWorkDone?: () => Promise<void> };
  };
  trackTimestamp: boolean;
  hasTimestampQuery(uid: string): boolean;
  getTimestamp(uid: string): number | null;
};
type GpuSink = (sample: { mainMs: number | null; mainPasses?: number; shadowPassMs: number | null; queueDoneMs: number | null; postProcessMs?: number | null; postPasses?: number }) => void;

const softwareAdapter = (info: AdapterInfo) =>
  /software|swiftshader|llvmpipe|lavapipe|warp/i.test(
    `${info.vendor ?? ''} ${info.architecture ?? ''} ${info.device ?? ''} ${info.description ?? ''}`);

export function canTimeHardwareAdapter(info: AdapterInfo | undefined): boolean {
  // SwiftShader can advertise timestamp-query but lose its device on readback.
  // A masked vendor is not evidence of software rendering: Firefox hides it
  // for privacy on real hardware. The fallback flag plus the software-name
  // check are the guard; the timestamp-query feature is checked separately.
  return info?.isFallbackAdapter === false && !softwareAdapter(info);
}

export function gpuTimingDiagnostics(
  info: AdapterInfo | undefined,
  timestampQuery: boolean,
  timestampApi: boolean,
  features: Iterable<string> = [],
  webgpu = true,
): GpuTimingDiagnostics {
  const reason = !webgpu ? 'not-webgpu'
    : !info ? 'adapter-info-missing'
    : info.isFallbackAdapter !== false ? 'fallback-adapter'
    : softwareAdapter(info) ? 'software-adapter'
    : !timestampQuery ? 'timestamp-query-missing'
    : !timestampApi ? 'timestamp-api-missing'
    : 'available';
  const text = (value: string | undefined) => value?.trim() ? value : null;
  return {
    available: reason === 'available',
    reason,
    adapter: info ? {
      vendor: text(info.vendor), architecture: text(info.architecture),
      device: text(info.device), description: text(info.description),
      isFallbackAdapter: info.isFallbackAdapter ?? null,
    } : null,
    features: [...features].sort(),
    timestampQuery,
  };
}

export function createGpuTiming(renderer: WebGPURenderer, webgpu: boolean) {
  const backend = renderer.backend as unknown as Partial<TimedBackend>;
  const diagnostics = gpuTimingDiagnostics(
    backend.device?.adapterInfo,
    webgpu && renderer.hasFeature('timestamp-query'),
    typeof backend.hasTimestampQuery === 'function' && typeof backend.getTimestamp === 'function',
    backend.device?.features ?? [],
    webgpu,
  );
  const available = diagnostics.available;
  let pending = false, disposed = false, frame = 0;
  let mains: string[] = [], shadows: string[] = [], post: string[] = [];
  let world: Scene | undefined;
  let includePost = false;
  let parent: InspectorBase | undefined;
  class PassInspector extends InspectorBase {
    override beginRender(uid: string, scene: Scene, _camera: Camera, target: RenderTarget | null) {
      parent?.beginRender(uid, scene, _camera, target!); // Three passes null for the canvas.
      if (isShadowRender(scene, target)) shadows.push(uid);
      // Wireframe draws the world twice (grey faces, then lines); sum both.
      else if (scene === world) mains.push(uid);
      else if (includePost) post.push(uid);
    }
    override finishRender(uid: string) { parent?.finishRender(uid); }
  }
  let inspector: InspectorBase | undefined;
  return {
    available,
    diagnostics,
    render(scene: Scene, draw: () => void, readSink: () => GpuSink | undefined, trackPost = false) {
      const sink = available && !pending && frame++ % 8 === 0 ? readSink() : undefined;
      if (!sink || disposed) { draw(); return; }
      const previous = renderer.inspector;
      parent = previous;
      world = scene; includePost = trackPost;
      mains = []; shadows = []; post = [];
      renderer.inspector = inspector ??= new PassInspector();
      backend.trackTimestamp = true;
      try {
        draw();
        const mainIds = mains, shadowIds = shadows, postIds = post;
        pending = true;
        // Queue completion separates GPU execution plus queue backlog from
        // the vsync/compositor remainder of the frame interval. It is a
        // wall-clock wait from submit end, not a pass duration.
        const submittedAt = performance.now();
        const queueDone = backend.device?.queue?.onSubmittedWorkDone?.()
          .then(() => Math.max(0, performance.now() - submittedAt))
          .catch(() => null) ?? Promise.resolve(null);
        const timestamps = renderer.resolveTimestampsAsync().then(duration => {
          if (duration === undefined) return { mainMs: null, shadowPassMs: null };
          const timestamp = (id: string) => {
            if (!id || !backend.hasTimestampQuery?.(id)) return null;
            const value = backend.getTimestamp?.(id);
            return value !== undefined && value !== null && Number.isFinite(value) && value >= 0 ? value : null;
          };
          const mainTimes = mainIds.map(timestamp);
          const mainMs = mainTimes.length && mainTimes.every(time => time !== null)
            ? mainTimes.reduce((a, b) => a + b, 0) : null;
          const times = shadowIds.map(timestamp);
          const shadowPassMs = times.length && times.every(time => time !== null) ? times.reduce((a, b) => a + b, 0) : null;
          const postTimes = postIds.map(timestamp);
          const postProcessMs = postTimes.every(time => time !== null)
            ? postTimes.reduce((a, b) => a + b, 0) : null;
          return { mainMs, mainPasses: mainIds.length, shadowPassMs, ...(trackPost ? { postProcessMs, postPasses: postIds.length } : {}) };
        }).catch(() => ({ mainMs: null, shadowPassMs: null }));
        void Promise.all([timestamps, queueDone]).then(([passes, queueDoneMs]) => {
          if (disposed) return;
          if (passes.mainMs !== null || passes.shadowPassMs !== null || queueDoneMs !== null) {
            sink({ ...passes, queueDoneMs });
          }
        }).finally(() => { pending = false; });
      } finally {
        backend.trackTimestamp = false;
        renderer.inspector = previous;
        parent = undefined;
        world = undefined;
      }
    },
    dispose() { disposed = true; },
  };
}
