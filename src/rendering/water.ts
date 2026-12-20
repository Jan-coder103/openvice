import { Color, Vector3 } from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { Fn, If, attribute, cameraPosition, float, mix, positionWorld, renderGroup, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import type { QualityTier } from '../quality/index.ts';
import type { DayNightSample } from './day-night.ts';
import { WATER_ATTRIBUTE } from './terrain-light.ts';
import type { CoastalSky } from './coastal-sky.ts';
import { createOceanDetail } from './ocean-detail.ts';
import { islandCoastNodes } from './island-coasts.ts';

/**
 * F091: visual waves, reflection and surf in the existing terrain pass.
 * The A/B reference retains the previous procedural finish, and gameplay
 * always uses the same flat water level. The terrain attribute encodes depth:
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

export function createWaterLayer(authoredIslands = false, sky?: CoastalSky) {
  // All tiles see the same waves and coast color in a given render.
  const time = uniform(0).setGroup(renderGroup);
  const detail = uniform(WATER_DETAIL.high).setGroup(renderGroup);
  const glitter = uniform(.2).setGroup(renderGroup);
  const glitterTint = uniform(new Color(1, .9, .7)).setGroup(renderGroup);
  const rain = uniform(0).setGroup(renderGroup);
  const motion = uniform(1).setGroup(renderGroup);
  const coastSea = uniform(new Color()).setGroup(renderGroup);
  const coastLight = uniform(1).setGroup(renderGroup);
  const revised = uniform(1).setGroup(renderGroup);
  const lightDirection = uniform(new Vector3(0, 1, 0)).setGroup(renderGroup);
  const foamMap = sky ? createOceanDetail() : undefined;

  // The actual water mesh stays at the gameplay water level. Its apparent
  // surface slopes are the analytic derivatives of three traveling swells.
  // Wavelengths (metres) and directions differ to avoid a repeating grid.
  const ocean = (distance: Node<'float'>, sheltered: Node<'float'>, shelfEnd: Node<'float'>) => {
    const landward = smoothstep(0, 10, distance).oneMinus().toVar();
    const far = smoothstep(shelfEnd.sub(8), shelfEnd.sub(.9), distance).toVar();
    const wind = sheltered.mul(-.70).add(1).mul(far.oneMinus());
    const x = positionWorld.x, z = positionWorld.z;
    const a = x.mul(.43).add(z.mul(.75)).sub(t.mul(1.74)).toVar();
    const b = x.mul(-.88).add(z.mul(.56)).sub(t.mul(1.93)).toVar();
    const c = x.mul(2.18).sub(z.mul(2.86)).sub(t.mul(3.30)).toVar();
    const grain = texture(foamMap!, vec2(x.mul(.085).add(t.mul(.012)), z.mul(.115).add(t.mul(.037))))
      .level(float(.75)).rgb.toVar();
    const swash = distance.mul(1.33).add(a.sin().mul(.93)).add(b.sin().mul(.44))
      .add(grain.r.sub(.5).mul(1.27)).add(t.mul(1.46)).toVar();
    const qa = a.cos().mul(.14), qb = b.cos().mul(.09);
    const qc = c.cos().mul(.016).mul(detail);
    const slopeX = qa.mul(.43).sub(qb.mul(.88)).add(qc.mul(2.18));
    const slopeZ = qa.mul(.75).add(qb.mul(.56)).sub(qc.mul(2.86));
    const normal = vec3(slopeX.negate().mul(wind), 1, slopeZ.negate().mul(wind)).normalize().toVar();
    const view = cameraPosition.sub(positionWorld).normalize().toVar();
    const ray = view.negate().reflect(normal).toVar();
    const cosine = mix(view.dot(normal), view.y, far).clamp(0, 1);
    const grazing = cosine.oneMinus();
    const fresnel = grazing.pow(5).mul(.98).add(.02);
    // Warm bottom color fades through pale turquoise to deeper blue-green.
    // Cloud reflection has a small artistic floor for the overhead camera.
    const bottom = mix(vec3(.012, .114, .148), vec3(.083, .32, .254), landward);
    const translucence = a.sin().mul(.18).add(b.sin().mul(.11)).add(grain.b.sub(.5).mul(.17)).mul(wind).add(1);
    const broadNormal = mix(vec3(0, 1, 0), normal, .38).normalize();
    const blurredRay = view.negate().reflect(broadNormal).toVar();
    const skyLight = sky!.reflection(vec3(blurredRay.x, blurredRay.y.abs(), blurredRay.z), far.mul(.4).add(2.4));
    const reflected = mix(bottom.mul(translucence).mul(coastLight),
      skyLight, fresnel.mul(.84).add(.105).mul(rain.mul(-.35).add(1)));
    const sunlight = ray.dot(lightDirection).max(0);
    const glint = sunlight.pow(36).mul(glitter).mul(.80).mul(far.oneMinus());
    // Break the shoreward crest into irregular patches. The broader veil
    // behind it leaves froth for a moment instead of painting a fixed line.
    const noise = b.sin().mul(.33).add(c.sin().mul(.12)).add(a.sin().mul(.27)).add(grain.r.sub(.5).mul(1.2));
    const crest = swash.cos();
    const breakLine = smoothstep(.66, .99, crest)
      .mul(smoothstep(-.45, .55, noise.add(landward.mul(.18))))
      .mul(grain.b.mul(.50).add(.42));
    const veil = smoothstep(-.18, .92, swash.sub(.55).cos())
      .mul(smoothstep(-.27, .73, noise)).mul(grain.g).mul(.54);
    const surf = breakLine.add(veil).mul(smoothstep(.04, .44, distance))
      .mul(smoothstep(1.7, 9.5, distance).oneMinus()).mul(wind.pow(3));
    const offshore = smoothstep(.84, .99, a.sin().mul(.66).add(b.sin().mul(.34)))
      .mul(smoothstep(.16, .91, c.sin())).mul(landward.oneMinus()).mul(wind).mul(.23);
    const wash = smoothstep(.01, .62, distance)
      .mul(smoothstep(.22, 1.50, distance).oneMinus())
      .mul(smoothstep(.11, .83, grain.r.add(crest.mul(.24)))).mul(wind.pow(3)).mul(.45);
    return mix(reflected.add(glitterTint.mul(glint)), vec3(.72, .84, .80).mul(coastLight),
      surf.add(offshore).add(wash).mul(detail.mul(.62).add(.38)).clamp(0, .86));
  };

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
          const legacy = () => {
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
          };
          if (sky) {
            If(revised.greaterThan(.5).and(detail.greaterThan(.01)), () => {
              // Submerged harbor cuts can be landward of the natural coast.
              const cut = shore.waterward.lessThan(0);
              result.assign(ocean(cut.select(float(12), shore.waterward.max(0)), shore.harbor.max(cut.select(.85, 0)), shore.shelfEnd));
            }).Else(legacy);
          } else legacy();
        });
        return result;
      })();
    },
    update(sample: DayNightSample, seconds: number, tier: QualityTier,
      precipitation: number, reducedMotion: boolean) {
      time.value = seconds;
      coastSea.value.setRGB(...sample.background);
      lightDirection.value.set(sample.direction.x, sample.direction.y, sample.direction.z).normalize();
      coastLight.value = (1 - sample.nightFactor) * .85 + .15;
      detail.value = WATER_DETAIL[tier];
      glitter.value = waterGlitterStrength(sample) * (1 - .7 * precipitation);
      glitterTint.value.setRGB(...sample.beam);
      rain.value = Math.min(1, Math.max(0, precipitation));
      motion.value = reducedMotion ? 0 : 1;
    },
    dispose: () => foamMap?.dispose(),
    setRevised: (enabled: boolean) => { revised.value = enabled ? 1 : 0; },
    snapshot: () => ({ detail: detail.value, glitter: glitter.value, rain: rain.value, revised: !!sky && !!revised.value && detail.value > 0 }),
  };
}

export type WaterLayer = ReturnType<typeof createWaterLayer>;
