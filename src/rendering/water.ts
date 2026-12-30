import { Color, Vector3 } from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { Fn, If, attribute, cameraPosition, float, mix, positionLocal, positionWorld, renderGroup, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import type { QualityTier } from '../quality/index.ts';
import type { DayNightSample } from './day-night.ts';
import { WATER_ATTRIBUTE } from './terrain-light.ts';
import { DEEP_SEA, SEA_REFLECTION_FLOOR, SEA_REFLECTION_ROUGH_LOD, seaSkyTint } from './coastal-sky.ts';
import type { CoastalSky } from './coastal-sky.ts';
import { createOceanDetail } from './ocean-detail.ts';
import { COAST_ATTRIBUTE, islandCoastNodes } from './island-coasts.ts';
import type { RasterCoastNodes } from './raster-coasts.ts';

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

export function createWaterLayer(authoredIslands = false, sky?: CoastalSky, rasterCoast?:RasterCoastNodes) {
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

  // Keep the visual optics independent of collision and flotation. One
  // coast-space phase drives both the breaker and the wet run-up on the sand.
  const ocean = (distance: Node<'float'>, sheltered: Node<'float'>, shelfEnd: Node<'float'>,
    surfaceColor: Node<'vec3'>, onSand: Node<'bool'>) => {
    const d = distance.toVar();
    const x = positionWorld.x, z = positionWorld.z;
    const far = smoothstep(shelfEnd.sub(8), shelfEnd.sub(.9), d).toVar();
    const wind = sheltered.mul(-.74).add(1).mul(far.oneMinus()).toVar();
    const a = x.mul(.67).add(z.mul(.91)).sub(t.mul(1.82)).toVar();
    const b = x.mul(-1.27).add(z.mul(.60)).sub(t.mul(2.42)).toVar();
    const c = x.mul(4.31).sub(z.mul(3.41)).sub(t.mul(4.86)).toVar();
    const drift = x.mul(.26).add(z.mul(.12)).sin()
      .add(x.mul(.115).sub(z.mul(.081)).sin().mul(1.24)).toVar();
    // Two scales from one tiny repeatable texture. The stretched broad
    // sample breaks up wave groups; the finer sample makes foam bubbles.
    const broad = texture(foamMap!, vec2(x.mul(.067).add(t.mul(.010)), z.mul(.10).add(t.mul(.032))))
      .level(float(1)).rgb.toVar();
    const fine = texture(foamMap!, vec2(x.mul(.18).add(z.mul(.048)), z.mul(.28).sub(t.mul(.034))))
      .level(float(.46)).rgb.toVar();
    const swell = d.mul(.88).add(t.mul(1.82)).add(drift.mul(.78)).add(broad.r.sub(.5).mul(1.1)).toVar();
    const breaker = swell.sin().toVar();
    const runup = d.add(1.35).add(swell.cos().mul(.95))
      .add(drift.mul(.19)).add(broad.r.sub(.5).mul(.52)).toVar();
    const film = smoothstep(0, .35, runup).mul(smoothstep(-3.1, -1.6, d)).mul(wind).toVar();
    const wetTrail = smoothstep(-3.2, -.06, d).mul(wind).toVar();

    // Offshore chop is sharper than the main swell, but reflections sample
    // the broader slope and use a rough mip to avoid recognizable repeats.
    const qa = a.cos().mul(.074), qb = b.cos().mul(.058), qc = c.cos().mul(.018).mul(detail);
    const normal = vec3(qa.mul(-.67).add(qb.mul(1.27)).sub(qc.mul(4.31)).mul(wind),
      1, qa.mul(-.91).sub(qb.mul(.60)).add(qc.mul(3.41)).mul(wind)).normalize().toVar();
    const view = cameraPosition.sub(positionWorld).normalize().toVar();
    const ray = view.negate().reflect(normal).toVar();
    const wetGloss = onSand.select(film.mul(.37).add(.06), float(.42));
    const broadNormal = mix(vec3(0, 1, 0), normal, wetGloss).normalize();
    const blurredRay = view.negate().reflect(broadNormal).toVar();
    const skyLight = seaSkyTint(sky!.reflection(vec3(blurredRay.x, blurredRay.y.abs(), blurredRay.z),
      onSand.select(2.75, far.mul(1.0).add(SEA_REFLECTION_ROUGH_LOD - 1))));
    const fresnel = view.dot(normal).clamp(0, 1).oneMinus().pow(5).mul(.89)
      .add(SEA_REFLECTION_FLOOR + .0196).mul(rain.mul(-.35).add(1));
    // Fake depth transmission. Sand is visible through the shore water,
    // with grain warped by the surface slope, and disappears rapidly offshore.
    const transmission = smoothstep(.02, 8.5, d).oneMinus().toVar();
    const sandBed = vec3(.32, .276, .197).mul(fine.r.sub(.5).mul(.14).add(.92))
      .mul(a.sin().mul(.064).add(1));
    const midWater = mix(vec3(...DEEP_SEA), vec3(.057, .121, .132), smoothstep(5, 10.5, d).oneMinus());
    const waveShade = a.sin().mul(.14).add(b.sin().mul(.12)).add(fine.r.sub(.5).mul(.18))
      .mul(wind).add(1);
    const waterColor = mix(midWater.mul(waveShade), sandBed, transmission.pow(1.55)).mul(coastLight);
    const reflected = mix(waterColor, skyLight, fresnel.add(transmission.mul(.095)));
    const sunlight = ray.dot(lightDirection).max(0);
    const glint = sunlight.pow(74).mul(glitter).mul(wind).mul(fine.b.mul(.6).add(.32));
    const moistSand = surfaceColor.mul(vec3(.60, .64, .70));
    const damp = mix(surfaceColor, moistSand, wetTrail.mul(.88));
    const glaze = mix(damp.mul(.87), skyLight, fresnel.mul(1.7).add(.19));
    const base = onSand.select(mix(damp, glaze, film), reflected.add(glitterTint.mul(glint)));

    // The breaker is a short-lived area, not a fully white line. Broken
    // cellular foam drifts behind it and reaches the thin run-up on the sand.
    const outer = smoothstep(3.3, 10.0, d).oneMinus();
    const crest = smoothstep(.38, .98, breaker.add(broad.r.sub(.5).mul(.72)));
    const after = smoothstep(-.40, .78, swell.sub(.74).sin())
      .mul(smoothstep(.15, .81, broad.b)).mul(.70);
    const patches = smoothstep(.30, .71, broad.r.mul(.46).add(fine.b.mul(.86)));
    const lacing = smoothstep(.10, .63, fine.g.mul(.58).add(patches.mul(.56)))
      .mul(smoothstep(.22, .72, broad.r.mul(.68).add(broad.b.mul(.49))));
    const waterFoam = crest.mul(.78).add(after).mul(outer).mul(lacing).mul(wind);
    const swashFoam = film.mul(smoothstep(.25, .79, fine.b.add(broad.g.mul(.23))))
      .mul(smoothstep(.10, .72, runup).oneMinus().mul(.70).add(.27));
    const foam = onSand.select(swashFoam, waterFoam).mul(.84)
      .mul(detail.mul(.46).add(.54)).clamp(0, .90);
    return mix(base, vec3(.65, .71, .72).mul(coastLight), foam);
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
    /** Close the visible ~13 cm step between the water shelf and beach.
     * Only the shoreline vertices are raised; gameplay uses original data
     * and deeper water retains the ordinary flat surface. */
    surfacePosition() {
      if (!sky || !authoredIslands || rasterCoast) return undefined;
      const coast = attribute(COAST_ATTRIBUTE, 'vec4');
      const north = coast.x.greaterThan(coast.y);
      const distance = coast.x.max(coast.y);
      const canLip = depth.greaterThan(.01).and(north.select(coast.z, coast.w).greaterThan(1))
        .and(revised.greaterThan(.5)).and(detail.greaterThan(.01));
      const lip = smoothstep(.04, 1, distance.abs()).oneMinus().mul(canLip.select(.141, 0));
      return positionLocal.add(vec3(0, lip, 0));
    },
    /** Apply after the day/night grade, before atmosphere fog. */
    shade(color: Node<'vec3'>, sand?: Node<'bool'>) {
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
          const shore = rasterCoast ? rasterCoast() : islandCoastNodes();
          const legacy = () => {
            If(rasterCoast?float(1).greaterThan(0):shore.waterward.greaterThanEqual(-.001), () => {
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
          if (sky) If(revised.lessThan(.5).or(detail.lessThanEqual(.01)), legacy);
          else legacy();
        });
        if (sky) {
          If(revised.greaterThan(.5).and(detail.greaterThan(.01)), () => {
            const shore = rasterCoast ? rasterCoast() : islandCoastNodes();
            const waveWater = depth.greaterThan(.01);
            // Restrict wash to genuine beach sand near the mapped shore;
            // it cannot cross a path, quay deck, wall or inland sand prop.
            const waveSand = sand?.and(shore.beachWidth.greaterThan(1))
              .and(shore.waterward.greaterThan(-3.25)).and(shore.waterward.lessThanEqual(rasterCoast?2.2:0));
            If(waveSand ? waveWater.or(waveSand) : waveWater, () => {
              // The authored north/south profiles use a negative water
              // fragment for cut harbours. A custom raster has explicit
              // water geometry; interpolation at a diagonal corner can
              // cross zero, but must never trigger that authored cut.
              const cut = waveWater.and(shore.waterward.lessThan(0));
              const distance = rasterCoast?waveWater.select(shore.waterward.max(0),shore.waterward.min(0)):cut.select(float(12), shore.waterward);
              result.assign(ocean(distance, rasterCoast?shore.harbor:shore.harbor.max(cut.select(.85, 0)),
                shore.shelfEnd, color, waveWater.not()));
            });
          });
        }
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
