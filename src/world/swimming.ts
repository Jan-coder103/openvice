import { ISLAND_BOUNDS, surfaceAt } from './island.ts';
import type { Point } from './island.ts';

/** R006: keep the complete swimming footprint inside the finite playable water. */
export function isSwimmingWater(point: Point, radius = .5): boolean {
  if (![point.x, point.z, radius].every(Number.isFinite) || radius < 0) return false;
  if (point.x - radius <= ISLAND_BOUNDS.min.x + .2 || point.x + radius >= ISLAND_BOUNDS.max.x - .2
    || point.z - radius <= ISLAND_BOUNDS.min.z + .2 || point.z + radius >= ISLAND_BOUNDS.max.z - .2) return false;
  return [[0,0],[-1,-1],[-1,1],[1,-1],[1,1]].every(([x,z]) =>
    surfaceAt({x:point.x + x! * radius,z:point.z + z! * radius}) === 'water');
}

/** Only natural at-grade coast permits climbing out; quay and dock rails stay solid. */
export function isSwimmingShore(point: Point): boolean {
  return ['sand', 'grass'].includes(surfaceAt(point));
}
