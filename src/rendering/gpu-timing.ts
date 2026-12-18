import { InspectorBase } from 'three/webgpu';
import type { Camera, RenderTarget, Scene, WebGPURenderer } from 'three/webgpu';
import type { GpuTimingDiagnostics } from '../profiling/trace.ts';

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
type GpuSink = (sample: { mainMs: number | null; shadowPassMs: number | null; queueDoneMs: number | null }) => void;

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
  let main = '', shadows: string[] = [];
  let parent: InspectorBase | undefined;
  class PassInspector extends InspectorBase {
    override beginRender(uid: string, scene: Scene, _camera: Camera, target: RenderTarget | null) {
      parent?.beginRender(uid, scene, _camera, target!); // Three passes null for the canvas.
      if (target?.texture.name === 'ShadowMap' && scene.name.startsWith('Shadow Map [ ')) shadows.push(uid);
      else if (!main) main = uid; // The outer scene render begins before nested passes.
    }
    override finishRender(uid: string) { parent?.finishRender(uid); }
  }
  let inspector: InspectorBase | undefined;
  return {
    available,
    diagnostics,
    render(scene: Scene, camera: Camera, readSink: () => GpuSink | undefined) {
      const sink = available && !pending && frame++ % 8 === 0 ? readSink() : undefined;
      if (!sink || disposed) { renderer.render(scene, camera); return; }
      const previous = renderer.inspector;
      parent = previous;
      main = ''; shadows = [];
      renderer.inspector = inspector ??= new PassInspector();
      backend.trackTimestamp = true;
      try {
        renderer.render(scene, camera);
        const mainId = main, shadowIds = shadows;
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
          const mainMs = timestamp(mainId), times = shadowIds.map(timestamp);
          const shadowPassMs = times.length && times.every(time => time !== null) ? times.reduce((a, b) => a + b, 0) : null;
          return { mainMs, shadowPassMs };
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
      }
    },
    dispose() { disposed = true; },
  };
}
