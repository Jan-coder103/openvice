import { Color } from 'three/webgpu';
import type { Node } from 'three/webgpu';
import {
  Fn, If, cameraPosition, dot, floor, fract, mix, positionWorld, renderGroup, sin, smoothstep, uniform, vec2, vec3, texture,
} from 'three/tsl';
import type { QualityTier } from '../quality/index.ts';
import { FINISH } from '../world/surface-finish.ts';
import { islandCoastNodes } from './island-coasts.ts';
import type { RasterCoastNodes } from './raster-coasts.ts';
import { createGroundMap, DEFAULT_GROUND_VARIANT, GROUND_MAPS, type GroundVariant } from './ground-maps.ts';

/**
 * F094 procedural ground texture. The island ground is flat vertex-colored
 * terrain, so variation is one fragment node in the existing terrain output
 * hook, next to the F091 water layer: no image asset, mesh, render pass,
 * light or shadow. Two value-noise scales break up the flat palette —
 * large patches that read from the game camera and a fine grain that fades
 * out with camera distance so it cannot shimmer while driving.
 *
 * High uses coarse and fine detail; Balanced omits the faded grain term,
 * and Low omits detail but keeps wet darkening. The default packed maps
 * replace the five sine-hash fields with two filtered samples (issue #162).
 * Existing road/sidewalk detail, coast palette, and terrain material remain.
 */
export const GROUND_DETAIL = {
  high: { large: 1, fine: 1 },
  balanced: { large: 1, fine: 0 },
  low: { large: 0, fine: 0 },
} as const;

