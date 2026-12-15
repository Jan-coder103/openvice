import type { Bounds, Point } from './island.ts';

export const EAST_ISLAND = {
  west: 560, east: 1360, roadEnd: 1316,
  ruralEnd: 1018, downtownStart: 1080,
  prisonReserve: { min: { x: 857, z: -410 }, max: { x: 955, z: -320 } },
  arrival: { x: 578, z: -142 },
} as const;

// A narrow landing opens into coves and a broad coastal plain. Values are
// [x, north shore, south shore]; the widest section is 598 m (original: 299).
export const EAST_SHORE = [
  [560, -168, -116], [582, -193, -98], [613, -236, -73], [650, -296, -46],
  [694, -364, -22], [745, -421, -37], [790, -450, -22], [848, -493, 10],
  [908, -508, 46], [969, -529, 61], [1020, -517, 81], [1078, -502, 96],
  [1130, -490, 101], [1183, -470, 103], [1231, -466, 77], [1274, -431, 55],
  [1310, -374, 32], [1335, -328, -18], [1351, -275, -68], [1360, -215, -126],
] as const;

export const EAST_WORLD_EXTENT: Bounds = {
  min: { x: -468, z: -590 }, max: { x: 1430, z: 235 },
};

function sample(xs: readonly (readonly [number, number])[], x: number, ease: boolean): number {
  const end = xs.findIndex(p => p[0] >= x);
  if (end === 0) return xs[0]![1];
  if (end < 0) return xs.at(-1)![1];
  const [a, u] = xs[end - 1]!, [b, v] = xs[end]!;
  const t = (x - a) / (b - a);
  return u + (v - u) * (ease ? t * t * (3 - 2 * t) : t);
}
const north = EAST_SHORE.map(([x, n]) => [x, n] as const);
const south = EAST_SHORE.map(([x, , s]) => [x, s] as const);
const road = [
  [560, -142], [620, -142], [690, -154], [770, -180],
  [850, -179], [920, -198], [990, -216], [1080, -202],
  [1160, -179], [1248, -186], [1316, -171],
] as const;

export const eastRoadCenter = (x: number) => sample(road, x, true);
export const eastNorthShore = (x: number) => sample(north, x, false);
export const eastSouthShore = (x: number) => sample(south, x, false);
export const eastPreview: Readonly<Record<string, Point>> = {
  'east-span': { x: 540, z: -138 },
  'east-arrival': { x: 597, z: -128 },
  'east-rural': { x: 686, z: -197 },
};

export const RURAL_ROADS = {
  start: 624, end: 1002, crossings: [652, 792, 963],
  halfWidth: 3.2,
} as const;
const countryOffset = [
  [624, 31], [674, 44], [728, 62], [789, 62], [856, 69], [931, 63], [1002, 48],
] as const;
export const ruralRoadCenter = (x: number, side: -1 | 1) =>
  eastRoadCenter(x) + side * sample(countryOffset, x, true);
export const ruralLotXs = [
  [677, -1], [707, 1], [739, -1], [766, 1], [828, -1], [864, 1], [906, 1], [981, -1],
] as const;
