import type { Point } from './island.ts';
import type { OffscreenSite } from '../gameplay/breakdown.ts';

export const ORANGE_BAG = { x: 197.25, z: -111.6 };
export const ORANGE_FRUIT: readonly Point[] = [
  { x: 197.45, z: -111.74 }, { x: 196.86, z: -112.0 }, { x: 197.55, z: -112.50 },
  { x: 196.67, z: -112.42 }, { x: 197.07, z: -113.1 }, { x: 197.05, z: -114.12 },
];
export const ORANGE_SITE = {
  id: 'oranges', position: ORANGE_BAG,
  bounds: { min: { x: 195.9, z: -114.65 }, max: { x: 198.06, z: -110.76 } },
} as const satisfies OffscreenSite;
export const ORANGE_INSPECTION_START = { x: 197, z: -63 };

export const ANGLER_POINT = { x: 313.5, z: -236.85 };
export const ANGLER_WATER = { x: 313.55, z: -239.60 };
export const ANGLER_WATCH = { x: 311.9, z: -235.35 };
export const ANGLER_WATCH_START = { x: 309.1, z: -234.40 };
export const ANGLER_SITE = {
  id: 'angler', position: ANGLER_POINT,
  bounds: { min: { x: 308.65, z: -239.9 }, max: { x: 314.3, z: -234.05 } },
} as const satisfies OffscreenSite;
export const ANGLER_INSPECTION_START = { x: 304, z: -185 };
