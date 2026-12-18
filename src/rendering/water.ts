import { Color } from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { Fn, If, attribute, mix, positionWorld, renderGroup, smoothstep, uniform, vec3 } from 'three/tsl';
import type { QualityTier } from '../quality/index.ts';
import type { DayNightSample } from './day-night.ts';
import { WATER_ATTRIBUTE } from './terrain-light.ts';
import { islandCoastNodes } from './island-coasts.ts';

/**
 * F091 water rework. The island water is flat vertex-colored terrain below
 * grade, so the whole effect is one fragment node in the existing terrain
 * output hook: no new mesh, render pass, texture, light or shadow. Cost is a
 * handful of sine evaluations on water pixels only, scaled by quality tier.
 *
 * The `terrainWater` attribute encodes depth instead of a plain flag:
 * 0 = dry, otherwise normalized depth (shallows ~0.87, shelf 1, harbor ~0.6).
 */
export const WATER_DETAIL = { high: 1, balanced: .55, low: 0 } as const;

/** Sun/moon glitter peaks at low sun (dawn/dusk) and stays subtle at night. */
export function waterGlitterStrength(sample: DayNightSample): number {
  const lowSun = 1 - Math.min(1, Math.max(0, sample.direction.y));
  return .10 + .55 * lowSun * lowSun + .18 * sample.nightFactor;
}

/** CPU mirror of the shader depth ramp, pinned by tests. */
export function waterDepthFactor(depth: number): number {
  const t = Math.min(1, Math.max(0, (depth - .45) / .55));
  return t * t * (3 - 2 * t);
}

export function createWaterLayer(authoredIslands = false) {
  // All tiles see the same waves and coast color in a given render.
  const time = uniform(0).setGroup(renderGroup);
  const detail = uniform(WATER_DETAIL.high).setGroup(renderGroup);
  const glitter = uniform(.2).setGroup(renderGroup);
  const glitterTint = uniform(new Color(1, .9, .7)).setGroup(renderGroup);
  const rain = uniform(0).setGroup(renderGroup);
  const motion = uniform(1).setGroup(renderGroup);
  const coastSea = uniform(new Color()).setGroup(renderGroup);
  const coastLight = uniform(1).setGroup(renderGroup);

  const depth = attribute(WATER_ATTRIBUTE, 'float');
  const isWater = depth.greaterThan(.01).select(1, 0);
  const deep = smoothstep(.45, 1, depth);
  const p = positionWorld.xz;
  const t = time.mul(motion);
  // Two crossing wave trains plus a finer chop. Balanced keeps the first
  // train at reduced amplitude; Low freezes detail to the depth ramp only.
  const waveA = p.x.mul(.55).add(p.y.mul(.38)).add(t.mul(.9)).sin()
    .add(p.x.mul(-.31).add(p.y.mul(.72)).sub(t.mul(.7)).sin()).mul(.5);
  const waveB = p.x.mul(1.7).sub(p.y.mul(1.25)).add(t.mul(1.6)).sin()
    .add(p.x.mul(2.6).add(p.y.mul(2.1)).sub(t.mul(2.2)).sin()).mul(.5);
  const chop = waveA.mul(.65).add(waveB.mul(.35).mul(detail));
  // Rain stipples the surface with a faster, finer pattern.
  const stipple = p.x.mul(6.3).add(t.mul(7)).sin().mul(p.y.mul(5.7).sub(t.mul(6.1)).sin())
    .mul(rain).mul(detail);
  // Foam gathers where the water is shallow and a crest passes.
  const foamBand = smoothstep(.62, .18, depth);
  const foam = foamBand.mul(smoothstep(.35, .95, chop.add(.5))).mul(detail.mul(.8).add(.2));
  // Specular glitter: sharp sparkle from the fine train, tinted by the sun.
  const sparkle = waveB.mul(.5).add(.5).pow(18).mul(glitter).mul(detail);

  const shallowTint = vec3(.10, .16, .13);
  const deepTint = vec3(-.05, -.02, .05);

  return {
    /** Apply after the day/night grade, before atmosphere fog. */
    shade(color: Node<'vec3'>) {
      const tinted = color.add(mix(shallowTint, deepTint, deep));
      const lit = tinted.mul(chop.mul(.10).mul(detail).add(stipple.mul(.05)).add(1))
        .add(vec3(.55, .62, .60).mul(foam).mul(.35))
        .add(glitterTint.mul(sparkle).mul(.5));
      if (!authoredIslands) return mix(color, lit, isWater);
      return Fn(() => {
        const result = color.toVar();
        // Keep water math off dry fragments. An unprofiled submerged face
        // still falls back to the original F091 shade.
        If(depth.greaterThan(.01), () => {
          const shore = islandCoastNodes();
          If(shore.waterward.greaterThanEqual(-.001), () => {
            const d = shore.waterward.max(0);
            // Blend by actual distance from the sculpted shore. Unlike vertex
            // depth this does not reveal the 7 m shelf polygon or static ripples.
            const shallows = smoothstep(0, shore.shelfEnd.sub(4), d).oneMinus();
            const shoreTint = vec3(.105, .21, .125).mul(shallows).mul(coastLight)
              .mul(shore.harbor.mul(-.52).add(1));
            const coast = vec3(coastSea.r, coastSea.g, coastSea.b).add(shoreTint);
            // A thin wave train travels landward; the old crossing trains
            // fragment the crests into short dashes rather than parallel lines.
            const moving = d.mul(2.48).add(waveA.mul(1.36)).add(waveB.mul(.42)).add(t.mul(1.31)).cos();
            const breaks = smoothstep(.0, .66, waveB.add(waveA.mul(.45)));
            const streaks = smoothstep(.80, .985, moving).mul(breaks)
              .mul(smoothstep(6, shore.shelfEnd.sub(2), d).oneMinus()).mul(detail);
            const lip = smoothstep(.06, .44, d).mul(smoothstep(.50, 1.36, d).oneMinus());
            const edgeFoam = lip.mul(smoothstep(-.35, .58, waveA.add(waveB.mul(.42))))
              .mul(detail);
            const dim = coastLight.mul(rain.mul(-.40).add(1));
            const ribbons = vec3(.34, .49, .47).mul(
              streaks.mul(shore.harbor.mul(-.18).add(.48))
                .add(edgeFoam.mul(shore.harbor.oneMinus()).mul(.58))).mul(dim);
            const swell = waveA.mul(.065).mul(detail).mul(shallows).add(1);
            result.assign(coast.mul(swell).add(ribbons)
              .add(glitterTint.mul(sparkle).mul(shallows).mul(.34)));
          }).Else(() => {
            result.assign(lit);
          });
        });
        return result;
      })();
    },
    update(sample: DayNightSample, seconds: number, tier: QualityTier,
      precipitation: number, reducedMotion: boolean) {
      time.value = seconds;
      coastSea.value.setRGB(...sample.background);
      coastLight.value = (1 - sample.nightFactor) * .85 + .15;
      detail.value = WATER_DETAIL[tier];
      glitter.value = waterGlitterStrength(sample) * (1 - .7 * precipitation);
      glitterTint.value.setRGB(...sample.beam);
      rain.value = Math.min(1, Math.max(0, precipitation));
      motion.value = reducedMotion ? 0 : 1;
    },
    snapshot: () => ({ detail: detail.value, glitter: glitter.value, rain: rain.value }),
  };
}

export type WaterLayer = ReturnType<typeof createWaterLayer>;
