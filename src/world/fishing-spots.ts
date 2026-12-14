import { sampleIsland, surfaceAt, type Point } from './island.ts';

export type FishingSpot = Readonly<{ id: string; stand: Point; water: Point }>;
const beach = sampleIsland(279).ocean;
export const FISHING_SPOTS: readonly FishingSpot[] = [
  { id: 'public-pier', stand: {x:310.6,z:-237.24}, water:{x:310.6,z:-241.4} },
  { id: 'south-beach', stand: {x:279,z:beach-.95}, water:{x:279,z:beach+3.1} },
];

export function fishingSpotAt(point:Point) {
  const surface=surfaceAt(point);
  return surface === 'wood' || surface === 'sand'
    ? FISHING_SPOTS.find(({stand}) => Math.hypot(point.x-stand.x, point.z-stand.z) <= 1.15)
    : undefined;
}
