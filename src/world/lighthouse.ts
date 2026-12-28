import type { Vertex } from './building-art.ts';
import type { Bounds, Point } from './island.ts';

const center = { x: 367, z: -190 } as const;
const floor = 0.032;
const segments = 12;
const ring = (radius: number, y: number, i: number): Vertex => [
  center.x + Math.cos(i * 2 * Math.PI / segments) * radius,
  y, center.z + Math.sin(i * 2 * Math.PI / segments) * radius,
];
const polygon = (radius: number): Point[] => Array.from({ length: segments }, (_, i) => {
  const [x, , z] = ring(radius, floor, i);
  return { x, z };
});

export const LIGHTHOUSE = {
  center,
  entry: { x: 357.5, z: -190.0 },
  focalHeight: 14.15,
  towerHeight: 16.43,
  footprint: polygon(2.42),
  towerBounds: { min: { x: center.x-3.1, z: center.z-3.1 }, max: { x: center.x+3.1, z: center.z+3.1 } } satisfies Bounds,
  terrace: polygon(5.2),
  // Follow the sidewalk's diagonal edge instead of squaring off onto the road.
  path: [{x:355.85,z:-192.05},{x:363,z:-191.35},{x:363,z:-188.65},{x:357.55,z:-189.2}] satisfies readonly Point[],
} as const;

export function insideLighthouseFootprint(point: Point, padding: number): boolean {
  const ring = LIGHTHOUSE.footprint;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!, b = ring[(i+1) % ring.length]!;
    if ((b.x-a.x)*(point.z-a.z)-(b.z-a.z)*(point.x-a.x) < -padding*Math.hypot(b.x-a.x,b.z-a.z)) return false;
  }
  return true;
}

