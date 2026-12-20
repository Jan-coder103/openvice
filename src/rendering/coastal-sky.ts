import { ClampToEdgeWrapping, SRGBColorSpace, TextureLoader } from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { equirectUV, float, mix, positionWorldDirection, renderGroup, texture, uniform, vec3 } from 'three/tsl';
import type { DayNightSample } from './day-night.ts';

export const DEEP_SEA = [.018, .043, .070] as const;
export const SEA_REFLECTION_FLOOR = .040;
export const SEA_REFLECTION_ROUGH_LOD = 4;
export const seaSkyTint = (sky: Node<'vec3'>) => mix(sky, vec3(sky.dot(vec3(.213, .715, .072))), .52);

const skyUrl = new URL('./assets/coastal-sky.jpg', import.meta.url).href;

/** Shared directional sky, not a mirrored plane or a recurring environment render. */
export async function loadCoastalSky() {
  const panorama = await new TextureLoader().loadAsync(skyUrl);
  panorama.colorSpace = SRGBColorSpace;
  panorama.wrapT = ClampToEdgeWrapping;
  const daylight = uniform(1).setGroup(renderGroup);
  const haze = uniform(0).setGroup(renderGroup);
  const warmth = uniform(0).setGroup(renderGroup);
  const seaLight = uniform(1).setGroup(renderGroup);
  const shade = (rgb: Node<'vec3'>) => mix(rgb.mul(vec3(1, .77, .60)), rgb, warmth.oneMinus())
    .mul(daylight).mul(haze.mul(-.53).add(1));
  const sampleSky = (direction: Node<'vec3'>, lod: number | Node<'float'>) =>
    shade(texture(panorama, equirectUV(direction)).level(typeof lod === 'number' ? float(lod) : lod).rgb);
  const openWater = (view: Node<'vec3'>) => {
    const sky = seaSkyTint(sampleSky(vec3(view.x.negate(), view.y.abs(), view.z.negate()), SEA_REFLECTION_ROUGH_LOD));
    const fresnel = view.y.clamp(0, 1).oneMinus().pow(5).mul(.89).add(SEA_REFLECTION_FLOOR + .0196);
    return mix(vec3(...DEEP_SEA).mul(seaLight), sky, fresnel.mul(haze.mul(-.35).add(1)));
  };
  return {
    panorama,
    // Use explicit LOD for samples inside water/puddle branches; the wrapped
    // longitude cannot create a derivative seam or a per-frame sky pass.
    reflection(direction: Node<'vec3'>, lod: number | Node<'float'>) {
      return sampleSky(direction, lod);
    },
    // Preserve a sea-colored backdrop below the horizon beyond streamed
    // tiles; never show the blue underside of the panorama as a flat edge.
    background: positionWorldDirection.y.greaterThanEqual(0)
      .select(shade(texture(panorama, equirectUV()).rgb), openWater(positionWorldDirection.negate())),
    update(sample: DayNightSample, precipitation: number) {
      daylight.value = 1 - sample.nightFactor * .92;
      seaLight.value = (1 - sample.nightFactor) * .85 + .15;
      warmth.value = (1 - sample.nightFactor) * (1 - Math.max(0, sample.direction.y)) ** 3;
      haze.value = precipitation;
    },
  };
}

export type CoastalSky = Awaited<ReturnType<typeof loadCoastalSky>>;
