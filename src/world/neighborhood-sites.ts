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