/** Fine grain is fully present nearby and gone at this camera distance. */
export const GROUND_FINE_FADE = { near: 30, far: 75 } as const;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (edge0: number, edge1: number, value: number) => {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

function hash(x: number, z: number, seed: number): number {
  let bits = Math.imul(x + 13, 374761393) ^ Math.imul(z + 23, 668265263) ^ seed;
  bits = Math.imul(bits ^ (bits >>> 13), 1274126177);
  return ((bits ^ (bits >>> 16)) >>> 0) / 0x100000000;
}

/** Deterministic value noise over world metres; `cell` is the feature size. */
export function groundNoise(x: number, z: number, cell: number, seed: number): number {
  const px = x / cell, pz = z / cell;
  const ix = Math.floor(px), iz = Math.floor(pz);
  const fx = px - ix, fz = pz - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const top = hash(ix, iz, seed) * (1 - ux) + hash(ix + 1, iz, seed) * ux;
  const bottom = hash(ix, iz + 1, seed) * (1 - ux) + hash(ix + 1, iz + 1, seed) * ux;
  return top * (1 - uz) + bottom * uz;
}

/** CPU mirror of the shader fine-grain distance fade, pinned by tests. */
export function groundFineFade(distance: number): number {
  return 1 - smooth(GROUND_FINE_FADE.near, GROUND_FINE_FADE.far, distance);
}

type Rgb = readonly [number, number, number];
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * CPU mirror of the shader tint (same scales and strengths, integer hash
 * instead of the shader sine hash), so tests can pin the observable range:
 * Low is identity, Balanced has no fine grain, tints stay near the palette.
 */
export function groundTint(kind: number, x: number, z: number, tier: QualityTier = 'high',
  distance = 0, wet = 0): Rgb {
  const detail = GROUND_DETAIL[tier];
  if (detail.large === 0 && detail.fine === 0) return [1, 1, 1];
  const patch = groundNoise(x, z, 7.5, 11);
  const large = groundNoise(x, z, 16, 3);
  const dry = smooth(.58, .8, groundNoise(x, z, 24, 23));
  const fine = groundNoise(x, z, 1.15, 37) - .5;
  const grain = groundNoise(x, z, .42, 51) - .5;
  const fade = groundFineFade(distance) * detail.fine;
  let tint: Rgb = [1, 1, 1];
  let fineStrength = 0;
  let wetDarken = 0;
  if (kind === FINISH.grass) {
    tint = mixRgb([.86, .95, .84], [1.07, 1.04, .9], patch);
    tint = mixRgb(tint, [1.22, 1.1, .66], dry * .5);
    fineStrength = .16; wetDarken = .12;
  } else if (kind === FINISH.sand) {
    tint = mixRgb([.95, .93, .88], [1.05, 1.03, .96], patch);
    fineStrength = .12; wetDarken = .22;
  } else if (kind === FINISH.dirt) {
    tint = mixRgb([.88, .86, .84], [1.08, 1.04, .98], large);
    tint = mixRgb(tint, [.82, .78, .74], dry * .35);
    fineStrength = .18; wetDarken = .18;
  } else if (kind === FINISH.asphalt) {
    const tone = .93 + .1 * large;
    tint = [tone, tone, tone * 1.02];
    fineStrength = .07;
  } else if (kind === FINISH.sidewalk) {
    // Slab joints/tone come from the local frame in surface-texture;
    // only the large-scale tone applies here.
    const tone = .97 + .05 * large;
    tint = [tone, tone, tone * .99];
    fineStrength = .06; wetDarken = .08;
  } else if (kind === FINISH.concrete) {
    const slab = hash(Math.floor(x / 2.4), Math.floor(z / 2.4), 71);
    const tone = (.97 + .05 * large) * (.96 + .08 * slab);
    const jointZ = Math.abs(z / 2.4 - Math.round(z / 2.4)) * 2.4;
    const joint = (1 - smooth(.015, .05, jointZ)) * (.35 + .65 * groundFineFade(distance));
    const jointTone = tone * (1 - .18 * joint);
    tint = [jointTone, jointTone, jointTone * .99];
    fineStrength = .06; wetDarken = .08;
  } else {
    return [1, 1, 1];
  }
  const largeTint = mixRgb([1, 1, 1], tint, detail.large);
  const fineMul = 1 + (fine * .7 + grain * .3) * fineStrength * fade;
  const wetMul = 1 - wetDarken * clamp01(wet);
  return [largeTint[0] * fineMul * wetMul, largeTint[1] * fineMul * wetMul,
    largeTint[2] * fineMul * wetMul];
}

export function createGroundLayer(authoredIslands = false, variant: GroundVariant = DEFAULT_GROUND_VARIANT, rasterCoast?:RasterCoastNodes) {
  const coarseMap = variant === 'original' ? undefined : createGroundMap('coarse');
  const fineMap = variant === 'original' ? undefined : createGroundMap('fine');
  const largeAmt = uniform(GROUND_DETAIL.high.large).setGroup(renderGroup);
  const fineAmt = uniform(GROUND_DETAIL.high.fine).setGroup(renderGroup);
  const wet = uniform(0).setGroup(renderGroup);

  const hashNode = (cell: Node<'vec2'>, seed: number) =>
    fract(sin(dot(cell.add(seed), vec2(127.1, 311.7))).mul(43758.5453));
  const noiseNode = (point: Node<'vec2'>, seed: number) => {
    const cell = floor(point);
    const f = fract(point);
    const u = f.mul(f).mul(f.mul(-2).add(3));
    const top = mix(hashNode(cell, seed), hashNode(cell.add(vec2(1, 0)), seed), u.x);
    const bottom = mix(hashNode(cell.add(vec2(0, 1)), seed),
      hashNode(cell.add(vec2(1, 1)), seed), u.x);
    return mix(top, bottom, u.y);
  };

  return {
    /** Apply to the dry/wet terrain color, before the day/night grade. */
    shade(color: Node<'vec3'>, kind: Node<'float'>, aggregate: Node<'float'>, rainExposure?: Node<'float'>) {
      const buildShade = () => {
        const p = positionWorld.xz;
        // Sample before material-dependent control flow: implicit mip LOD needs
        // uniform control flow on WebGPU. Keep the 1.15 m signal in the coast palette.
        const coarse = coarseMap ? texture(coarseMap, p.div(GROUND_MAPS.coarse.period)).toVar() : undefined;
        const micro = fineMap ? texture(fineMap, p.div(GROUND_MAPS.fine.period)).toVar() : undefined;
        const patch = coarse ? coarse.r : noiseNode(p.div(7.5), 11);
        const large = coarse ? coarse.g : noiseNode(p.div(16), 3);
        const dry = smoothstep(.58, .8, coarse ? coarse.b : noiseNode(p.div(24), 23));
        const fine = (micro ? micro.r : noiseNode(p.div(1.15), 37)).sub(.5);
        const grain = (micro ? micro.g : noiseNode(p.div(.42), 51)).sub(.5);
        const distance = positionWorld.sub(cameraPosition).length();
        const distanceFade = variant === 'original' ? smoothstep(GROUND_FINE_FADE.far, GROUND_FINE_FADE.near, distance)
          : smoothstep(GROUND_FINE_FADE.near, GROUND_FINE_FADE.far, distance).oneMinus();
        const fade = distanceFade.mul(fineAmt);

        const is = (id: number) => kind.greaterThan(id - .5).and(kind.lessThan(id + .5))
          .select(1, 0);
        const grass = is(FINISH.grass), sand = is(FINISH.sand), dirt = is(FINISH.dirt);
        const asphalt = is(FINISH.asphalt), concrete = is(FINISH.concrete), sidewalk = is(FINISH.sidewalk);

        const grassTint = mix(mix(vec3(.86, .95, .84), vec3(1.07, 1.04, .9), patch),
          vec3(1.22, 1.1, .66), dry.mul(.5));
        const sandTint = mix(vec3(.95, .93, .88), vec3(1.05, 1.03, .96), patch);
        const dirtTint = mix(mix(vec3(.88, .86, .84), vec3(1.08, 1.04, .98), large),
          vec3(.82, .78, .74), dry.mul(.35));
        const asphaltTone = large.mul(.1).add(.93);
        const asphaltTint = vec3(asphaltTone, asphaltTone, asphaltTone.mul(1.02));
        const slab = hashNode(floor(p.div(2.4)), 71);
        const jointDist = p.y.div(2.4).sub(p.y.div(2.4).round()).abs().mul(2.4);
        const joint = (variant === 'original' ? smoothstep(.05, .015, jointDist) : smoothstep(.015, .05, jointDist).oneMinus())
          .mul(distanceFade.mul(.65).add(.35));
        const concreteTone = large.mul(.05).add(.97).mul(slab.mul(.08).add(.96))
          .mul(joint.mul(-.18).add(1));
        const concreteTint = vec3(concreteTone, concreteTone, concreteTone.mul(.99));

        const sidewalkTint = vec3(large.mul(.05).add(.97)).mul(vec3(1, 1, .99));
        const tint = variant === 'optimized' ? Fn(() => {
          const result = vec3(1).toVar();
          If(largeAmt.greaterThan(0), () => {
            If(asphalt.greaterThan(0), () => result.assign(asphaltTint))
              .ElseIf(sidewalk.greaterThan(0), () => result.assign(sidewalkTint))
              .ElseIf(grass.greaterThan(0), () => result.assign(grassTint))
              .ElseIf(sand.greaterThan(0), () => result.assign(sandTint))
              .ElseIf(dirt.greaterThan(0), () => result.assign(dirtTint))
              .ElseIf(concrete.greaterThan(0), () => result.assign(concreteTint));
          });
          return result;
        })() : vec3(1)
          .add(grassTint.sub(1).mul(grass))
          .add(sandTint.sub(1).mul(sand))
          .add(dirtTint.sub(1).mul(dirt))
          .add(asphaltTint.sub(1).mul(asphalt))
          .add(concreteTint.sub(1).mul(concrete))
          .add(sidewalkTint.sub(1).mul(sidewalk));
        const largeTint = mix(vec3(1), tint, largeAmt);
        const fineStrength = grass.mul(.16).add(sand.mul(.12)).add(dirt.mul(.18))
          .add(asphalt.mul(.07)).add(concrete.mul(.06)).add(sidewalk.mul(.06));
        const fineMul = fine.mul(.7).add(grain.mul(.3)).mul(fineStrength).mul(fade).add(1);
        const wetDarken = grass.mul(.12).add(sand.mul(.22)).add(dirt.mul(.18))
          .add(concrete.mul(.08)).add(sidewalk.mul(.08));
        const wetStrength = rainExposure ? wet.mul(rainExposure) : wet;
        const wetMul = wetStrength.mul(wetDarken).mul(-1).add(1);
        const original = color.mul(largeTint).mul(fineMul).mul(wetMul);
        if (!authoredIslands) return original;
        return Fn(() => {
          const result = original.toVar();
          const raster = rasterCoast?.();
          const shore = raster ?? islandCoastNodes();
          // Same material and noise; only ground gets the new palette. Low keeps F094 art.
          If(largeAmt.greaterThan(0).and(grass.add(sand).greaterThan(0)), () => {
            const palette = (hex: number) => { const { r, g, b } = new Color(hex); return vec3(r, g, b); };
            const field = patch.mul(.54).add(large.mul(.30)).add(fine.add(.5).mul(.16));
            const yellow = smoothstep(.44, .68, field.add(dry.mul(.09)));
            const grassColor = mix(
              mix(palette(0x567b49), palette(0x84a267), smoothstep(.21, .56, field)),
              palette(0xc8b677), yellow);
            // Sand creeps into the verge; the same blending curve is used on
            // both sides of the old polygon edge, including the wet-sand seam.
            const ragged = fine.mul(2.4).add(patch.sub(.5).mul(1.7));
            const coastBeach = smoothstep(-1.6, 1.8, shore.beachward.add(ragged))
              .mul(shore.beachWidth.greaterThan(0).select(1, 0));
            // Custom maps retain explicit paint (including inland sand),
            // while using the original natural coast verge on adjacent grass.
            const beach=raster?raster.paintedSand.max(coastBeach.mul(grass)):coastBeach;
            const coastDamp = smoothstep(-3.1, -.4, shore.waterward.add(ragged.mul(.52)));
            const damp=rasterCoast?coastDamp.mul(shore.beachWidth.greaterThan(1).select(1,0)):coastDamp;
            const drySand = mix(palette(0xc6b188), palette(0xe4cba1), patch);
            const sandColor = mix(drySand, palette(0xab9474), damp);
            const grit = smoothstep(.06, .20, aggregate).mul(smoothstep(.52, .75, patch))
              .mul(smoothstep(-4, -.7, shore.waterward)).mul(fade);
            const natural = mix(grassColor, mix(sandColor, palette(0xe3d5bd), grit.mul(.73)), beach);
            const texture = fine.mul(.22).add(grain.mul(.32)).add(aggregate.mul(.37)).mul(fade).add(1);
            const inland = smoothstep(-36, -21, shore.waterward).oneMinus();
            result.assign(mix(original, natural.mul(texture).mul(wetMul), inland.mul(-.17).add(1)));
          });
          return result;
        })();
      };
      // Preserve the original node graph as the A-path reference.
      return variant === 'original' ? buildShade() : Fn(buildShade)();
    },
    setTier(tier: QualityTier) {
      largeAmt.value = GROUND_DETAIL[tier].large;
      fineAmt.value = GROUND_DETAIL[tier].fine;
    },
    setWetness(value: number) { wet.value = clamp01(value); },
    dispose() { coarseMap?.dispose(); fineMap?.dispose(); },
    textureBytes: coarseMap && fineMap ? (GROUND_MAPS.coarse.size ** 2 + GROUND_MAPS.fine.size ** 2) * 4 : 0,
    snapshot: () => ({ large: largeAmt.value, fine: fineAmt.value, wet: wet.value, variant }),
  };
}

export type GroundLayer = ReturnType<typeof createGroundLayer>;
