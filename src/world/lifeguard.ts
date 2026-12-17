import type { Bounds, Point } from './island.ts';

/**
 * F111: lifeguard post on the south beach between the F090 beachgoer
 * pockets (x 275 and x 329) and clear of the deck chairs (x 285-289),
 * the shore crab strip (x 283.5-291) and the promenade spur at x 310.
 * The authored tower model is 4 x 4 m and 6.16 m tall; its center sits
 * 7 m inland of the shoreline at x 300 (ocean z 20.09), turned to face
 * the water along the local shore slope (dz/dx about -0.77). Constants
 * stay local so island.ts can import the solid without a cycle; tests
 * pin the placement against sampleIsland and surfaceAt.
 */
const center: Point = { x: 300, z: 13.09 };
const yaw = Math.atan2(.773, 1);
const half = 2;
const corner = (lx: number, lz: number): Point => ({
  x: center.x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
  z: center.z - lx * Math.sin(yaw) + lz * Math.cos(yaw),
});
const corners: readonly Point[] = [corner(-half, -half), corner(half, -half),
  corner(half, half), corner(-half, half)];
const bounds: Bounds = {
  min: { x: Math.min(...corners.map(p => p.x)), z: Math.min(...corners.map(p => p.z)) },
  max: { x: Math.max(...corners.map(p => p.x)), z: Math.max(...corners.map(p => p.z)) },
};

export const LIFEGUARD = {
  name: 'South Beach lifeguard post',
  center, yaw, corners, bounds,
  height: 6.16,
  solids: [{ corners, height: 6.16 }],
  // Inspection spawn on the promenade side, looking across the post.
  preview: { x: 296.5, z: 8.6 } as Point,
} as const;

export function insideLifeguardSolid(p: Point, padding: number): boolean {
  const { min, max } = bounds;
  if (p.x < min.x - padding || p.x > max.x + padding
    || p.z < min.z - padding || p.z > max.z + padding) return false;
  return corners.every((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    return (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)
      >= -padding * Math.hypot(b.x - a.x, b.z - a.z);
  });
}
