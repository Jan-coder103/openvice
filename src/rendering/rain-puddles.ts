import { Vector2 } from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { Fn, If, attribute, dot, floor, fract, positionWorld, renderGroup, smoothstep, uniform, varying, vec2, vec3 } from 'three/tsl';
import { FACE_ATTRIBUTE } from './terrain-light.ts';
import { BOULEVARD_GUTTERS, BOULEVARD_HALF_WIDTH, boulevardGutterCenter } from '../world/island.ts';
import { FINISH } from '../world/surface-finish.ts';
import type { SurfaceWaterSample } from '../gameplay/weather.ts';
import type { QualityTier } from '../quality/index.ts';

export const GUTTER_ATTRIBUTE = 'gutterOffset';
export const PUDDLE_RADIUS = { high: 36, balanced: 31, low: 25 } as const;

/** One signed value per vertex, using cached ribbon samples for shared X coordinates. */
export function gutterVertices(positions: Float32Array): Float32Array {
  const values = new Float32Array(positions.length / 3);
  const cache = new Map<number, number>();
  for (let i = 0, j = 0; i < positions.length; i += 3, j++) {
    const x = positions[i]!;
    let center = cache.get(x);
    if (center === undefined) { center = boulevardGutterCenter(x); cache.set(x, center); }
    values[j] = positions[i + 2]! - center;
  }
  return values;
}

/** One branch in the existing terrain pass; dry and distant pixels skip water math. */
/**
 * F147 puddle eligibility, mirrored by the shader below. The original
 * island keeps its absolute y<.3 gate. A custom map has no height gate
 * at all — neither absolute nor a player-centred plane (the capsule
 * centre sits .9 m over the support, so a flat city fell through a
 * ±.35 m band): each fragment decides from its own surface. Suitable
 * finish, upward-facing (no deck undersides or walls), rain exposure
 * (no puddles under a deck/roof the rain-cover raster knows), inside
 * the player-centred radius, wet opacity above zero. The boulevard
 * gutter runoff (original coordinates) stays off on custom maps.
 */
export function puddleEligible(input: {
  city: boolean; kind: number; y: number; normalY: number;
  exposure: number; opacity: number; distance: number; radius: number;
}): boolean {
  const suitable = [FINISH.asphalt, FINISH.concrete, FINISH.sidewalk,
    FINISH.dirt, FINISH.grass].includes(input.kind as never);
  if (!suitable || input.opacity <= 0 || input.distance >= input.radius
    || input.exposure <= 0) return false;
  return input.city ? input.normalY > .55 : input.y < .3;
}

