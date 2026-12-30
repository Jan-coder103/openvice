import { eastRoadCenter, eastSouthShore } from './east-island.ts';
import type { Bounds, Point } from './island.ts';

const crossStreets = [1074, 1118, 1162, 1206, 1250, 1294] as const;
const avenues = [
  { id: 'downtown-north-outer', z: -310 },
  { id: 'downtown-north', z: -246 },
  { id: 'downtown-south', z: -118 },
  { id: 'downtown-south-outer', z: -57 },
] as const;
const crossingX = 1206;
const blockDistricts = [
  'north-frontage', 'skyline', 'civic-and-retail', 'south-frontage',
] as const;

// Give later features stable parcels rather than letting their buildings
// choose a random site. The boulevard's curved edge stays public.
const blocks = crossStreets.slice(0,-1).flatMap((a,col)=>{
  const b=crossStreets[col+1]!;
  const left=a+8, right=b-8;
  const spine=Array.from({length:right-left+1},(_,i)=>eastRoadCenter(left+i));
  const lows=[avenues[0].z+8,avenues[1].z+8,Math.max(...spine)+16,avenues[2].z+8];
  const highs=[avenues[1].z-8,Math.min(...spine)-16,avenues[2].z-8,avenues[3].z-8];
  return blockDistricts.map((district,row)=>({
    id:`${district}-${col+1}`, column:col+1, row:row+1,
    min:{x:left,z:lows[row]!},max:{x:right,z:highs[row]!},
  }));
});

/** F102: a 5 × 4 city grid; the old boulevard remains its curving central avenue. */
export const DOWNTOWN = {
  crossStreets, avenues, signalXs: [1118, crossingX, 1250], reviewCrossing:crossingX,
  northEnd: -329, southEnd: -39,
  west: 1056, east: 1312, sidewalkStart: 1040, sidewalkEnd: 1306,
  crossHalfWidth: 4.2, localHalfWidth: 3.7, sidewalkWidth: 2.45,
  viewBounds: { min: { x: 1035, z: -339 }, max: { x: 1329, z: -30 } },
  blocks,
  reservations: {
    skyline:['skyline-2','skyline-3','skyline-4'],
    civicSquare:'civic-and-retail-3', pocketPark:'south-frontage-3',
    diner:'civic-and-retail-2', recordShop:'civic-and-retail-4',
    parkingDeck:'south-frontage-4', courthouse:'civic-and-retail-1',
  },
  waterfrontAccess: {
    min: { x: crossingX-3, z: -38 },
    max: { x: crossingX+3, z: eastSouthShore(crossingX+3)-2 },
  } satisfies Bounds,
} as const;

export const downtownSignalIds = DOWNTOWN.signalXs.map(x => `downtown-cross:${x}/boulevard`);
export const downtownReviewSignal = `downtown-cross:${DOWNTOWN.reviewCrossing}/boulevard`;
export const downtownSidewalkWidth = (x: number) =>
  .9 + (DOWNTOWN.sidewalkWidth - .9) * Math.max(0, Math.min(1, (x-DOWNTOWN.sidewalkStart)/40));

/** Inspection points in the normal streamed world, absent from ordinary spawn selection. */
export const downtownCrossingX = DOWNTOWN.reviewCrossing+6.3;
export const downtownPreview: Readonly<Record<string, Point>> = {
  downtown: { x: DOWNTOWN.reviewCrossing-15.5, z: eastRoadCenter(DOWNTOWN.reviewCrossing-15.5)+12.3 },
  'downtown-crossing': { x: downtownCrossingX, z: eastRoadCenter(downtownCrossingX)+15.4 },
  'downtown-arrival': { x: 1063, z: eastRoadCenter(1063)+11.9 },
};
export const downtownPreviewCar = {
  x: 1176, z: eastRoadCenter(1176)+3.6,
  yaw: Math.atan2(2,eastRoadCenter(1177)-eastRoadCenter(1175)),
};
