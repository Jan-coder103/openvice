import { RenderPipeline } from 'three/webgpu';
import type { Camera, Scene, WebGPURenderer } from 'three/webgpu';
import { pass } from 'three/tsl';
import { fsr1 } from 'three/addons/tsl/display/FSR1Node.js';

/** The gameplay camera renders at the selected scale; the canvas and DOM HUD stay full size. */
export function createDriveUpscaling(renderer: WebGPURenderer, world: Scene, camera: Camera) {
  // Preserve the renderer's default MSAA in the low-resolution source.
  const source = pass(world, camera);
  const upscale = fsr1(source);
  const pipeline = new RenderPipeline(renderer, upscale);
  return {
    setSourceScale: (scale: number) => source.setResolutionScale(scale),
    render() {
      const autoReset = renderer.info.autoReset;
      renderer.info.reset();
      renderer.info.autoReset = false;
      try { pipeline.render(); } finally { renderer.info.autoReset = autoReset; }
    },
    sourceSize: () => ({ width: source.renderTarget.width, height: source.renderTarget.height }),
    dispose() { pipeline.dispose(); upscale.dispose(); source.dispose(); },
  };
}

export type DriveUpscaling = ReturnType<typeof createDriveUpscaling>;
