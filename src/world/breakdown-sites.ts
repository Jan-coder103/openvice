import { LAND_CARS } from './parking.ts';
import type { Bounds, Point } from './island.ts';
import type { SceneryPlacement } from './scenery.ts';

export const BREAKDOWN_VAN = LAND_CARS[0];
export const BREAKDOWN_SCALE = .84;
const [width, height, length] = BREAKDOWN_VAN.size;
export const BREAKDOWN_SIZE = [width * BREAKDOWN_SCALE, height * BREAKDOWN_SCALE, length * BREAKDOWN_SCALE] as const;
export const BREAKDOWN_BASE = .027;

export interface BreakdownSite {
  readonly id: string;
  readonly position: Point;
  readonly bounds: Bounds;
  readonly driver: Point;
  readonly yaw: number;
}

function site(id: string, x: number, z: number, side: 1 | -1): BreakdownSite {
  return { id, position: { x, z }, driver: { x: x + .85, z: z + side * 1.65 },
    yaw: side * Math.PI / 2,
    bounds: { min: { x: x - 3.15, z: z - (side < 0 ? 2.45 : 1.6) },
      max: { x: x + 3.15, z: z + (side > 0 ? 2.45 : 1.6) } } };
}

/** Authored grass verges clear of the travelled lanes, existing fixtures, and tile seams. */
export const BREAKDOWN_SITES: readonly BreakdownSite[] = [
  site('west-key', -304, 111, 1),
  site('west-curve', -235, 58, -1),
  site('west-causeway', -155, 73, 1),
  site('central-west', -84, 44, 1),
  site('central-east', 75, -9, 1),
  site('east-approach', 134, -36, 1),
  site('town-edge', 265, -136, -1),
  site('east-key', 336, -148, -1),
];

export const BREAKDOWN_INSPECTION_SITE = BREAKDOWN_SITES[4]!;
export const BREAKDOWN_INSPECTION_START = { x: 23, z: -9 };

export function breakdownPlacement(site: BreakdownSite): SceneryPlacement {
  return { id: 'breakdown:' + site.id, model: BREAKDOWN_VAN.model, yaw: site.yaw, bounds: site.bounds,
    scale: [BREAKDOWN_SCALE, BREAKDOWN_SCALE, BREAKDOWN_SCALE],
    position: [site.position.x, BREAKDOWN_BASE, site.position.z] };
}
