import { Matrix4, NearestFilter, RenderPipeline, UnsignedByteType } from 'three/webgpu';
import type { Camera, Material, Node, Scene, WebGPURenderer } from 'three/webgpu';
import { Fn, float, getViewPosition, mrt, normalView, output, packNormalToRGB, pass, sample, screenUV, smoothstep, uniform, unpackRGBToNormal, vec4 } from 'three/tsl';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import type { RainSky } from './rain-sky.ts';

export const FAST_RAIN_SSR = {
  resolutionScale: .5, quality: .125, maxDistance: 8, thickness: .19, intensity: .58,
} as const;

/** Pack scene normals and the rain mask in a single byte attachment.
 * No velocity attachment, temporal history or recurrent denoiser. */
export function createRainReflections(renderer: WebGPURenderer, world: Scene, camera: Camera, sky: RainSky,
  terrainMaterial: Material, terrainMask: Node<'float'>) {
  const beauty = pass(world, camera, { samples: 0 });
  // Only the beauty pass owns the auxiliary attachment. A material MRT
  // would replace the color output on Three's ordinary framebuffer target.
  // Non-terrain objects still write normals and occlude the wet mask.
  const wet = Fn(builder => builder.material === terrainMaterial ? terrainMask : float(0))();
  beauty.setMRT(mrt({ output, rainMask: vec4(packNormalToRGB(normalView), wet) }));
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
  // A perspective ray direction is independent of its reconstruction depth.
  // Use the same world-up elevation and wet coverage as the terrain shade.
  // The composition quad has its own camera. Use the actual scene matrices.
  const sceneView = uniform(new Matrix4());
  const sceneInverseProjection = uniform(new Matrix4());
  const up = sceneView.mul(vec4(0, 1, 0, 0)).xyz;
  const ray = getViewPosition(screenUV, float(.5), sceneInverseProjection).normalize();
  const skyLight = sky.reflection(mask.a, ray.negate().dot(up));
  // r187 stores positive hit distance in alpha (zero on a miss). Fade the
  // handoff near screen borders rather than replacing sky with black.
  const border = screenUV.min(screenUV.oneMinus());
  const edge = smoothstep(0, .12, border.x.min(border.y));
  const hit = smoothstep(.015, .30, reflected.a).mul(edge).mul(gate);
  const combined = color.rgb.add(reflected.rgb.sub(skyLight).mul(hit));
  const pipeline = new RenderPipeline(renderer, vec4(combined.max(0), color.a));
  return {
    render() {
      sceneView.value.copy(camera.matrixWorldInverse);
      sceneInverseProjection.value.copy(camera.projectionMatrixInverse);
      const autoReset = renderer.info.autoReset;
      renderer.info.reset();
      renderer.info.autoReset = false;
      try { pipeline.render(); } finally { renderer.info.autoReset = autoReset; }
    },
    dispose() { pipeline.dispose(); reflected.dispose(); beauty.dispose(); },
  };
}

export type RainReflections = ReturnType<typeof createRainReflections>;
