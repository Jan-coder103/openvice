import type { PropDefinition } from './index.ts';
import type { Bounds } from '../world/island.ts';

/**
 * F149 shared knockable-prop policy: catalog mapping, residency
 * thresholds, home-occupancy deferral, lamp upright gate and impact
 * sound decision. The original world (main.ts prop sites) and city
 * play (authored placements) consume the same functions; adapters
 * own bodies, art and tile/collider residency only.
 *
 * City mapping honesty: six of the seven prop definitions map from
 * catalog placements. `traffic-light` is excluded in city play: its
 * signal bulbs are owned by the traffic signal art at catalog height
 * (3.19 m) while the prop art fits the 5 m authored collider, so a
 * knocked pole would detach from its bulbs. Original prop sites
 * never placed traffic lights either.
 */
export const CITY_PROP_EXCLUDED_MODELS: ReadonlySet<string> = new Set([
  'traffic-light-5e5ae6',
]);
/** Bounded active props near the player in city play. */
export const CITY_PROP_CAP = 32;

export function propDefinitionForModel(
  definitions: readonly PropDefinition[], model: string,
): PropDefinition | undefined {
  return definitions.find(definition => definition.model === model);
}

export interface PropPlacementState {
  readonly model: string;
  readonly scale: number;
  readonly role: string;
  /** Authored axis/detail/facade transform the fixed prop cannot honour. */
  readonly authoredTransform?: boolean;
}

/** A placement becomes a knockable prop only at authored scale 1
 * with no transform the fixed definition would silently drop. */
export function propPlacementDefinition(
  definitions: readonly PropDefinition[], state: PropPlacementState,
): PropDefinition | null {
  if (state.role === 'actor-marker' || state.authoredTransform
    || Math.abs(state.scale - 1) > 1e-6
    || CITY_PROP_EXCLUDED_MODELS.has(state.model)) return null;
  return propDefinitionForModel(definitions, state.model) ?? null;
}

type GroundPoint = { readonly x: number; readonly z: number };
const distance = (a: GroundPoint, b: GroundPoint) =>
  Math.hypot(a.x - b.x, a.z - b.z);
const inPaddedView = (p: GroundPoint, view: Bounds, padding: number) =>
  p.x >= view.min.x - padding && p.x <= view.max.x + padding
  && p.z >= view.min.z - padding && p.z <= view.max.z + padding;

/** Conservative art visibility from the projected ground view. */
export function isPropInView(p: GroundPoint, view: Bounds): boolean {
  return inPaddedView(p, view, 12);
}

/** Prefetch beyond the projected ground view, including the
 * silhouette of a tall light. */
export function wantsProp(
  player: GroundPoint, home: GroundPoint, view: Bounds,
): boolean {
  return distance(player, home) <= 60 || inPaddedView(home, view, 20);
}

/** Keep both a displaced body and its origin offscreen and distant
 * before resetting. */
export function canEvictProp(
  player: GroundPoint, home: GroundPoint, live: GroundPoint,
  rendered: GroundPoint, view: Bounds,
): boolean {
  return [home, live, rendered].every(p =>
    distance(player, p) > 76 && !inPaddedView(p, view, 26));
}

/** A left-behind chassis or displaced prop can occupy an authored
 * home; activation defers rather than intersecting it. Obstacle
 * radius is the adapter's clearance class (player .5, driven 6,
 * neighbouring prop footprint). */
export function propHomeOccupied(
  home: GroundPoint,
  obstacles: readonly (GroundPoint & { readonly radius: number })[],
): boolean {
  return obstacles.some(obstacle =>
    Math.hypot(obstacle.x - home.x, obstacle.z - home.z)
      < 2.2 + obstacle.radius);
}

/** Lamp light stays on only while the pole is near upright. */
export function propLampOn(
  rotation: { readonly x: number; readonly z: number },
): boolean {
  return Math.abs(rotation.x) < .35 && Math.abs(rotation.z) < .35;
}

/**
 * Collision record for the prop impact sound, or null when the driven
 * body has none to query. City water/air kinds ride kinematic bodies,
 * not driving chassis: physics.getDrivingImpact throws for them
 * ("Body is not a driving chassis"), which stopped the frame loop on
 * the first step after boarding a boat/jet-ski/helicopter. Kinematic
 * hulls still knock props over; the activation edge then sounds via
 * the remote-knock speed (ownHit false) instead of a collision record.
 */
export function propImpactCollision<T>(
  kinematic: boolean, query: () => T,
): T | null {
  return kinematic ? null : query();
}

/** Impact sound on the activation edge only; the player's own hit
 * reports its collision speed (floored), a remote knock a fixed one. */
export function propImpactSoundSpeed(state: {
  readonly wasActive: boolean;
  readonly active: boolean;
  readonly ownHit: boolean;
  readonly collisionSpeed: number;
}): number | null {
  if (!state.active || state.wasActive) return null;
  return state.ownHit ? Math.max(3.2, state.collisionSpeed) : 4.5;
}
