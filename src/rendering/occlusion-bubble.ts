import { Vector3, type Camera, type Material, type NodeMaterial } from 'three/webgpu';
import {
  bool, dot, float, fract, positionView, positionWorld, renderGroup, screenUV, sin, smoothstep,
  uniform, vec2,
} from 'three/tsl';
import { isInsideBuildingSolid } from '../world/island.ts';
import { skylineCrownOccludes } from '../world/skyline.ts';

export interface BubblePoint { readonly x: number; readonly y: number; readonly z: number }

/** Medium bubble: full dither inside 13% of screen height, ring to 19%. */
export const BUBBLE_INNER_RADIUS = .13;
export const BUBBLE_OUTER_RADIUS = .19;
/** Centre keeps a 10% ghost of the occluding building. */
export const BUBBLE_MAX_DITHER = .9;
const HEIGHT_GATE = .35; // above the player's feet
const DEPTH_MARGIN = .35;
const FADE_SECONDS = .16;

/** Match top-left screenUV and the shader's positive view-space depth. */
export function projectBubblePoint(camera: Camera, point: BubblePoint) {
  const view = new Vector3(point.x, point.y, point.z).applyMatrix4(camera.matrixWorldInverse);
  const depth = -view.z;
  view.applyMatrix4(camera.projectionMatrix);
  return { u: view.x * .5 + .5, v: .5 - view.y * .5, depth };
}

/**
 * Analytic building occlusion: sample the camera-to-player segment against
 * authored building solids (district, downtown, motel, hospital, portside,
 * farm, prison, airport, skyline base, ...). Plants and vehicles never
 * trigger the bubble (owner decision). Samples near the player are skipped
 * so standing beside or inside a footprint does not self-trigger, and the
 * sample height is capped so a segment passing high over a low roof of a
 * neighbouring plot does not count.
 */
/** Inside-a-building predicate for one world source. The original
 * island answers from authored solids with its absolute height cap;
 * a custom map answers from its building footprint bounds and local
 * heights, so a building on 40 m terrain occludes exactly like one
 * at grade and plants/vehicles/ground never do. */
export type BubbleInside = (point: BubblePoint) => boolean;
const originalInside: BubbleInside = point =>
  point.y <= 14 && isInsideBuildingSolid(point, 0);

export function buildingOccludesPlayer(eye: BubblePoint, player: BubblePoint,
    inside: BubbleInside = originalInside,
    crown: ((eye: BubblePoint, target: BubblePoint) => boolean) | null =
      skylineCrownOccludes): boolean {
  if (inside(player)) return false;
  const target = { x: player.x, y: player.y + .35, z: player.z };
  if (crown?.(eye, target)) return true;
  const dx = target.x - eye.x, dy = target.y - eye.y, dz = target.z - eye.z;
  const length = Math.hypot(dx, dy, dz);
  if (length < 1) return false;
  const steps = Math.ceil(length / .5);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = eye.x + dx * t, y = eye.y + dy * t, z = eye.z + dz * t;
    if (Math.hypot(x - player.x, z - player.z) < 1.4) continue;
    if (inside({ x, y, z })) return true;
  }
  return false;
}

/** Pure strength easing with hysteresis handled by the caller state. */
export function bubbleStrengthStep(current: number, occluded: boolean, dt: number): number {
  const target = occluded ? 1 : 0;
  const step = Math.max(0, dt) / FADE_SECONDS;
  return current < target ? Math.min(target, current + step) : Math.max(target, current - step);
}

/**
 * F131 player occlusion bubble (Three.js webgpu_tsl_occlusion_dither
 * technique): a screen-space circle around the projected player discards
 * building fragments nearer than the player through a screen-fixed dither
 * hash, so the building stays as a 10% ghost and the player reads through
 * it. The mask lives only in building materials (tile mesh with a height
 * gate so ground/roads never dissolve, graded terrain, ranch/shop GLB
 * upgrades); plants, vehicles and NPCs are untouched. maskShadowNode keeps
 * the building casting its real shadow. No extra pass, no readback; the
 * wireframe override replaces these materials, so the bubble is inactive
 * there automatically. Active on every quality tier; ?bubble=0 disables
 * for A/B frame-tail measurement.
 */
export function createOcclusionBubble(enabled = true,
    occludes: (eye: BubblePoint, player: BubblePoint) => boolean =
      buildingOccludesPlayer) {
  const center = uniform(vec2(.5, .5)).setGroup(renderGroup);
  const aspect = uniform(1).setGroup(renderGroup);
  const playerDepth = uniform(50).setGroup(renderGroup);
  const strength = uniform(0).setGroup(renderGroup);
  const applied = new WeakSet<Material>();
  let occluded = false;
  let current = 0;
  let lastSeconds: number | undefined;

  const offset = screenUV.sub(center).mul(vec2(aspect, 1));
  const distance = offset.length();
  const falloff = float(1).sub(smoothstep(float(BUBBLE_INNER_RADIUS), float(BUBBLE_OUTER_RADIUS), distance));
  // Screen-fixed dither hash, as in the Three.js example.
  const hash = fract(sin(dot(screenUV.mul(1024), vec2(127.1, 311.7))).mul(43758.5453));
  const nearer = positionView.z.negate().lessThan(playerDepth.sub(DEPTH_MARGIN));
  const heightGate = uniform(HEIGHT_GATE).setGroup(renderGroup);
  const aboveGround = positionWorld.y.greaterThan(heightGate);
  const discardAmount = falloff.mul(BUBBLE_MAX_DITHER).mul(strength);
  const mask = nearer.and(aboveGround).and(hash.lessThan(discardAmount)).not();

  return {
    /** Inject the mask into a building node material (idempotent). */
    apply(material: Material): void {
      if (!enabled || applied.has(material)) return;
      const node = material as NodeMaterial;
      if (!('maskNode' in node)) return;
      node.maskNode = mask;
      // The dithered building keeps casting its real shadow.
      node.maskShadowNode = bool(true);
      applied.add(material);
    },
    /**
     * Per-frame update. `projected` is the player chest in screen UV plus
     * view depth; `active` is false while seated, in wireframe view or
     * without a visible walker.
     */
    update(eye: BubblePoint, player: BubblePoint, projected: { u: number; v: number; depth: number },
      screenAspect: number, seconds: number, active: boolean): void {
      const dt = lastSeconds === undefined ? 0 : Math.min(.1, Math.max(0, seconds - lastSeconds));
      lastSeconds = seconds;
      if (!enabled || !active) {
        occluded = false;
        current = bubbleStrengthStep(current, false, dt || FADE_SECONDS);
        strength.value = current;
        return;
      }
      // Mask only fragments above the player's feet: city ground at
      // y=40 must not dissolve, the building over it must.
      heightGate.value = player.y - .9 + HEIGHT_GATE;
      const raw = occludes(eye, player);
      // Hysteresis: engage immediately, release only after the segment is
      // clear, eased by the strength fade either way.
      occluded = raw;
      current = bubbleStrengthStep(current, occluded, dt);
      center.value.set(projected.u, projected.v);
      aspect.value = screenAspect;
      playerDepth.value = projected.depth;
      strength.value = current;
    },
    snapshot: () => ({ enabled, occluded, strength: current }),
  };
}
