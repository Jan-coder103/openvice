import { ASPHALT_TRACTION } from './driving.ts';
import type { DrivingTraction } from './driving.ts';
import type { IslandSurface, Point } from '../world/island.ts';
import type { WheelSample } from './wheel-physics.ts';

type ParkingPad = { readonly pad: readonly Point[] };
type SurfaceQuery = (point: Point) => IslandSurface;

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
 * surface query. Share their exact convex footprint and boundary epsilon. */
function onParkingPad(position: Point, parking: readonly ParkingPad[]): boolean {
  for (const { pad } of parking) {
    let sign = 0, inside = pad.length >= 3;
    for (let i = 0; i < pad.length && inside; i++) {
      const a = pad[i]!, b = pad[(i + 1) % pad.length]!;
      const cross = (b.x - a.x) * (position.z - a.z) - (b.z - a.z) * (position.x - a.x);
      if (Math.abs(cross) <= 1e-8) continue;
      if (sign && Math.sign(cross) !== sign) inside = false;
      sign = Math.sign(cross);
    }
    if (inside) return true;
  }
  return false;
}

export function surfaceWithParking(
  position: Point, parking: readonly ParkingPad[], ground: SurfaceQuery,
): IslandSurface {
  return onParkingPad(position, parking) ? 'asphalt' : ground(position);
}

/** F093: one base surface query per wheel contact. Paint changes traction,
 * but only a painted pad over concrete suppresses the authored curb. */
export function sampleWheelGround(
  point: Point, parking: readonly ParkingPad[], ground: SurfaceQuery,
  curb: (point: Point) => number, asphaltWetness: number,
): WheelSample {
  const base = ground(point);
  const surface = base === 'asphalt' || onParkingPad(point, parking) ? 'asphalt' : base;
  return { traction: tractionForSurface(surface, asphaltWetness),
    height: surface === 'asphalt' && base === 'concrete' ? 0 : curb(point) };
}
