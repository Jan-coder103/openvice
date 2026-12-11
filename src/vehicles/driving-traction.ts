import { ASPHALT_TRACTION } from './driving.ts';
import type { DrivingTraction } from './driving.ts';
import type { IslandSurface } from '../world/island.ts';

const grip = (longitudinal: number, lateral: number): DrivingTraction => Object.freeze({ longitudinal, lateral });
const SURFACE_TRACTION = {
  asphalt: ASPHALT_TRACTION,
  concrete: grip(.96, .94),
  dirt: grip(.62, .57),
  grass: grip(.56, .48),
  sand: grip(.49, .43),
  wood: grip(.84, .82),
  water: grip(0, 0),
} as const satisfies Record<IslandSurface, DrivingTraction>;

/** Provisional arcade factors, not tire friction measurements. The land
 * vehicle adapter still owns traversability, independently of these scales. */
export function tractionForSurface(surface: IslandSurface, asphaltWetness = 0): DrivingTraction {
  if (surface !== 'asphalt' || !Number.isFinite(asphaltWetness) || asphaltWetness <= 0) return SURFACE_TRACTION[surface];
  const wet = Math.min(1, asphaltWetness);
  return { longitudinal: ASPHALT_TRACTION.longitudinal * (1 - .12 * wet),
    lateral: ASPHALT_TRACTION.lateral * (1 - .17 * wet) };
}

/** Painted bays are built per tile rather than indexed by the base world
 * surface query. Recognize their exact convex footprint before sampling land. */
export function surfaceWithParking(
  position: { readonly x: number; readonly z: number },
  parking: readonly { readonly pad: readonly { readonly x: number; readonly z: number }[] }[],
  ground: (position: { readonly x: number; readonly z: number }) => IslandSurface,
): IslandSurface {
  for (const { pad } of parking) {
    let sign = 0, inside = pad.length >= 3;
    for (let i = 0; i < pad.length && inside; i++) {
      const a = pad[i]!, b = pad[(i + 1) % pad.length]!;
      const cross = (b.x - a.x) * (position.z - a.z) - (b.z - a.z) * (position.x - a.x);
      if (Math.abs(cross) <= 1e-8) continue;
      if (sign && Math.sign(cross) !== sign) inside = false;
      sign = Math.sign(cross);
    }
    if (inside) return 'asphalt';
  }
  return ground(position);
}