export function createRainPuddles(exposure?: Node<'float'>, city = false) {
  const opacity = uniform(0).setGroup(renderGroup);
  const seed = uniform(0).setGroup(renderGroup);
  const focus = uniform(new Vector2()).setGroup(renderGroup);
  const radius = uniform(PUDDLE_RADIUS.high).setGroup(renderGroup);
  const time = uniform(0).setGroup(renderGroup);
  const motion = uniform(1).setGroup(renderGroup);
  const impact = uniform(0).setGroup(renderGroup);
  const gutterOffset = varying(attribute(GUTTER_ATTRIBUTE, 'float'));
  const hash = (p: Node<'vec2'>) => fract(dot(p, vec2(127.1, 311.7)).sin().mul(43758.5453));
  return {
    coverage(kind: Node<'float'>) {
      return Fn(() => {
        const result = vec3(0).toVar();
        const p = positionWorld.xz;
        const asphalt = kind.equal(FINISH.asphalt);
        const hard = asphalt.or(kind.equal(FINISH.concrete)).or(kind.equal(FINISH.sidewalk));
        const suitable = hard.or(kind.equal(FINISH.dirt)).or(kind.equal(FINISH.grass));
        const distance = p.sub(focus).length();
        const heightGate = city
          ? varying(attribute(FACE_ATTRIBUTE, 'vec3')).y.greaterThan(.55)
          : positionWorld.y.lessThan(.3);
        If(opacity.greaterThan(0).and(suitable).and(heightGate).and(distance.lessThan(radius)), () => {
          // A stable seeded world grid: an irregular ellipse stays inside
          // its cell, rather than hopping when the player or tile moves.
          const grid = p.div(5.2);
          const cell = floor(grid).add(seed.mul(.71));
          const chance = hash(cell);
          const center = vec2(hash(cell.add(19.2)), hash(cell.add(49.6))).mul(.36).add(.32);
          const size = hash(cell.add(8.7)).mul(.095).add(.135);
          const delta = fract(grid).sub(center).mul(vec2(1, 1.48));
          const edge = delta.length().add(p.x.mul(7.7).add(p.y.mul(6.1)).sin().mul(.020));
          const pool = smoothstep(size.sub(.035), size, edge).oneMinus()
            .mul(chance.lessThan(hard.select(.48, .23)).select(1, 0));
          const roadRun = (west: number, east: number) =>
            smoothstep(west, west + 5, p.x).mul(smoothstep(east - 5, east, p.x).oneMinus());
          const along = roadRun(...BOULEVARD_GUTTERS.west).add(roadRun(...BOULEVARD_GUTTERS.east));
          const toEdge = gutterOffset.abs().negate().add(BOULEVARD_HALF_WIDTH);
          const channel = smoothstep(.015, .09, toEdge).mul(smoothstep(.22, .43, toEdge).oneMinus());
          const broken = p.x.mul(.49).add(gutterOffset.mul(.71)).sin().mul(.25).add(.75);
          const runoff = city ? channel.mul(0) : channel.mul(along).mul(broken).mul(asphalt.select(1, 0));
          const local = smoothstep(radius.sub(6), radius, distance).oneMinus().mul(opacity);
          result.assign(vec3(pool, runoff, exposure ? local.mul(exposure) : local));
        });
        return result;
      })();
    },
    shade(color: Node<'vec3'>, coverage: Node<'vec3'>) {
      const pool = coverage.x.mul(coverage.z), runoff = coverage.y.mul(coverage.z);
      const flow = positionWorld.x.mul(4.5).sub(time.mul(5)).sin().mul(.31).add(.69);
      const sheen = runoff.mul(flow).mul(motion).mul(.055);
      const base = color.mul(pool.mul(.70).add(runoff.mul(.52)).oneMinus().max(.52))
        .add(vec3(.095,.135,.153).mul(pool.mul(.51).add(runoff.mul(.24)).add(sheen)));
      return Fn(() => {
        const result = base.toVar();
        const p = positionWorld.xz;
        const distance=p.sub(focus).length();
        If(impact.greaterThan(.01).and(coverage.z.greaterThan(.01)).and(distance.lessThan(18)), () => {
          // Each small patch schedules its own impacts. No coupling to streaks.
          const grid=p.div(.63), cell=floor(grid);
          const phase=fract(time.mul(1.7).add(hash(cell.add(seed))));
          const center=vec2(hash(cell.add(71)),hash(cell.add(31))).mul(.4).add(.3);
          const d=fract(grid).sub(center).length();
          const ring=smoothstep(.018,.056,d.sub(phase.mul(.38)).abs()).oneMinus().mul(phase.oneMinus());
          const glint=smoothstep(.027,.085,d).oneMinus().mul(smoothstep(.04,.20,phase).oneMinus());
          const water=coverage.x.max(coverage.y);
          const spark=ring.mul(water).mul(.29).add(glint.mul(water.oneMinus()).mul(.21));
          result.addAssign(vec3(.48,.62,.68).mul(spark).mul(coverage.z).mul(impact)
            .mul(smoothstep(12,18,distance).oneMinus()));
        });
        return result;
      })();
    },
    reflectionMask(coverage: Node<'vec3'>) {
      return coverage.x.max(coverage.y.mul(.54)).mul(coverage.z);
    },
    visible: () => opacity.value > 0,
    update(water: SurfaceWaterSample, position: { x: number; y?: number; z: number }, seconds: number,
      tier: QualityTier, reducedMotion: boolean, rainImpact = 0): void {
      impact.value = reducedMotion ? 0 : rainImpact;
      opacity.value = water.opacity;
      if (water.opacity === 0) return;
      seed.value = water.seed;
      focus.value.set(position.x, position.z);
      radius.value = PUDDLE_RADIUS[tier];
      time.value = reducedMotion ? 0 : seconds % 4096;
      motion.value = reducedMotion ? 0 : 1;
    },
    snapshot: () => ({ opacity: opacity.value, seed: opacity.value ? seed.value : 0, radius: radius.value }),
  };
}
