import { NearestFilter, RenderPipeline, UnsignedByteType } from 'three/webgpu';
import type { Camera, Scene, WebGPURenderer } from 'three/webgpu';
import { float, mrt, normalView, output, packNormalToRGB, pass, sample, unpackRGBToNormal, vec4 } from 'three/tsl';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';

export const FAST_RAIN_SSR = {
  resolutionScale: .5, quality: .125, maxDistance: 8, thickness: .19, intensity: .58,
} as const;

/** Pack scene normals and the rain mask in a single byte attachment.
 * No velocity attachment, temporal history or recurrent denoiser. */
export function createRainReflections(renderer: WebGPURenderer, world: Scene, camera: Camera) {
  const beauty = pass(world, camera, { samples: 0 });
  beauty.setMRT(mrt({ output, rainMask: vec4(packNormalToRGB(normalView), 0) }));
  const mask = beauty.getTextureNode('rainMask');
  const texture = beauty.getTexture('rainMask');
  texture.type = UnsignedByteType;
  texture.minFilter = texture.magFilter = NearestFilter;
  const color = beauty.getTextureNode();
  const depth = beauty.getTextureNode('depth');
  const normal = sample(uv => unpackRGBToNormal(mask.sample(uv).rgb));
  const reflected = ssr(color, depth, normal, {
    camera, stochastic: false, reflectNonMetals: false, binaryRefine: false, metalnessNode: mask.a, roughnessNode: float(.08),
  });
  reflected.resolutionScale = FAST_RAIN_SSR.resolutionScale;
  reflected.blurQuality = 1;
  reflected.quality.value = FAST_RAIN_SSR.quality;
  reflected.maxDistance.value = FAST_RAIN_SSR.maxDistance;
  reflected.thickness.value = FAST_RAIN_SSR.thickness;
  reflected.intensity.value = FAST_RAIN_SSR.intensity;
  reflected.screenEdgeFadeBlack = true;

  // Low-resolution rays must not brighten adjacent dry pixels at their edges.
  const gate = mask.a.greaterThan(0).select(1, 0);
  const pipeline = new RenderPipeline(renderer, vec4(color.rgb.add(reflected.rgb.mul(gate)), color.a));
  return {
    render() {
      const autoReset = renderer.info.autoReset;
      renderer.info.reset();
      renderer.info.autoReset = false;
      try { pipeline.render(); } finally { renderer.info.autoReset = autoReset; }
    },
    dispose() { pipeline.dispose(); reflected.dispose(); beauty.dispose(); },
  };
}

export type RainReflections = ReturnType<typeof createRainReflections>;
