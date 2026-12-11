import { InspectorBase } from 'three/webgpu';
import type { Camera, RenderTarget, Scene, WebGPURenderer } from 'three/webgpu';

// Three r187 publishes pass UIDs through InspectorBase, but its adapter's timestamp
// accessors are not included in the companion TypeScript declarations.
type AdapterInfo = { isFallbackAdapter?: boolean; vendor?: string; architecture?: string; description?: string };
type TimedBackend = {
  device?: { adapterInfo?: AdapterInfo };
  trackTimestamp: boolean;
  hasTimestampQuery(uid: string): boolean;
  getTimestamp(uid: string): number | null;
};
type GpuSink = (sample: { mainMs: number | null; shadowPassMs: number | null }) => void;

export function canTimeHardwareAdapter(info: AdapterInfo | undefined): boolean {
  // SwiftShader can advertise timestamp-query but lose its device on readback.
  // Never run diagnostic queries on fallback adapters or masked/unknown hardware.
  return info?.isFallbackAdapter === false
    && /^(intel|amd|nvidia|apple|qualcomm|arm|imagination|broadcom)$/i.test(info.vendor ?? '')
    && !/software|swiftshader|llvmpipe|lavapipe|warp/i.test(`${info.vendor} ${info.architecture ?? ''} ${info.description ?? ''}`);
}

export function createGpuTiming(renderer: WebGPURenderer, webgpu: boolean) {
  const backend = renderer.backend as unknown as Partial<TimedBackend>;
  const available = webgpu && canTimeHardwareAdapter(backend.device?.adapterInfo) && renderer.hasFeature('timestamp-query')
    && typeof backend.hasTimestampQuery === 'function' && typeof backend.getTimestamp === 'function';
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
        void renderer.resolveTimestampsAsync().then(duration => {
          if (disposed || duration === undefined) return;
          const timestamp = (id: string) => {
            if (!id || !backend.hasTimestampQuery?.(id)) return null;
            const value = backend.getTimestamp?.(id);
            return value !== undefined && value !== null && Number.isFinite(value) && value >= 0 ? value : null;
          };
          const mainMs = timestamp(mainId), times = shadowIds.map(timestamp);
          const shadowPassMs = times.length && times.every(time => time !== null) ? times.reduce((a, b) => a + b, 0) : null;
          if (mainMs !== null || shadowPassMs !== null) sink({ mainMs, shadowPassMs });
        }).catch(() => { /* An unsupported/lost query leaves the sample unknown. */ })
          .finally(() => { pending = false; });
      } finally {
        backend.trackTimestamp = false;
        renderer.inspector = previous;
        parent = undefined;
      }
    },
    dispose() { disposed = true; },
  };
}
