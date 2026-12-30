import { FloatType, Matrix4, NearestFilter, RenderPipeline, UnsignedByteType } from 'three/webgpu';
import type { Camera, Material, Node, Object3D, Scene, WebGPURenderer } from 'three/webgpu';
import { Fn, float, getViewPosition, mrt, normalView, output, packNormalToRGB, pass, sample, screenUV, smoothstep, uniform, unpackRGBToNormal, vec4 } from 'three/tsl';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import type { RainSky } from './rain-sky.ts';

export const FAST_RAIN_SSR = {
  resolutionScale: .5, quality: .125, maxDistance: 8, thickness: .19, intensity: .92,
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

  // A perspective ray direction is independent of its reconstruction depth.
  // Use the same world-up elevation and wet coverage as the terrain shade.
  // The composition quad has its own camera. Use the actual scene matrices.
  const sceneWorld = uniform(new Matrix4());
  const sceneInverseProjection = uniform(new Matrix4());
  const ray = getViewPosition(screenUV, float(.5), sceneInverseProjection).normalize();
  const view = sceneWorld.mul(vec4(ray.negate(), 0)).xyz;
  const skyLight = sky.reflection(mask.a, view);
  // r188 returns premultiplied reflected RGB and coverage in alpha.
  // Replace only the covered portion of the sky; misses retain the sky.
  const border = screenUV.min(screenUV.oneMinus());
  const edge = smoothstep(0, .12, border.x.min(border.y));
  // The byte mask carries continuous wet coverage, not just eligibility.
  // Weight reflected RGB by it so the stronger mirror fades at pool edges
  // and during drying; skyLight already includes the same wet coverage.
  const combined = color.rgb.add(reflected.rgb.mul(mask.a).sub(skyLight.mul(reflected.a)).mul(edge));
  const pipeline = new RenderPipeline(renderer, vec4(combined.max(0), color.a));
  // Match attachment formats and the exact MRT node, without allocating the
  // full-screen beauty buffers on a dry startup. r188's build key is independent
  // of render target dimensions. This tiny target is owned by the scene.
  const preparationTarget = beauty.renderTarget.clone();
  preparationTarget.setSize(1, 1);
  return {
    /** Match the real beauty attachments when preparing the loaded scene or an owned template.
     * r188 compileAsync captures target/MRT at entry and restores its own state before yields.
     * Never leave the auxiliary render target installed across an await. */
    prepare(root: Object3D): Promise<void> {
      const target = renderer.getRenderTarget(), mrt = renderer.getMRT();
      const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
      preparationTarget.texture.type = renderer.getOutputBufferType();
      if (renderer.reversedDepthBuffer && preparationTarget.depthTexture)
        preparationTarget.depthTexture.type = FloatType;
      try {
        renderer.setRenderTarget(preparationTarget);
        renderer.setMRT(beauty.getMRT());
        return renderer.compileAsync(root, camera, world);
      } finally {
        renderer.setRenderTarget(target, face, mip);
        renderer.setMRT(mrt);
      }
    },
    render() {
      sceneWorld.value.copy(camera.matrixWorld);
      sceneInverseProjection.value.copy(camera.projectionMatrixInverse);
      const autoReset = renderer.info.autoReset;
      renderer.info.reset();
      renderer.info.autoReset = false;
      try { pipeline.render(); } finally { renderer.info.autoReset = autoReset; }
    },
    dispose() { preparationTarget.dispose(); pipeline.dispose(); reflected.dispose(); beauty.dispose(); },
  };
}

export type RainReflections = ReturnType<typeof createRainReflections>;
