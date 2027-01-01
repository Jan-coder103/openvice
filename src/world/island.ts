import { catalogTileArtForTests, type CatalogTileArt } from './catalog-tile-art.ts';
import { busStopPaint, busShelterPads } from './bus-stops.ts';
import { CONSTRUCTION, constructionSoilColor, emitConstruction, insideConstructionSolid } from './construction.ts';
import { WATERFRONT, emitWaterfront, insideWaterfrontSolid } from './downtown-waterfront.ts';
import { DOWNTOWN_SHOPS, insideDowntownShopSolid, shopPlanterFootprint } from './downtown-shops.ts';
import { EAST_ISLAND, EAST_SHORE, EAST_WORLD_EXTENT, eastRoadCenter, eastNorthShore, eastSouthShore, RURAL_ROADS, ruralRoadCenter, ruralLotXs } from './east-island.ts';
import { DOWNTOWN, downtownSidewalkWidth } from './downtown.ts';
import { insideSkylineSolid, SKYLINE } from './skyline.ts';
import { PUBLIC_PARKING, emitPublicParking } from './public-parking.ts';
import { CIVIC, emitCivic, insideCivicSolid } from './civic-square.ts';
import { CHARTER_PIER } from './charter-pier.ts';
import type { ParkingSite } from './parking.ts';
import { buildingSolids, emitBuilding } from './building-art.ts';
import type { Vertex } from './building-art.ts';
import { insideLighthouseFootprint, LIGHTHOUSE } from './lighthouse.ts';
import { emitPrison, insidePrisonSolid, PRISON } from './prison.ts';
import { emitFarm, FARM, insideFarmSolid } from './farm.ts';
import { LIFEGUARD, insideLifeguardSolid } from './lifeguard.ts';
import { emitMotel, insideMotelSolid, MOTEL } from './motel.ts';
import { emitHospital, HOSPITAL, insideHospitalSolid } from './hospital.ts';
import { emitPortside, insidePortsideSolid, PORTSIDE } from './portside.ts';
import { emitWindFarm, WIND_FARM } from './wind-farm.ts';
import { emitQuarry, insideQuarryPit, QUARRY, quarryHeightAt } from './quarry.ts';
import { COAST_GUARD, emitCoastGuard, insideCoastGuardSolid } from './coast-guard.ts';
import { emitVillage, insideVillageSolid, VILLAGE } from './village.ts';
import { COURTHOUSE, insideCourthouseSolid } from './courthouse.ts';
import { emitPalmRidgeTerrain, insidePalmRidge, insidePalmRidgeSolid, onPalmRidgeTrack, PALM_RIDGE, palmRidgeHeightAt, palmRidgePolar } from './palm-ridge.ts';
import { emitReservoir, insideReservoirSolid, insideReservoirWater, RESERVOIR, reservoirHeightAt, reservoirPolar, reservoirSurfaceAt } from './reservoir.ts';
import { AIRPORT, emitAirport, insideAirportSolid } from './airport.ts';
import { createDistrict } from './district.ts';
import { createPromenade } from './promenade.ts';
import { buildOrderedPointIndex, pointIndexCell } from './point-index.ts';
import { FINISH, wallFinish, windowLitAt } from './surface-finish.ts';
import { emitFoundationTuft, FOUNDATION_DIRT, FOUNDATION_GRASS, foundationStrips } from './foundation-verges.ts';

/** Authored OpenVice geography, not a tracing of the reference map. */
export type Point = { readonly x: number; readonly z: number };
export type Bounds = { readonly min: Point; readonly max: Point };
/**
 * Streaming tile edge for ordinary play (F097/D-137): 40 m, adopted after
 * owner measurements showed it phone-neutral and cheaper on a weak laptop.
 */
export const ISLAND_TILE_SIZE = 40;
/**
 * Fixed authored placement raster (D-130): parking single-owner checks,
 * scenery static batching, traffic lane cells and the island feature scan
 * keep the 20 m grid so placement does not move with the streaming size.
 */
export const ISLAND_PLACEMENT_GRID_SIZE = 20;
export const ISLAND_SPAWN = { x: -4, y: 0.92, z: 5 } as const;
export const ISLAND_BOUNDS = EAST_WORLD_EXTENT;
export const BRIDGES = [
  { id: 'west', from: { x: -400, z: 113 }, to: { x: -455, z: 113 }, halfWidth: 12 },
  { id: 'east', from: { x: 400, z: -142 }, to: { x: EAST_ISLAND.west, z: -142 }, halfWidth: 12 },
] as const;
export const HARBOR = {
  mouthWest: 286, innerWest: 296, innerEast: 319, mouthEast: 333,
  depth: 32, inspectionSpawn: { x: 307, y: 0.92, z: -198 },
} as const;
export const DOCK = {
  west: 310.5, east: 316.5, headWest: 307.5, headEast: 319.5,
  tip: -238.5, shoulder: -233.2, center: 313.5,
} as const;
export const TOWN = { west: 175, east: 347 } as const;

type Section = readonly [x: number, spine: number, bay: number, ocean: number, beach: number];
// Bay edge and ocean edge are world Z, not offsets. The south-west tail tapers;
// the north-east town opens out. The harbor is cut into its north-facing shore below.
export const ISLAND_SECTIONS: readonly Section[] = [
  [-400,113,94,132,5], [-369,106,65,161,10], [-318,97,26,166,19],
  [-252,83,4,162,28], [-179,62,-25,159,29], [-106,35,-64,135,31],
  [-46,14,-99,120,28], [0,0,-117,110,24], [56,-19,-144,78,15],
  [108,-39,-169,42,6], [145,-63,-202,22,4], [173,-82,-226,16,4],
  [198,-98,-243,29,6], [238,-114,-250,49,9], [282,-122,-254,34,12],
  [326,-129,-247,0,9], [361,-137,-211,-60,5], [400,-142,-165,-120,4],
];

const palette = {
  pasture: '#acba74', meadow: '#83a76f', land: '#93b177', beach: '#f0d4a0', wetSand: '#cdae81', shelf: '#41aea9',
  shallows: '#68cfc0', ripple: '#79d4c6', harborRipple: '#439eaa', road: '#525c62',
  timber: '#b98653', timberSeam: '#986742', rail: '#653f2d', railTop: '#a46c45',
  approach: '#c4bbac', local: '#646971', dirt: '#b99568', gravel: '#b8ab90', sidewalk: '#cbc2ae', curb: '#8f8878', shoulder: '#8b9090', median: '#5c8b58', line: '#fff4dc', wornLine: '#a79f8d', wornEdge: '#8e8c82',
  drainFrame: '#636b6a', drainSlot: '#484f4f',
  bridge: '#b5c3c0', harborWater: '#287f8f', quay: '#b0b3a5', promenade: '#e0aa7e', promenadeEdge: '#2e7f86', leaf: '#397456', lightLeaf: '#78a35c', bay: '#79ae80',
} as const;
type Shade = keyof typeof palette;
type Surface = { polygon: readonly Point[]; shade: Shade; y: number | ((point: Point) => number); ground?: true;
  /** Local slab coordinates [along metres, across 0..1] for sidewalks. */
  frame?: (point: Point) => readonly [number, number] };
type Barrier = readonly [Point, Point];
export interface IslandMesh {
  readonly positions: Float32Array;
  readonly colors: Float32Array;
  readonly finish?: Float32Array;
  readonly frame?: Float32Array;
  readonly fallbacks?: readonly { readonly id: string; readonly positions: Float32Array; readonly colors: Float32Array; readonly finish?: Float32Array }[];
  readonly lighthouse?: true;
  readonly airport?: true;
  readonly skylineUpper?: readonly { readonly id:string; readonly positions: Float32Array; readonly colors: Float32Array; readonly finish: Float32Array }[];
  readonly fuelCanopy?: { readonly positions: Float32Array; readonly colors: Float32Array };
  readonly parkedColliders?: readonly { readonly id: string; readonly shape: NonNullable<IslandMesh['collider']> }[];
  readonly vehicleBarrier?: { readonly vertices: Float32Array; readonly indices: Uint32Array };
  readonly collider: { readonly vertices: Float32Array; readonly indices: Uint32Array } | null;
}

const QUAY_WIDTH = 3.8;
export const SIDEWALK_WIDTH = 1.65;
/** F093: arcade curb, doubled from 7 cm to 14 cm on owner feedback
 * (2026-12-17). Sidewalks sit this far above the carriageway; the wheel
 * model samples it analytically instead of a Rapier wall, so a slow car
 * can still mount it and NPC traffic paths stay untouched. Dropped
 * sections at crossings, driveways and parking pads stay at grade. */
export const CURB_HEIGHT = .14;
/** Visual pavement top; the physics ground datum stays y=0 and wheels
 * sample CURB_HEIGHT analytically, so figures add the curb lift on top
 * of their at-grade capsule instead of a Rapier sidewalk wall. */
export const PAVEMENT_Y = .032;
export const SIDEWALK_TOP_Y = PAVEMENT_Y + CURB_HEIGHT;
/** Feet height on pavement: .032 on the carriageway, .172 on a sidewalk. */
export function footHeightAt(point: Point): number {
  return PAVEMENT_Y + curbHeightAt(point);
}
/** One fixed step of a figure stepping up/down a curb (no popping). */
export function approachCurbLift(current: number, target: number, dt: number): number {
  const maxDelta = 1.75 * dt;
  return current + Math.max(-maxDelta, Math.min(maxDelta, target - current));
}
const p = (x: number, z: number): Point => ({ x, z });
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ordered = (a: Point, b: Point, c: Point, d: Point) => [a,b,c,d];
type Knot = readonly [x: number, value: number];
/** Shape-preserving Hermite interpolation: flat endpoint tangents and no overshoot. */
function smoothProfile(knots: readonly Knot[]): (x: number) => number {
  const slopes = knots.slice(1).map(([x, value], i) => (value - knots[i]![1]) / (x - knots[i]![0]));
  const tangents = knots.map((_, i) => {
    const before = slopes[i - 1] ?? 0, after = slopes[i] ?? 0;
    return before * after > 0 ? 2 * before * after / (before + after) : 0;
  });
  return x => {
    if (x <= knots[0]![0]) return knots[0]![1];
    if (x >= knots.at(-1)![0]) return knots.at(-1)![1];
    const i = knots.findIndex(knot => knot[0] >= x) - 1;
    const [xa, a] = knots[i]!, [xb, b] = knots[i + 1]!;
    const span = xb - xa, t = (x - xa) / span;
    const blend = t * t * (3 - 2 * t);
    return lerp(a, b, blend) + span * t * (1 - t) *
      ((1 - t) * tangents[i]! - t * tangents[i + 1]!);
  };
}
const boulevardCenter = smoothProfile(ISLAND_SECTIONS.map(([x, z]) => [x, z]));

function harborInset(x: number): number {
  const { mouthWest, innerWest, innerEast, mouthEast, depth } = HARBOR;
  if (x <= mouthWest || x >= mouthEast) return 0;
  if (x < innerWest) return depth * (x - mouthWest) / (innerWest - mouthWest);
  if (x > innerEast) return depth * (mouthEast - x) / (mouthEast - innerEast);
  return depth;
}

export function sampleIsland(x: number) {
  const x1 = Math.min(400, Math.max(-400, x));
  const i = ISLAND_SECTIONS.findIndex((s, j) => j > 0 && s[0] >= x1);
  const a = ISLAND_SECTIONS[i - 1]!, b = ISLAND_SECTIONS[i]!;
  const t = (x1 - a[0]) / (b[0] - a[0]);
  const uncutBay = lerp(a[2],b[2],t);
  return { spine: boulevardCenter(x1), bay: uncutBay + harborInset(x1), uncutBay,
    ocean: lerp(a[3],b[3],t), beach: lerp(a[4],b[4],t) };
}
const sectionEdges = [...ISLAND_SECTIONS.map(s => s[0]), HARBOR.mouthWest, HARBOR.innerWest,
  HARBOR.innerEast, HARBOR.mouthEast, ...EAST_SHORE.map(([x]) => x)].sort((a,b) => a - b);
const breaks = (lo: number, hi: number) => [lo, ...sectionEdges.filter(x => x > lo && x < hi), hi];
const surfaces: Surface[] = [];
const barriers: Barrier[] = [];
const vehicleBarriers: (Barrier | readonly [Point, Point, number, number])[] = [];
function strip(lo: number, hi: number, start: (x: number) => number, end: (x: number) => number,
  shade: Shade, y: number, ground?: true, curved = false,
  frame?: Surface['frame']): void {
  if (hi <= lo) return;
  const xs = breaks(lo,hi);
  if (curved) {
    // All road paint samples share a fixed 2 m world lattice before tile clipping.
    for (let x = (Math.floor(lo / 2) + 1) * 2; x < hi; x += 2) if (!xs.includes(x)) xs.push(x);
    xs.sort((a, b) => a - b);
  }
  for (let i=1;i<xs.length;i++) {
    const a=xs[i-1]!, b=xs[i]!;
    surfaces.push({ polygon: ordered(p(a,start(a)),p(b,start(b)),p(b,end(b)),p(a,end(a))), shade,y, ...(ground ? {ground} : {}), ...(frame ? {frame} : {}) });
  }
}
function rect(x1: number, x2: number, z1: number, z2: number, shade: Shade, y: number, ground?: true,
  frame?: Surface['frame']): void {
  surfaces.push({ polygon: ordered(p(x1,z1),p(x2,z1),p(x2,z2),p(x1,z2)),shade,y,...(ground ? {ground} : {}),
    ...(frame ? {frame} : {}) });
}
const bay = (x: number) => sampleIsland(x).bay;
const ocean = (x: number) => sampleIsland(x).ocean;
const spine = (x: number) => sampleIsland(x).spine;
const offset = (center: (x: number) => number, d: number) => (x: number) => center(x) + d;

export const BOULEVARD_HALF_WIDTH = 11;
export const BOULEVARD_GUTTERS = { west: [-385, 385], east: [EAST_ISLAND.west, EAST_ISLAND.roadEnd] } as const;
const boulevardKnots = [...new Set([...breaks(-400,400),
  ...Array.from({ length: 399 }, (_, index) => -398 + index * 2)])].sort((a,b) => a-b)
  .map(x => [x, spine(x)] as const);
const eastBoulevardKnots = breaks(EAST_ISLAND.west, EAST_ISLAND.roadEnd)
  .map(x => [x, eastRoadCenter(x)] as const);

/** The drawn boulevard ribbon, not the higher-resolution traffic spline. */
export function boulevardGutterCenter(x: number): number {
  const knots = x < 480 ? boulevardKnots : eastBoulevardKnots;
  if (x <= knots[0]![0]) return knots[0]![1];
  if (x >= knots.at(-1)![0]) return knots.at(-1)![1];
  let low = 0, high = knots.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >>> 1;
    if (knots[mid]![0] > x) high = mid;
    else low = mid;
  }
  const [a, u] = knots[low]!, [b, v] = knots[high]!;
  return lerp(u, v, (x - a) / (b - a));
}

strip(-400,400,bay,ocean,'land',0,true);
strip(-400,400,(x)=>ocean(x)-sampleIsland(x).beach,ocean,'beach',0.009);
strip(-400,400,offset(ocean,-1.7),ocean,'wetSand',0.012);
strip(-400,400,offset(bay,-14),bay,'shelf',-0.15);
strip(-400,400,ocean,offset(ocean,19),'shelf',-0.15);
strip(-400,400,offset(bay,-6),bay,'shallows',-0.13);
strip(-400,400,ocean,offset(ocean,7),'shallows',-0.13);
for (let x = -377; x < 384; x += 13 + Math.floor(4 * (1 + Math.sin(x)))) {
  const offsetFromBeach = 1.8 + 4 * (0.5 + 0.5 * Math.sin(x * 0.31));
  const crest = offset(ocean, offsetFromBeach);
  strip(x, x + 3 + 5 * (0.5 + 0.5 * Math.cos(x)), crest, offset(crest, 0.19), 'ripple', -0.115);
}

strip(-210,269,offset(bay,2),(x)=>lerp(bay(x),spine(x),0.18),'bay',0.011);
strip(HARBOR.mouthWest,HARBOR.mouthEast,
  x => sampleIsland(x).uncutBay - 3, bay,'harborWater',-0.09);
strip(HARBOR.mouthWest,HARBOR.mouthEast,bay,offset(bay,QUAY_WIDTH),'quay',0.035);
const { west: dockWest, east: dockEast, headWest, headEast, tip, shoulder } = DOCK;
// Natural coast permits swimming. The built quay and dock retain their rails;
// separate shoreline collision continues to contain vehicles through tile seams.
const shoreEdges = [...sectionEdges.filter(x => x <= 400), HARBOR.mouthWest, HARBOR.mouthEast, dockWest, dockEast].sort((a,b) => a - b);
for (let i = 1; i < shoreEdges.length; i++) {
  const a = shoreEdges[i - 1]!, b = shoreEdges[i]!;
  vehicleBarriers.push([p(a,ocean(a)),p(b,ocean(b))]);
  // F042 opens natural coast for characters; retain vehicle containment and built rails.
  if (a >= HARBOR.mouthWest && b <= HARBOR.mouthEast && (a !== dockWest || b !== dockEast)) {
    barriers.push([p(a,bay(a)),p(b,bay(b))]);
  } else if (a !== dockWest || b !== dockEast) vehicleBarriers.push([p(a,bay(a)),p(b,bay(b))]);
}
strip(dockWest, dockEast, () => shoulder, bay, 'timber', .058, true);
rect(headWest, headEast, tip, shoulder, 'timber', .058, true);
for (let z = tip + .36; z < shoulder; z += .44) rect(headWest, headEast, z, z + .025, 'timberSeam', .064);
for (let z = shoulder + .38; z < Math.min(bay(dockWest), bay(dockEast)); z += .44) {
  rect(dockWest, dockEast, z, z + .025, 'timberSeam', .064);
}
for (const [x, z, length] of [[298,-244,4.2],[299,-228,3.8],[307,-246,5.3],
  [319,-242,4.2],[322,-232,4.2],[297,-236,3.3],[320,-225,3.1]] as const) {
  rect(x, x + length, z, z + .16, 'harborRipple', -.078);
}
const charter = CHARTER_PIER;
rect(charter.west, charter.east, charter.north, charter.south, 'timber', .058, true);
rect(charter.fingerWest, charter.east, charter.tip, charter.north, 'timber', .058, true);
for (let z = charter.tip + .36; z < charter.north - .02; z += .44)
  rect(charter.fingerWest, charter.east, z, z + .025, 'timberSeam', .064);
for (let z = charter.north + .36; z < charter.south - .02; z += .44)
  rect(charter.west, charter.east, z, z + .025, 'timberSeam', .064);
const dockEdges: readonly Barrier[] = [
  [p(dockWest,bay(dockWest)),p(dockWest,shoulder)],
  [p(dockWest,shoulder),p(headWest,shoulder)],
  [p(headWest,shoulder),p(headWest,tip)],
  [p(headWest,tip),p(headEast,tip)],
  [p(headEast,tip),p(headEast,shoulder)],
  [p(headEast,shoulder),p(dockEast,shoulder)],
  [p(dockEast,shoulder),p(dockEast,charter.north)],
  [p(dockEast,charter.south),p(dockEast,bay(dockEast))],
  [p(charter.west,charter.south),p(charter.east,charter.south)],
  [p(charter.east,charter.south),p(charter.east,charter.tip)],
  [p(charter.east,charter.tip),p(charter.fingerWest,charter.tip)],
  [p(charter.fingerWest,charter.tip),p(charter.fingerWest,charter.north)],
  [p(charter.fingerWest,charter.north),p(charter.west,charter.north)],
];
barriers.push(...dockEdges);
export const DOCK_SPAWN = { x: DOCK.center, y: ISLAND_SPAWN.y, z: bay(DOCK.center) + 1.6 };

// The original west cap stays in place. The east deck meets the new
// land at the same grade, without the temporary end wall or landing pad.
for (const bridge of BRIDGES) {
  const { from, to, halfWidth: w } = bridge;
  const west = Math.min(from.x,to.x), east = Math.max(from.x,to.x);
  const cap = to.x - 10;
  if (bridge.id === 'west') rect(cap,to.x,to.z-17,to.z+17,'land',0,true);
  rect(west,east,to.z-w,to.z+w,'bridge',0,true);
  rect(bridge.id === 'west' ? cap : west,east,to.z-11,to.z+11,'road',0.038);
  rect(west,east,to.z-w,to.z-w+0.65,'bridge',0.16);
  rect(west,east,to.z+w-0.65,to.z+w,'bridge',0.16);
  const edgeMark = (z: number) => rect(west,east,z-0.1,z+0.1,'line',0.054);
  if (bridge.id === 'west') [-9,-3.3,0,3.3,9].forEach(d => edgeMark(to.z+d));
  else {
    [-9,-.22,.22,9].forEach(d => edgeMark(to.z+d));
    for (let x=west+1; x+3.4<east; x+=9) for (const d of [-4.85,4.85])
      rect(x,x+3.4,to.z+d-.09,to.z+d+.09,'line',.054);
  }
  barriers.push(
    [p(from.x,bay(from.x)),p(from.x,from.z-w)], [p(from.x,from.z+w),p(from.x,ocean(from.x))],
    [p(west,to.z-w),p(east,to.z-w)], [p(west,to.z+w),p(east,to.z+w)]);
  if (bridge.id === 'west') {
    barriers.push(
      [p(to.x,to.z-17),p(to.x,to.z-w)], [p(to.x,to.z+w),p(to.x,to.z+17)],
      [p(to.x,to.z-17),p(cap,to.z-17)], [p(to.x,to.z+17),p(cap,to.z+17)],
      [p(cap,to.z-17),p(cap,to.z+17)]);
    rect(cap-0.24,cap+0.24,to.z-12,to.z+12,'bridge',0.16);
  }
}
{
  const { west, east, roadEnd } = EAST_ISLAND;
  const n = eastNorthShore, s = eastSouthShore;
  strip(west,east,n,s,'land',0,true);
  strip(west,east,n,offset(n,4),'beach',.009);
  strip(west,east,offset(s,-9),s,'beach',.009);
  strip(west,east,n,offset(n,1.3),'wetSand',.012);
  strip(west,east,offset(s,-1.7),s,'wetSand',.012);
  strip(west,east,offset(n,-20),n,'shelf',-.15);
  strip(west,east,s,offset(s,20),'shelf',-.15);
  strip(west,east,offset(n,-7),n,'shallows',-.13);
  strip(west,east,s,offset(s,8),'shallows',-.13);
  for (let i=1; i<EAST_SHORE.length; i++) {
    const [xa, na, sa] = EAST_SHORE[i-1]!, [xb, nb, sb] = EAST_SHORE[i]!;
    vehicleBarriers.push([p(xa,na),p(xb,nb)],[p(xa,sa),p(xb,sb)]);
  }
  const z = eastRoadCenter(west);
  vehicleBarriers.push([p(west,n(west)),p(west,z-12)],[p(west,z+12),p(west,s(west))],
    [p(east,n(east)),p(east,s(east))]);
  // The straight causeway opens into a curving four-lane spine, with
  // a paved turnaround while the far-end district is still undeveloped.
  const at = (d: number) => offset(eastRoadCenter,d);
  strip(west,roadEnd,at(-BOULEVARD_HALF_WIDTH),at(BOULEVARD_HALF_WIDTH),'road',.038,undefined,true);
  const chain = [west,...RURAL_ROADS.crossings,...DOWNTOWN.crossStreets,roadEnd];
  const downtownGap = (x: number) => DOWNTOWN.crossStreets.some(v => v===x) ? 8.3 : 0;
  const edgeRuns = [west,...DOWNTOWN.crossStreets,roadEnd];
  for(let i=1;i<edgeRuns.length;i++){
    const a=edgeRuns[i-1]!,b=edgeRuns[i]!;
    for(const d of [-9,9]) strip(a+downtownGap(a),b-downtownGap(b),at(d-.1),at(d+.1),'line',.054,undefined,true);
  }
  for (let i=1;i<chain.length;i++) {
    const lo=chain[i-1]!+(i===1?0:Math.max(6,downtownGap(chain[i-1]!))), hi=chain[i]!-(i===chain.length-1?0:Math.max(6,downtownGap(chain[i]!)));
    for (let x=lo; x+3.4<hi; x+=9) for (const d of [-4.85,4.85])
      strip(x,x+3.4,at(d-.09),at(d+.09),'line',.054,undefined,true);
    strip(lo,hi,at(-.11),at(.11),'line',.054,undefined,true);
  }
  const turn = Array.from({length:24},(_,i) => {
    const a=2*Math.PI*i/24;
    return p(roadEnd+Math.cos(a)*12,eastRoadCenter(roadEnd)+Math.sin(a)*12);
  });
  surfaces.push({ polygon:turn, shade:'road', y:.039 });
}

// Different, authored station spacings keep the side roads from cloning the boulevard.
const northFraction = smoothProfile([[-350,.55],[-302,.48],[-249,.60],[-179,.50],[-113,.43],
  [-54,.56],[19,.49],[75,.57],[133,.47],[195,.49],[242,.46],[284,.53],[332,.47],[368,.54]]);
const southFraction = smoothProfile([[-350,.54],[-299,.63],[-220,.49],[-154,.57],[-82,.48],
  [-16,.58],[46,.50],[127,.59],[181,.48],[242,.47],[286,.55],[335,.50],[368,.58]]);
const outerNorthFraction = smoothProfile([[175,.76],[215,.72],[261,.77],[302,.67],[320,.68],[347,.77]]);
const outerSouthFraction = smoothProfile([[175,.73],[207,.79],[242,.72],[288,.81],[347,.79]]);
// Use the underlying coast, not the harbor cut, to keep a continuous inland approach.
const northRoad = (x: number) => lerp(spine(x), sampleIsland(x).uncutBay, northFraction(x));
const southRoad = (x: number) => lerp(spine(x), ocean(x), southFraction(x));
const outerNorth = (x: number) => lerp(spine(x), sampleIsland(x).uncutBay, outerNorthFraction(x));
const outerSouth = (x: number) => lerp(spine(x), ocean(x), outerSouthFraction(x));
export function sampleLocalRoads(x: number): readonly number[] {
  if (x >= DOWNTOWN.west && x <= DOWNTOWN.east) return DOWNTOWN.avenues.map(a=>a.z);
  if (x >= EAST_ISLAND.west) return x >= RURAL_ROADS.start && x <= RURAL_ROADS.end
    ? [ruralRoadCenter(x,-1),ruralRoadCenter(x,1)] : [];
  return x >= TOWN.west && x <= TOWN.east
    ? [outerNorth(x), northRoad(x), southRoad(x), outerSouth(x)]
    : [northRoad(x), southRoad(x)];
}

type StreetEnd = readonly [x: number, road: (x: number) => number];
const endPoint = ([x, road]: StreetEnd) => p(x, road(x));
interface Junction { readonly x: number; readonly skew: number; readonly north: StreetEnd; readonly south: StreetEnd }
const crossings: readonly Junction[] = [
  { x:-334, skew: .13, north:[-343,northRoad], south:[-321,southRoad] },
  { x:-261, skew:-.16, north:[-251,northRoad], south:[-273,southRoad] },
  { x:-136, skew: .23, north:[-157,northRoad], south:[-115,southRoad] },
  { x:-63,  skew:-.19, north:[-51,northRoad],  south:[-84,southRoad] },
  { x: 27,  skew: .17, north:[5,northRoad],    south:[45,southRoad] },
  { x: 123, skew:-.17, north:[139,northRoad],  south:[108,southRoad] },
  { x: 218, skew: .14, north:[203,outerNorth], south:[232,southRoad] },
  { x: 301, skew:-.19, north:[307,northRoad],  south:[280,outerSouth] },
];
export const JUNCTIONS = crossings.map(junction => junction.x);
const opening = 6;
const isJunction = (x: number, tolerance = 0) => JUNCTIONS.some(at => Math.abs(at-x)<opening+tolerance);

function cubic(a: Point, b: Point, c: Point, d: Point, count = 14): Point[] {
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count, u = 1 - t;
    const component = (axis: keyof Point) => u*u*u*a[axis] + 3*u*u*t*b[axis] + 3*u*t*t*c[axis] + t*t*t*d[axis];
    return p(component('x'), component('z'));
  });
}

/** A continuous stroke sampled from one centerline, then clipped by the common tile builder.
 * The half width may vary along the stroke so junction mouths can flare
 * into a corner radius instead of ending in a blunt wedge. */
function localRibbon(points: readonly Point[], halfWidth: number | ((point: Point) => number),
  y: number, shade: Shade = 'local', frameBand?: readonly [number, number]): void {
  // Slab frame from the nearest path segment: arc length along the
  // walk, across normalised over the sidewalk band [inner, outer].
  let frame: Surface['frame'];
  if (frameBand) {
    const cumulative = [0];
    for (let i = 1; i < points.length; i++)
      cumulative.push(cumulative[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x,
        points[i]!.z - points[i - 1]!.z));
    frame = point => {
      let best = Infinity, along = 0, across = 0;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1]!, b = points[i]!;
        const dx = b.x - a.x, dz = b.z - a.z, span2 = dx * dx + dz * dz;
        const t = span2 === 0 ? 0 : Math.max(0, Math.min(1,
          ((point.x - a.x) * dx + (point.z - a.z) * dz) / span2));
        const near = p(a.x + dx * t, a.z + dz * t);
        const distance = Math.hypot(point.x - near.x, point.z - near.z);
        if (distance < best) {
          best = distance;
          along = cumulative[i - 1]! + Math.sqrt(span2) * t;
          across = Math.max(0, Math.min(1,
            (distance - frameBand[0]) / (frameBand[1] - frameBand[0])));
        }
      }
      return [along, across];
    };
  }
  const corners = points.map((center, i) => {
    const back = points[Math.max(0, i - 1)]!, front = points[Math.min(points.length - 1, i + 1)]!;
    const length = Math.hypot(front.x - back.x, front.z - back.z);
    const width = typeof halfWidth === 'number' ? halfWidth : halfWidth(center);
    const dx = (front.z - back.z) * width / length, dz = (back.x - front.x) * width / length;
    return [p(center.x + dx, center.z + dz), p(center.x - dx, center.z - dz)] as const;
  });
  for (let i = 1; i < corners.length; i++) {
    const a = corners[i - 1]!, b = corners[i]!;
    surfaces.push({ polygon: ordered(a[0], b[0], b[1], a[1]), shade, y, ...(frame ? {frame} : {}) });
  }
}
function linkPath(from: StreetEnd, to: StreetEnd, bend: number): readonly Point[] {
  const a = endPoint(from), d = endPoint(to);
  return cubic(a, p(a.x + bend, lerp(a.z, d.z, .34)),
    p(d.x - bend * .45, lerp(a.z, d.z, .68)), d);
}
/** Extra half width near a path end, so the sidewalk wraps the corner
 * into the through street instead of leaving a grass wedge. */
const endFlare = (path: readonly Point[], extra: number) => (point: Point) => {
  const near = Math.min(
    Math.hypot(point.x - path[0]!.x, point.z - path[0]!.z),
    Math.hypot(point.x - path.at(-1)!.x, point.z - path.at(-1)!.z));
  return extra * Math.exp(-((near / 4.5) ** 2));
};
/** Round pad where a side street turns into a through street. At the
 * town-edge links the outer road ends exactly at the connector, so the
 * two ribbons met in a stepped notch: the carriageway corner was cut
 * off and the sidewalk ended in a grass wedge. The pad wraps asphalt
 * and sidewalk around the turn; at plain T ends it rounds the mouth. */
function cornerPad(center: Point, radius: number): void {
  const disc = (r: number) => Array.from({ length: 20 }, (_, i) => {
    const angle = i * 2 * Math.PI / 20;
    return p(center.x + Math.cos(angle) * r, center.z + Math.sin(angle) * r);
  });
  surfaces.push({ polygon: disc(radius + SIDEWALK_WIDTH), shade: 'sidewalk', y: .020,
    // Radial slabs around the pad: arc length around, across the ring.
    frame: point => [Math.atan2(point.z - center.z, point.x - center.x) * radius,
      Math.max(0, Math.min(1,
        (Math.hypot(point.x - center.x, point.z - center.z) - radius) / SIDEWALK_WIDTH))] });
  surfaces.push({ polygon: disc(radius), shade: 'local', y: .029 });
}
function connectStreets(from: StreetEnd, to: StreetEnd, bend: number): void {
  const path = linkPath(from, to, bend);
  const flare = endFlare(path, 1.35);
  localRibbon(path, point => 2.45 + SIDEWALK_WIDTH + flare(point), .020, 'sidewalk', [2.45, 2.45 + SIDEWALK_WIDTH]);
  const asphaltFlare = endFlare(path, .8);
  localRibbon(path, point => 2.45 + asphaltFlare(point), .029);
  cornerPad(path[0]!, 3.15);
  cornerPad(path.at(-1)!, 3.15);
}
const localLinks: readonly [StreetEnd, StreetEnd, number][] = [
  [[175,outerNorth],[165,northRoad],4],
  [[184,outerSouth],[193,southRoad],-3],
  [[244,outerNorth],[253,northRoad],-5],
  [[258,outerSouth],[241,southRoad],4],
  [[288,outerNorth],[300,northRoad],6],
  [[347,outerNorth],[358,northRoad],2],
  [[347,outerSouth],[356,southRoad],3],
];
const courtPaths:Point[][]=[];
export function originalCourtPaths():readonly (readonly Point[])[]{return courtPaths;}
function court(from: StreetEnd, end: Point, bend: number, radius = 6.2): void {
  const a = endPoint(from);
  const path=cubic(a, p(a.x + bend, lerp(a.z, end.z, .20)),p(end.x - bend, lerp(a.z, end.z, .72)), end);
  courtPaths.push(path);
  localRibbon(path, 2.1, .023, 'dirt');
  // Dirt turning circle wide enough for a car to loop without
  // reversing onto the grass (was a 3.9 m pad).
  const polygon = Array.from({ length: 20 }, (_, i) => {
    const angle = i * 2 * Math.PI / 20;
    return p(end.x + Math.cos(angle) * radius, end.z + Math.sin(angle) * radius);
  });
  surfaces.push({ polygon, shade: 'dirt', y: .0235 });
}

// Worn side-street paint: faded centre dashes and edge lines with
// deterministic gaps, on every local road (west, outer, rural,
// downtown avenues/cross streets and the connectors between them).
// Boulevard paint stays bright. Junction mouths, crossing aprons and
// road ends stay unpainted via each caller's skip predicate.
export const WORN_PAINT = { center: palette.wornLine, edge: palette.wornEdge, y: .046 } as const;
const wornHash = (seed: number, index: number) => {
  let bits = Math.imul(seed + 101, 374761393) ^ Math.imul(index + 57, 668265263);
  bits = Math.imul(bits ^ (bits >>> 13), 1274126177);
  return ((bits ^ (bits >>> 16)) >>> 0) / 0x100000000;
};
/** [centre, left edge, right edge] paint present at an arc length. */
export function wornPaintPattern(arc: number, seed: number): readonly [boolean, boolean, boolean] {
  const dashIndex = Math.floor(arc / 7);
  const centre = wornHash(seed, dashIndex) >= .18
    && arc % 7 < 1.6 + 1.9 * wornHash(seed + 7, dashIndex);
  const edge = (side: number) => {
    const index = Math.floor(arc / 11);
    const hash = wornHash(seed + side * 31, index);
    return hash >= .08 && arc % 11 < 11 - (1.2 + 3.2 * hash);
  };
  return [centre, edge(1), edge(2)];
}
function wornPaintPath(path: readonly Point[], halfWidth: number, seed: number,
  skip: (point: Point, arc: number, length: number) => boolean): void {
  // Densify to .5 m samples so gaps and junction skips cut cleanly.
  const samples: { point: Point; arc: number; dx: number; dz: number }[] = [];
  let length = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!, b = path[i]!;
    const span = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(span / .5));
    for (let n = i === 1 ? 0 : 1; n <= steps; n++) {
      const t = n / steps;
      samples.push({ point: p(lerp(a.x, b.x, t), lerp(a.z, b.z, t)),
        arc: length + span * t, dx: (b.x - a.x) / span, dz: (b.z - a.z) / span });
    }
    length += span;
  }
  const runs: Point[][] = [[], [], []];
  const flush = (kind: number) => {
    if (runs[kind]!.length > 1)
      localRibbon(runs[kind]!, kind === 0 ? .055 : .045, WORN_PAINT.y,
        kind === 0 ? 'wornLine' : 'wornEdge');
    runs[kind] = [];
  };
  for (const sample of samples) {
    const on = wornPaintPattern(sample.arc, seed);
    for (let kind = 0; kind < 3; kind++) {
      if (!on[kind] || skip(sample.point, sample.arc, length)) { flush(kind); continue; }
      const offset = kind === 0 ? 0 : (kind === 1 ? -1 : 1) * (halfWidth - .3);
      runs[kind]!.push(p(sample.point.x - sample.dz * offset,
        sample.point.z + sample.dx * offset));
    }
  }
  for (let kind = 0; kind < 3; kind++) flush(kind);
}
const wornPaintRoad = (lo: number, hi: number, center: (x: number) => number,
  halfWidth: number, seed: number, junctions: readonly number[]) => {
  const path = Array.from({ length: Math.ceil((hi - lo) / 2) + 1 }, (_, i) => {
    const x = Math.min(hi, lo + i * 2);
    return p(x, center(x));
  });
  wornPaintPath(path, halfWidth, seed, (point, arc, length) =>
    arc < 3.5 || arc > length - 3.5
    || junctions.some(at => Math.abs(at - point.x) < 7.5));
};

// Paved crossings and building approaches mask the raised walkways where
// they meet, which drops the F093 curb at junctions and driveways. The
// walking collision height stays at grade; only wheels sample the curb.
type WalkStrip = { lo: number; hi: number; a: (x: number) => number; b: (x: number) => number };
const pedestrianWalks: WalkStrip[] = [];
const downtownWalks: WalkStrip[] = [];
const transverseWalks: Point[][] = [];
/** Pedestrian centers from exactly the authored longitudinal sidewalk strips. */
export function samplePedestrianWalks() {
  return [...[...pedestrianWalks,...downtownWalks].map(({lo,hi,a,b}) => Array.from({length:Math.round((hi-lo)*2)+1},(_,i) => {
    const x=lo+i*.5;
    return {x,z:(a(x)+b(x))*.5};
  })), ...transverseWalks];
}

function streetWalks(lo: number, hi: number, center: (x: number) => number, halfWidth: number, width: (x: number) => number = () => SIDEWALK_WIDTH, walks = pedestrianWalks): void {
  // Arc length along the (possibly curved) centreline, sampled on the
  // same 2 m lattice as the strip, so slab joints stay perpendicular
  // to the walk and evenly spaced through curves.
  const arcTable: [number, number][] = [[lo, 0]];
  for (let x = lo + 2; x < hi + 2; x += 2) {
    const at = Math.min(hi, x), [px, arc] = arcTable.at(-1)!;
    arcTable.push([at, arc + Math.hypot(at - px, center(at) - center(px))]);
    if (at >= hi) break;
  }
  const arcAt = (x: number) => {
    if (x <= lo) return x - lo;
    if (x >= hi) return arcTable.at(-1)![1] + x - hi;
    const i = arcTable.findIndex(([at]) => at >= x);
    const [ax, arc] = arcTable[i - 1]!, [bx, next] = arcTable[i]!;
    return arc + (next - arc) * (x - ax) / (bx - ax);
  };
  for (const side of [-1, 1]) {
    const edge = offset(center, side * halfWidth);
    const outer = (x: number) => edge(x) + side*width(x);
    if (center === outerNorth && side === -1) {
      // Share the concrete at the inlet: the north sidewalk ends at the quay,
      // not beyond the shoreline. The quay itself supplies the missing width.
      const quayEdge = offset(bay, QUAY_WIDTH);
      const join = (x: number) => {
        if (x < HARBOR.mouthWest || x > HARBOR.mouthEast) return outer(x);
        const blend = Math.max(0, Math.min(1, (x - 311) / 5, (328 - x) / 6));
        return Math.min(edge(x), Math.max(quayEdge(x), lerp(outer(x), quayEdge(x), blend)));
      };
      walks.push({lo,hi,a:join,b:edge});
      strip(lo, hi, join, edge, 'sidewalk', .021, undefined, true,
        point => [arcAt(point.x), Math.max(0, Math.min(1,
          (edge(point.x) - point.z) / Math.max(.01, edge(point.x) - join(point.x))))]);
    } else {
      walks.push({lo,hi,a:outer,b:edge});
      const start = side < 0 ? outer : edge, end = side < 0 ? edge : outer;
      strip(lo, hi, start, end, 'sidewalk', .021, undefined, true,
        point => [arcAt(point.x), Math.max(0, Math.min(1,
          (point.z - start(point.x)) / Math.max(.01, end(point.x) - start(point.x))))]);
    }
  }
}

for (const center of [northRoad,southRoad]) {
  streetWalks(-350,368,center,3.2);
  strip(-350,368,offset(center,-3.2),offset(center,3.2),'local',0.024,undefined,true);
}
for (const center of [outerNorth,outerSouth]) {
  streetWalks(TOWN.west,TOWN.east,center,2.7);
  strip(TOWN.west,TOWN.east,offset(center,-2.7),offset(center,2.7),'local',0.024,undefined,true);
}
streetWalks(...BOULEVARD_GUTTERS.west,spine,BOULEVARD_HALF_WIDTH);
const pavementHeight = PAVEMENT_Y;
strip(-400,400,offset(spine,-BOULEVARD_HALF_WIDTH),offset(spine,BOULEVARD_HALF_WIDTH),'shoulder',pavementHeight,undefined,true);
strip(-400,400,offset(spine,-8.9),offset(spine,8.9),'road',0.039,undefined,true);
function crossingPath({ x, skew, north, south }: Junction): readonly Point[] {
  const center = p(x, spine(x)), a = endPoint(north), d = endPoint(south);
  const northPart = cubic(a, p(a.x + 3, lerp(a.z,center.z,.35)),
    p(x - skew*19, center.z - 19), center);
  const southPart = cubic(center, p(x + skew*19, center.z + 19),
    p(d.x - 3, lerp(center.z,d.z,.69)), d);
  return [...northPart, ...southPart.slice(1)];
}
for (const junction of crossings) {
  const path = crossingPath(junction);
  const flare = endFlare(path, 1.35);
  localRibbon(path, point => 3.05 + SIDEWALK_WIDTH + flare(point), .020, 'sidewalk', [3.05, 3.05 + SIDEWALK_WIDTH]);
  const asphaltFlare = endFlare(path, .8);
  localRibbon(path, point => 3.05 + asphaltFlare(point), .029);
  cornerPad(path[0]!, 3.3);
  cornerPad(path.at(-1)!, 3.3);
  // Junction apron: the boulevard shoulder band (y .032) and its edge
  // line used to paint straight across the crossing mouth, so the side
  // street looked cut off from the carriageway. An apron in boulevard
  // asphalt above the shoulder reconnects the mouth, flaring wider at
  // the carriageway edge to round the corner into the sidewalk.
  const centerZ = spine(junction.x);
  const apron: Point[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!, b = path[i]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.5));
    for (let n = i === 1 ? 0 : 1; n <= steps; n++) {
      const point = p(lerp(a.x, b.x, n / steps), lerp(a.z, b.z, n / steps));
      if (Math.abs(point.z - centerZ) <= 11.5) apron.push(point);
    }
  }
  localRibbon(apron, point => 3.05 + 1.2 * Math.exp(-(((Math.abs(point.z - centerZ) - 11) / 3.5) ** 2)),
    .041, 'road');
}
for (const [a,b,bend] of localLinks) connectStreets(a,b,bend);
court([-201,northRoad],p(-181,-9),-5);
court([-188,southRoad],p(-169,131),7);
court([-19,northRoad],p(-8,-75),-10);
court([69,southRoad],p(90,37),6);
// The fifth court drive was absorbed by Portside Works (F121 truck
// gate); its end is inside the yard, not a dead end any more.
court([267,northRoad],p(254,-154),8,3.9);
wornPaintRoad(-350, 368, northRoad, 3.2, 11,
  [...crossings.map(j => j.north[0]), 165, 253, 300, 358, -201, -19, 267]);
wornPaintRoad(-350, 368, southRoad, 3.2, 23,
  [...crossings.map(j => j.south[0]), 193, 241, 356, -188, 69]);
wornPaintRoad(TOWN.west, TOWN.east, outerNorth, 2.7, 37, [175, 244, 288, 347]);
wornPaintRoad(TOWN.west, TOWN.east, outerSouth, 2.7, 41, [184, 258, 347]);
for (const junction of crossings)
  wornPaintPath(crossingPath(junction), 3.05, 53 + junction.x,
    (point, arc, length) => arc < 6 || arc > length - 6
      || Math.abs(point.z - spine(point.x)) < 13.5);
localLinks.forEach(([a, b, bend], i) =>
  wornPaintPath(linkPath(a, b, bend), 2.45, 67 + i * 3,
    (_point, arc, length) => arc < 6 || arc > length - 6));
// Flush storm-drain insets on opposite shoulders, away from junctions and
// bridge decks. The frame and slots share the shoulder's exact height.
for (const side of [-1, 1]) {
  for (let x = -373 + (side === 1 ? 14 : 0); x <= 370; x += 31) {
    if (isJunction(x, 8)) continue;
    const center = side * 10.6;
    const grate = (a: number, b: number, low: number, high: number, shade: Shade) =>
      strip(x + a, x + b, offset(spine, center + low), offset(spine, center + high),
        shade, pavementHeight, undefined, true);
    grate(-.36, .36, -.17, .17, 'drainFrame');
    for (const shift of [-.24, -.12, 0, .12, .24]) {
      grate(shift - .035, shift + .035, -.118, .118, 'drainSlot');
    }
  }
}

const ruralCrossings = RURAL_ROADS.crossings.map(x => {
  const north = ruralRoadCenter(x,-1)-8, south = ruralRoadCenter(x,1)+8;
  // Densify the two legs: with only the centre point authored, the
  // ribbon cut the bend at the boulevard as one long chord.
  const legs = [p(x,north),p(x+1.5,eastRoadCenter(x)),p(x-1,south)];
  const path: Point[] = [];
  for (let i = 1; i < legs.length; i++) {
    const a = legs[i - 1]!, b = legs[i]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 4));
    for (let n = i === 1 ? 0 : 1; n <= steps; n++)
      path.push(p(lerp(a.x, b.x, n / steps), lerp(a.z, b.z, n / steps)));
  }
  return {x, path};
});
for (const side of [-1,1] as const) {
  const center = (x: number) => ruralRoadCenter(x,side);
  const {start,end,halfWidth:w} = RURAL_ROADS;
  strip(start,end,offset(center,-w),offset(center,w),'local',.028,undefined,true);
  streetWalks(start,end,center,w);
}
for (const {path} of ruralCrossings) {
  localRibbon(path,4.6,.021,'sidewalk',[3.8,4.6]);
  // Higher than the sidewalk so the analytic curb drops at the crossing.
  localRibbon(path,3.8,.044,'local');
}
for (const side of [-1, 1] as const)
  wornPaintRoad(RURAL_ROADS.start, RURAL_ROADS.end,
    x => ruralRoadCenter(x, side), RURAL_ROADS.halfWidth, side < 0 ? 71 : 83,
    [...RURAL_ROADS.crossings]);
for (const { x, path } of ruralCrossings)
  wornPaintPath(path, 3.8, 97 + x,
    (point, arc, length) => arc < 6 || arc > length - 6
      || Math.abs(point.z - eastRoadCenter(point.x)) < 13.5);
// F102 crossing paint, curb cuts and car lanes share the same dimensions.
{
  const {west,east,avenues,northEnd,southEnd,crossHalfWidth:cx,localHalfWidth:lr,sidewalkWidth:sw} = DOWNTOWN;
  streetWalks(DOWNTOWN.sidewalkStart,DOWNTOWN.sidewalkEnd,eastRoadCenter,11,downtownSidewalkWidth,downtownWalks);
  for(const {z} of avenues){
    rect(west,east,z-lr,z+lr,'local',.040);
    streetWalks(west,east,()=>z,lr,()=>sw,downtownWalks);
    wornPaintRoad(west, east, () => z, lr, 101 + Math.round(-z),
      [...DOWNTOWN.crossStreets]);
  }
  for(const x of DOWNTOWN.crossStreets){
    rect(x-cx,x+cx,northEnd,southEnd,'local',.044);
    for(const side of [-1,1]){
      const a=x+side*cx,b=x+side*(cx+sw);
      const loX = Math.min(a,b), hiX = Math.max(a,b);
      rect(loX,hiX,northEnd,southEnd,'sidewalk',.022,undefined,
        point => [point.z - northEnd, (point.x - loX) / (hiX - loX)]);
      transverseWalks.push(Array.from({length:(southEnd-northEnd)*2+1},(_,i)=>p((a+b)/2,northEnd+i*.5)));
    }
    const center=eastRoadCenter(x);
    wornPaintPath([p(x, northEnd), p(x, southEnd)], cx, 131 + x,
      (point, arc, length) => arc < 3.5 || arc > length - 3.5
        || avenues.some(a => Math.abs(a.z - point.z) < 8)
        || Math.abs(center - point.z) < 16);
    for(const [z,w] of [[center,11] as const,...avenues.map(a=>[a.z,lr] as const)]) {
      // Zebras run along each approach just inside the linked sidewalk band.
      for(const side of [-1,1]){
        const stripeX=x+side*(cx+sw*.72);
        const mid=w===11?eastRoadCenter(stripeX):z;
        for(let d=-w+.28;d+.38<w;d+=.83)
          rect(stripeX-.78,stripeX+.78,mid+d,mid+d+.38,'line',.057);
        for(const curb of [-1,1]){
          const a=mid+curb*(w-.12), b=mid+curb*(w+sw);
          rect(stripeX-.82,stripeX+.82,Math.min(a,b),Math.max(a,b),'approach',.043);
        }
        const stripeZ=z+side*(w+sw*.67);
        for(let d=-cx+.26;d+.38<cx;d+=.78)
          rect(x+d,x+d+.38,stripeZ-.75,stripeZ+.75,'line',.057);
        for(const curb of [-1,1]){
          const a=x+curb*(cx-.1), b=x+curb*(cx+sw);
          rect(Math.min(a,b),Math.max(a,b),stripeZ-.79,stripeZ+.79,'approach',.043);
        }
      }
    }
  }
  // Alternate grass tones distinguish buildable interiors from the road edges.
  for(const [i,pad] of DOWNTOWN.blocks.entries())
    rect(pad.min.x,pad.max.x,pad.min.z,pad.max.z,i%2?'meadow':'pasture',.007);
}
// Every side-street dead end gets a turning circle: 6 m asphalt disc
// with a raised sidewalk ring (cornerPad), centred 2 m past the road
// end so the loop fits inside it. Inventory (checked 2026-12-22):
// west local north/south both ends (4), rural north/south start+end
// (4) and downtown avenues west+east (8) carry ambient traffic and
// get turnaround lane plans (traffic/junctions.ts); downtown cross
// streets north+south ends (12) and the four dirt courts are geometry
// only (no ambient route reaches them). Outer north/south ends are
// not dead ends: link connectors join them to the inner roads. The
// boulevard ends keep their bridge cap / east turnaround disc.
export interface DeadEnd {
  readonly id: string;
  readonly center: Point;
  readonly radius: number;
  readonly kind: 'local' | 'rural' | 'downtown' | 'court';
  readonly approach?: string;
  readonly exit?: string;
}
const deadEnd = (id: string, center: Point, kind: DeadEnd['kind'],
  approach?: string, exit?: string): DeadEnd =>
  ({ id, center, radius: 6, kind, ...(approach ? { approach, exit: exit! } : {}) });
export const DEAD_ENDS: readonly DeadEnd[] = [
  deadEnd('north-west', p(-352, northRoad(-350)), 'local', 'north:west', 'north:east'),
  deadEnd('north-east', p(370, northRoad(368)), 'local', 'north:east', 'north:west'),
  deadEnd('south-west', p(-352, southRoad(-350)), 'local', 'south:west', 'south:east'),
  deadEnd('south-east', p(370, southRoad(368)), 'local', 'south:east', 'south:west'),
  deadEnd('rural-north-start', p(RURAL_ROADS.start - 2, ruralRoadCenter(RURAL_ROADS.start, -1)),
    'rural', 'rural-north:west', 'rural-north:east'),
  deadEnd('rural-north-end', p(RURAL_ROADS.end + 2, ruralRoadCenter(RURAL_ROADS.end, -1)),
    'rural', 'rural-north:east', 'rural-north:west'),
  deadEnd('rural-south-start', p(RURAL_ROADS.start - 2, ruralRoadCenter(RURAL_ROADS.start, 1)),
    'rural', 'rural-south:west', 'rural-south:east'),
  deadEnd('rural-south-end', p(RURAL_ROADS.end + 2, ruralRoadCenter(RURAL_ROADS.end, 1)),
    'rural', 'rural-south:east', 'rural-south:west'),
  ...DOWNTOWN.avenues.flatMap(avenue => [
    deadEnd(`${avenue.id}-west`, p(DOWNTOWN.west - 2, avenue.z), 'downtown',
      `${avenue.id}:west`, `${avenue.id}:east`),
    deadEnd(`${avenue.id}-east`, p(DOWNTOWN.east + 2, avenue.z), 'downtown',
      `${avenue.id}:east`, `${avenue.id}:west`),
  ]),
  ...DOWNTOWN.crossStreets.flatMap(x => [
    deadEnd(`downtown-cross:${x}-north`, p(x, DOWNTOWN.northEnd - 2), 'downtown'),
    deadEnd(`downtown-cross:${x}-south`, p(x, DOWNTOWN.southEnd + 2), 'downtown'),
  ]),
  ...([[-181, -9], [-169, 131], [-8, -75], [90, 37]] as const)
    .map(([x, z], i) => ({ id: `court:${i}`, center: p(x, z), radius: 6.2,
      kind: 'court' as const })),
];
for (const end of DEAD_ENDS) if (end.kind !== 'court') cornerPad(end.center, end.radius);

// Large uneven fields beyond the frontage, clear of the future prison site.
for (const [lo,hi,side] of [[679,757,1],[797,847,-1],[798,849,1],[881,952,1],[974,1017,1]] as const) {
  const verge = (x: number) => ruralRoadCenter(x,side)+side*(28+4*Math.sin(x*.021));
  const edge = (x: number) => verge(x)+side*(23+11*Math.sin(x*.015));
  strip(lo,hi,side<0?edge:verge,side<0?verge:edge,'pasture',.006,undefined,true);
}

let cursor = -400;
for (const end of [...JUNCTIONS, 400 + opening]) {
  if (cursor < end-opening) {
    strip(Math.max(-394,cursor),Math.min(394,end-opening),offset(spine,-2.4),offset(spine,2.4),'median',0.049,undefined,true);
  }
  cursor=end+opening;
}
// Edge lines stop further from a junction: the skewed mouth and its
// corner apron reach past the median opening, and a line painted
// across the mouth reads as a barrier instead of a connection.
cursor = -400;
for (const end of [...JUNCTIONS, 400 + opening + 5]) {
  if (cursor < end-opening-5) {
    for (const d of [-8.9,8.9]) strip(cursor,end-opening-5,offset(spine,d-0.10),offset(spine,d+0.10),'line',0.053,undefined,true);
  }
  cursor=end+opening+5;
}
for (let x=-396;x<396;x+=8) {
  if (isJunction(x,3)) continue;
  for (const d of [-5.65,5.65]) strip(x,x+3,offset(spine,d-0.08),offset(spine,d+0.08),'line',0.053,undefined,true);
}
for (let x=-381;x<386;x+=11) {
  if (isJunction(x,3)) continue;
  const z=spine(x)+0.48*Math.sin(x);
  // Keep the narrow median original and separate from the larger island plantings.
  for (const [dx,dz,shade] of [[0,0,'leaf'],[0.62,0.42,'lightLeaf'],[-0.66,-0.43,'leaf']] as const) {
    const cx=x+dx, cz=z+dz;
    const tip = p(cx + 0.08, cz - 0.05);
    const rim = [p(cx - 0.58, cz), p(cx - 0.23, cz - 0.48), p(cx + 0.39, cz - 0.43),
      p(cx + 0.58, cz + 0.08), p(cx + 0.29, cz + 0.48), p(cx - 0.29, cz + 0.42)];
    const height = 0.44 + 0.18 * Math.sin(x + dx);
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i]!, b = rim[(i + 1) % rim.length]!;
      const cross = (q: Point) => (b.x - a.x) * (q.z - a.z) - (b.z - a.z) * (q.x - a.x);
      surfaces.push({ polygon: [a, b, tip], shade: i < 2 ? 'lightLeaf' : shade,
        y: q => 0.068 + height * cross(q) / cross(tip) });
    }
  }
}

/** Directed authored lane centerlines; connector turns and priority are F037. */
export function getTrafficLanePaths() {
  const paths: { id: string; kind: 'boulevard' | 'local' | 'connector'; points: readonly Point[] }[] = [];
  const sample = (lo: number, hi: number, zAt: (x: number) => number) =>
    Array.from({ length: Math.ceil((hi - lo) / 2) + 1 }, (_, i) => {
      const x = Math.min(hi, lo + i * 2);
      return p(x, zAt(x));
    });
  for (const sign of [-1, 1]) {
    const direction = sign > 0 ? 'east' : 'west';
    const orient = (points: Point[]) => sign > 0 ? points : points.reverse();
    for (const lane of [0, 1]) {
      const points = sample(-455, EAST_ISLAND.roadEnd, x => {
        if (x >= EAST_ISLAND.west) return eastRoadCenter(x) + sign * (lane ? 6.15 : 1.65);
        const blend = Math.min(1, Math.max(0, (Math.abs(x) - 400) / 24));
        const smooth = blend * blend * (3 - 2 * blend);
        return spine(x) + sign * lerp(lane ? 7.275 : 4.025, lane ? 6.15 : 1.65, smooth);
      });
      paths.push({ id: `boulevard:${direction}:${lane}`, kind: 'boulevard', points: orient(points) });
    }
    for (const [id, center, lo, hi] of [
      ['north',northRoad,-350,368], ['south',southRoad,-350,368],
      ['outer-north',outerNorth,TOWN.west,TOWN.east], ['outer-south',outerSouth,TOWN.west,TOWN.east],
    ] as const) {
      paths.push({ id: `${id}:${direction}`, kind: 'local',
        points: orient(sample(lo, hi, x => center(x) + sign * 1.45)) });
    }
    function addConnector(id: string, line: readonly Point[]) {
      const shifted = line.map((q, i) => {
        const a = line[Math.max(0, i - 1)]!, b = line[Math.min(line.length - 1, i + 1)]!;
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        return p(q.x - sign * 1.2 * (b.z - a.z) / len, q.z + sign * 1.2 * (b.x - a.x) / len);
      });
      paths.push({ id: `${id}:${sign > 0 ? 'forward' : 'reverse'}`, kind: 'connector', points: orient(shifted) });
    }
    for (const side of [-1,1] as const) {
      const points=sample(RURAL_ROADS.start,RURAL_ROADS.end,x=>ruralRoadCenter(x,side)+sign*1.52);
      paths.push({ id:`rural-${side<0?'north':'south'}:${direction}`, kind:'local', points:orient(points) });
    }
    for (const {x,path} of ruralCrossings) {
      // Densify long straight pieces before junction compilation.
      const sampled=path.flatMap((q,i) => {
        if (!i) return [q];
        const a=path[i-1]!, count=Math.ceil(Math.hypot(q.x-a.x,q.z-a.z)/2);
        return Array.from({length:count},(_,j)=>p(lerp(a.x,q.x,(j+1)/count),lerp(a.z,q.z,(j+1)/count)));
      });
      addConnector(`rural-crossing:${x}`,sampled);
    }
    for(const {id,z} of DOWNTOWN.avenues)
      paths.push({id:`${id}:${direction}`,kind:'local',
        points:orient(sample(DOWNTOWN.west,DOWNTOWN.east,()=>z+sign*1.52))});
    for(const x of DOWNTOWN.crossStreets)
      addConnector(`downtown-cross:${x}`,Array.from({length:(DOWNTOWN.southEnd-DOWNTOWN.northEnd)/2+1},(_,i)=>p(x,DOWNTOWN.northEnd+2*i)));
    for (const junction of crossings) addConnector(`crossing:${junction.x}`, crossingPath(junction));
    localLinks.forEach(([a,b,bend], i) => addConnector(`link:${i}`, linkPath(a,b,bend)));
  }
  return paths;
}

function linearColor(hex: string): number[] {
  return [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
}
const colors = Object.fromEntries(Object.entries(palette).map(([id, hex]) => [id, linearColor(hex)])) as Record<Shade, number[]>;
type Axis = 'x' | 'z';
const edges = (b: Bounds): readonly [Axis,number,number][] =>
  [['x',b.min.x,1],['x',b.max.x,-1],['z',b.min.z,1],['z',b.max.z,-1]];
function intersect(a: Point,b: Point,axis: Axis,limit: number): Point {
  const other = axis==='x'?'z':'x';
  // Canonical endpoint order, so a shared edge traversed in reverse has identical arithmetic.
  if (a[axis]>b[axis]) [a,b]=[b,a];
  const value=lerp(a[other],b[other],(limit-a[axis])/(b[axis]-a[axis]));
  return axis==='x'?p(limit,value):p(value,limit);
}
function clip(input: readonly Point[],b: Bounds): readonly Point[] {
  let poly = input;
  // Do not allocate four intermediate polygons for pieces wholly inside a tile.
  if (input.every(v => v.x >= b.min.x && v.x <= b.max.x && v.z >= b.min.z && v.z <= b.max.z)) return input;
  for (const [axis,n,sign] of edges(b)) {
    const next: Point[]=[];
    for (let i=0;i<poly.length;i++) {
      const a=poly[i]!, c=poly[(i+1)%poly.length]!;
      const ia=(a[axis]-n)*sign>=0, ic=(c[axis]-n)*sign>=0;
      if (ia) next.push(a);
      if (ia!==ic) next.push(intersect(a,c,axis,n));
    }
    poly=next;
  }
  return poly;
}
function clipSegment(a: Point,b: Point,bounds: Bounds): Barrier | null {
  for (const [axis,limit,d] of edges(bounds)) {
    // A wall exactly on a seam has one owner (the tile on its positive side).
    if (d<0 && a[axis]===limit && b[axis]===limit) return null;
    const ia=(a[axis]-limit)*d>=0, ib=(b[axis]-limit)*d>=0;
    if (!ia&&!ib) return null;
    if (!ia) a=intersect(a,b,axis,limit);
    else if (!ib) b=intersect(a,b,axis,limit);
  }
  return Math.hypot(a.x-b.x,a.z-b.z)>0.0001?[a,b]:null;
}
function rangeOf(polygon: readonly Point[]): Bounds {
  return {
    min: p(Math.min(...polygon.map(v => v.x)), Math.min(...polygon.map(v => v.z))),
    max: p(Math.max(...polygon.map(v => v.x)), Math.max(...polygon.map(v => v.z))),
  };
}
const streetBounds = surfaces.filter(surface => ['road', 'shoulder', 'local', 'dirt', 'sidewalk', 'quay'].includes(surface.shade))
  .map(feature => ({ polygon: feature.polygon, range: rangeOf(feature.polygon) }));
function plotClear({ min, max }: Bounds): boolean {
  const margin = 0.6;
  const bound = { min: p(min.x - margin, min.z - margin), max: p(max.x + margin, max.z + margin) };
  if (bound.min.x < -400 || bound.max.x > 400) return false;
  for (const x of breaks(bound.min.x, bound.max.x)) {
    const { bay, ocean, beach } = sampleIsland(x);
    if (bound.min.z < bay || bound.max.z > ocean - beach) return false;
  }
  return !streetBounds.some(feature => intersects(feature.range, bound) && clip(feature.polygon, bound).length >= 3);
}
function intersects(a: Bounds, b: Bounds): boolean {
  return a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.z <= b.max.z && a.max.z >= b.min.z;
}
function boundsContainPoint(bounds: Bounds, point: Point): boolean {
  return bounds.min.x <= point.x && bounds.max.x >= point.x
    && bounds.min.z <= point.z && bounds.max.z >= point.z;
}

const originalDistrict = createDistrict((street, x, side) => {
  const [center, width] = ({
    boulevard: [spine, 11], north: [northRoad, 3.2], south: [southRoad, 3.2],
    harbor: [outerNorth, 2.7], ocean: [outerSouth, 2.7],
  } as const)[street];
  return center(x) + side * (width + SIDEWALK_WIDTH);
}, plotClear);
const ruralBuildings = ruralLotXs.map(([x,side], i) => {
  const width = 8.5 + i%3, depth = 7 + i%2;
  const frontAt = (t: number) => ruralRoadCenter(t,side) + side*(RURAL_ROADS.halfWidth+SIDEWALK_WIDTH);
  const z = frontAt(x) + side * (4.8 + depth/2);
  return { id:`east-rural-house-${i+1}`, kind:'house' as const, center:p(x,z), width, depth, side,
    style:19+i*11, bounds:{min:p(x-width/2,z-depth/2),max:p(x+width/2,z+depth/2)},
    approach:[p(x-1.25,frontAt(x-1.25)-side*.5),p(x+1.25,frontAt(x+1.25)-side*.5),
      p(x+1.25,z-side*depth*.34),p(x-1.25,z-side*depth*.34)] };
});
export const DISTRICT_BUILDINGS = [...originalDistrict,...ruralBuildings];
for (const building of DISTRICT_BUILDINGS) {
  surfaces.push({ polygon: building.approach, shade: 'approach', y: .022 });
  if (building.id === 'marina') {
    // At the office entrance, a marked crossing links the inland walk to the quay.
    for (let d = -2; d <= 2; d += 0.8) {
      strip(building.center.x - 1.5, building.center.x + 1.5,
        offset(outerNorth, d - .19), offset(outerNorth, d + .19), 'line', .034, undefined, true);
    }
  }
}

surfaces.push({ polygon: LIGHTHOUSE.path, shade: 'approach', y: .023 },
  { polygon: LIGHTHOUSE.terrace, shade: 'approach', y: .023 });
// F086 apron and taxiway connector south of the strip.
surfaces.push({ polygon: AIRPORT.apron, shade: 'approach', y: .024 },
  { polygon: AIRPORT.taxiway, shade: 'approach', y: .024 });

// The prison drive ends on the rural carriageway. Flush authored surfaces
// reuse pavement overlap masks, traction, minimap layers and plant clearance.
// F109 farm track, yard and chicken run join the authored surfaces.
for (const surface of FARM.surfaces)
  surfaces.push({ polygon: surface.polygon, shade: surface.shade, y: surface.y });
// F116 motel lot, driveway and parking court join the authored surfaces.
for (const surface of MOTEL.surfaces)
  surfaces.push({ polygon: surface.polygon, shade: surface.shade, y: surface.y });
// F117 hospital lot, driveway and forecourt join the authored surfaces.
for (const surface of HOSPITAL.surfaces)
  surfaces.push({ polygon: surface.polygon, shade: surface.shade, y: surface.y });
// F121 Portside Works yard, truck drive, aprons and rail ballast.
for (const surface of PORTSIDE.surfaces)
  surfaces.push({ polygon: surface.polygon, shade: surface.shade, y: surface.y });
// F122 wind farm service track, turbine pads and substation gravel.
for (const surface of WIND_FARM.surfaces)
  surfaces.push({ polygon: surface.polygon, shade: surface.shade, y: surface.y });
// F123 quarry track, pit floor, bench tops, sand shore and lake.
for (const surface of QUARRY.surfaces)
  surfaces.push({ polygon: surface.polygon, shade: surface.shade, y: surface.y });
// F124 coast guard track, apron, helicopter pad and pier deck.
for (const surface of COAST_GUARD.surfaces)
  surfaces.push({ polygon: surface.polygon, shade: surface.shade, y: surface.y,
    ...('ground' in surface ? { ground: surface.ground } : {}) });
barriers.push(...COAST_GUARD.rails);
// F125 village ring lane, side streets, green and approaches;
// resident walks join the transverse list like the civic square.
for (const surface of VILLAGE.surfaces)
  surfaces.push({ polygon: surface.polygon, shade: surface.shade, y: surface.y });
transverseWalks.push(...VILLAGE.walks.map(walk => [...walk]));
// F126 courthouse/police HQ plaza, yard, visitor lot and driveways.
for (const surface of COURTHOUSE.surfaces)
  surfaces.push({ polygon: surface.polygon, shade: surface.shade, y: surface.y });
// F127 Palm Ridge access track, parking apron and bay paint.
for (const surface of PALM_RIDGE.surfaces)
  surfaces.push({ polygon: surface.polygon, shade: surface.shade, y: surface.y });
// F128 reservoir access track, parking, lake, pool and channel.
for (const surface of RESERVOIR.surfaces)
  surfaces.push({ polygon: surface.polygon, shade: surface.shade, y: surface.y });
// Cars never enter the reservoir; swimmers and the moored boat do.
// The barrier ring sits on the inner crest edge at crest height.
for (let i = 0; i < 48; i++) {
  const a = i * Math.PI / 24, b = (i + 1) * Math.PI / 24;
  vehicleBarriers.push([reservoirPolar(a, .90), reservoirPolar(b, .90),
    RESERVOIR.waterY - .35, RESERVOIR.damY + 1.25]);
}
// Cars never enter the groundwater lake; swimmers walk through.
for (let i = 0; i < QUARRY.lake.length; i++) {
  const a = QUARRY.lake[i]!, b = QUARRY.lake[(i + 1) % QUARRY.lake.length]!;
  const grow = (q: Point) => p(QUARRY.lakeCenter.x + (q.x - QUARRY.lakeCenter.x) * 1.12,
    QUARRY.lakeCenter.z + (q.z - QUARRY.lakeCenter.z) * 1.12);
  vehicleBarriers.push([grow(a), grow(b), QUARRY.floorY - .35, QUARRY.floorY + 1.25]);
}
for (const site of CONSTRUCTION) surfaces.push(...site.surfaces);
surfaces.push({ polygon: PRISON.lane, shade: 'local', y: .026 },
  ...PRISON.aprons.map(polygon => ({ polygon, shade: 'approach' as const, y: .025 })),
  ...PRISON.perimeterPath.map(polygon => ({ polygon, shade: 'dirt' as const, y: .024 })));

// F104 civic square and pocket park on the F102 reserved parcels: plaza
// and path paving join the authored surfaces, and the resident walks join
// the transverse list so the existing path builder keeps them whole.
for (const surface of CIVIC.surfaces)
  surfaces.push({ polygon: surface.polygon, shade: surface.shade, y: surface.y });
transverseWalks.push(...CIVIC.walks.map(walk => [...walk]));
for(const polygon of [PUBLIC_PARKING.approach,PUBLIC_PARKING.courtyard])
  surfaces.push({polygon,shade:'approach',y:.034});

for (const shop of DOWNTOWN_SHOPS)
  surfaces.push({ polygon:shop.approach,shade:'approach',y:.043 });

// F107 ties the pocket park to a contained public shoreline and pier.
surfaces.push(...WATERFRONT.surfaces);
barriers.push(...WATERFRONT.rails);

// Join the original arcade forecourts to the already raised F102 sidewalks.
for(const {lo,hi,start} of SKYLINE.walks)
  strip(lo,hi,()=>start,x=>eastRoadCenter(x)-13.13,'approach',.020,undefined,true);

// F092 promenade: oceanfront band along the beach edge plus a widened
// harbor quay walk, joined by the existing town sidewalks. The bands join
// the pedestrian-walk list so residents stroll them; spurs link the
// oceanfront band to the outer-south road.
export const PROMENADE = createPromenade({ sampleIsland, sampleLocalRoads });
for (const band of PROMENADE.bands) {
  const edge = (d: number) => (x: number) => band.center(x) + d;
  strip(band.lo, band.hi, edge(-band.halfWidth), edge(band.halfWidth), 'promenade', .0235, undefined, true);
  // Teal water-side edge stripe and cream center dashes.
  const stripeY = band.id === 'harbor' ? .036 : .0242;
  const stripeAt = band.waterSide * (band.halfWidth - .22);
  strip(band.lo, band.hi, edge(stripeAt - .14), edge(stripeAt + .14), 'promenadeEdge', stripeY, undefined, true);
  for (let x = band.lo + 2; x + 2.5 < band.hi; x += 6) {
    strip(x, x + 2.5, edge(-.09), edge(.09), 'line', stripeY, undefined, true);
  }
  pedestrianWalks.push({ lo: band.lo + 2, hi: band.hi - 2, a: edge(-1), b: edge(1) });
}
for (const spur of PROMENADE.spurs) localRibbon(spur, 1.5, .0235, 'promenade');

const area = (a: Point,b: Point,c: Point) => (b.x-a.x)*(c.z-a.z)-(c.x-a.x)*(b.z-a.z);
function polygonArea(polygon: readonly Point[]): number {
  let total = 0;
  for (let i = 2; i < polygon.length; i++) total += area(polygon[0]!, polygon[i - 1]!, polygon[i]!);
  return total;
}
const pavementAreaEpsilon = 1e-8;
const significant = (polygon: readonly Point[]) => Math.abs(polygonArea(polygon)) > pavementAreaEpsilon;
function hasPlanarOverlap(a: Bounds, b: Bounds): boolean {
  return a.min.x < b.max.x && a.max.x > b.min.x && a.min.z < b.max.z && a.max.z > b.min.z;
}

/** Subtract one convex mask, returning disjoint convex pieces of the subject. */
function cutPavement(subject: readonly Point[], mask: readonly Point[]): readonly (readonly Point[])[] {
  const maskArea = polygonArea(mask);
  if (Math.abs(maskArea) <= pavementAreaEpsilon) return [subject];
  const sign = Math.sign(maskArea);
  let inside = subject;
  const pieces: Point[][] = [];
  for (let i = 0; i < mask.length; i++) {
    const a = mask[i]!, b = mask[(i + 1) % mask.length]!;
    if (a.x === b.x && a.z === b.z) continue;
    const next: Point[] = [], outside: Point[] = [];
    for (let j = 0; j < inside.length; j++) {
      const u = inside[j]!, v = inside[(j + 1) % inside.length]!;
      const uDist = area(a, b, u) * sign;
      const vDist = area(a, b, v) * sign;
      if (uDist >= 0) next.push(u);
      if (uDist <= 0) outside.push(u);
      if (uDist * vDist < 0) {
        const t = uDist / (uDist - vDist);
        const point = p(lerp(u.x, v.x, t), lerp(u.z, v.z, t));
        next.push(point);
        outside.push(point);
      }
    }
    // A separating edge means there is no area to subtract; retain the
    // authored polygon instead of leaving unnecessary tessellation cuts.
    if (!significant(next)) return [subject];
    if (significant(outside)) pieces.push(outside);
    inside = next;
  }
  return pieces;
}

// F112 waiting pads are separate from raised sidewalks. They share the
// existing ground collider and are never part of a bus lane.
for (const polygon of busShelterPads) surfaces.push({polygon,shade:'approach',y:.009});
// F112 served stops are marked without changing the roadway surface.
for (const polygon of busStopPaint()) surfaces.push({polygon,shade:'line',y:.054});

const pavementShades = new Set<Shade>(['road', 'shoulder', 'local', 'dirt', 'sidewalk',
  'quay', 'approach', 'drainFrame', 'drainSlot', 'promenade', 'promenadeEdge']);
const drainPriority = (shade: Shade) => shade === 'drainSlot' ? 2 : shade === 'drainFrame' ? 1 : 0;
const media = surfaces.map((s, order) => ({
  ...s, order, range: rangeOf(s.polygon), visible: [s.polygon] as readonly (readonly Point[])[],
}));
// More curve segments need not increase the scan cost for an unrelated tile.
type IslandFeature = typeof media[number];
const featureBands = new Map<number, IslandFeature[]>();
const EMPTY_FEATURE_BAND: readonly IslandFeature[] = [];
const bandAt = (x: number) => Math.floor(x / ISLAND_PLACEMENT_GRID_SIZE);
for (const feature of media) {
  for (let band = bandAt(feature.range.min.x); band <= bandAt(feature.range.max.x); band++) {
    const list = featureBands.get(band);
    if (list) list.push(feature); else featureBands.set(band, [feature]);
  }
}
// #161 A2: point-only X/Z lookup. Keep the existing X bands for geometry,
// clipping, streaming and the special quarry sand-ring scan.
const pointIndexStarted = performance.now();
const groundPointIndex = buildOrderedPointIndex(media, feature =>
  typeof feature.y === 'number' && (surfaceKind(feature.shade) !== undefined || pavementShades.has(feature.shade)),
  ISLAND_PLACEMENT_GRID_SIZE);
const groundPointIndexBuildMs = performance.now() - pointIndexStarted;

function featuresIn(bounds: Bounds): Iterable<IslandFeature> {
  const min = bandAt(bounds.min.x), max = bandAt(bounds.max.x);
  const items = new Set<IslandFeature>();
  for (let band = min; band <= max; band++) for (const feature of featureBands.get(band) ?? []) items.add(feature);
  return items;
}
let pavementResolved = false;
// Resolved lazily on first mesh build: feature.visible is only read there,
// and this scan is the most expensive part of importing the module.
function ensurePavementResolved(): void {
  if (pavementResolved) return;
  pavementResolved = true;
  // Resolve visual overlaps once in world coordinates, before tile clipping.
  // The highest authored surface owns a junction even where the depth buffer
  // cannot distinguish millimetre layers. Physics, navigation and material
  // classification still read the uncut authored footprints.
  for (const feature of media) {
    const { y, shade } = feature;
    if (typeof y !== 'number' || !pavementShades.has(shade)) continue;
    const detail = drainPriority(shade);
    for (const mask of featuresIn(feature.range)) {
      const maskY = mask.y;
      if (mask === feature || typeof maskY !== 'number' || maskY < y || !pavementShades.has(mask.shade)
          || !hasPlanarOverlap(feature.range, mask.range)) continue;
      if (maskY === y) {
        const maskDetail = drainPriority(mask.shade);
        if (maskDetail < detail || (maskDetail === detail && mask.order > feature.order)) continue;
      }
      feature.visible = feature.visible.flatMap(piece => cutPavement(piece, mask.polygon));
      if (!feature.visible.length) break;
    }
  }

  // F123: cut the whole quarry pit out of the land so neither the
  // land visual nor its y=0 collider spans the hole; the organic rim
  // contour is cut as convex fan triangles, and emitQuarry's shell
  // below grade carries the visual and collision instead.
  for (const feature of media) {
    if (!feature.ground || !hasPlanarOverlap(feature.range, QUARRY.bounds)) continue;
    for (const triangle of QUARRY.cutTriangles)
      feature.visible = feature.visible.flatMap(piece => cutPavement(piece, triangle));
  }
}

export type IslandSurface = 'asphalt' | 'dirt' | 'concrete' | 'grass' | 'sand' | 'wood' | 'water';

function surfaceKind(shade: Shade): IslandSurface | undefined {
  switch (shade) {
    case 'road': case 'local': case 'shoulder': return 'asphalt';
    case 'dirt': case 'gravel': return 'dirt';
    case 'bridge': case 'approach': case 'sidewalk': case 'quay':
    case 'promenade': case 'promenadeEdge': return 'concrete';
    case 'land': case 'bay': case 'median': case 'pasture': case 'meadow': return 'grass';
    case 'beach': case 'wetSand': return 'sand';
    case 'timber': case 'timberSeam': return 'wood';
  }
}

function contains(polygon: readonly Point[], point: Point): boolean {
  // Authored features are convex tile-independent quads (or convex court caps).
  // Treat the boundary as belonging to both surfaces; height resolves priority.
  let left = false, right = false;
  for (let i = 0; i < polygon.length; i++) {
    const cross = area(polygon[i]!, polygon[(i + 1) % polygon.length]!, point);
    left ||= cross > 1e-8;
    right ||= cross < -1e-8;
    if (left && right) return false;
  }
  return true;
}

/** Query the same authored ground layers that render, independent of tile residency. */
export function surfaceAt(point: Point): IslandSurface {
  return surfaceInfoAt(point).kind;
}

/** Surface kind plus the top authored layer height (track decals sit on it). */
export function surfaceInfoAt(point: Point): { kind: IslandSurface; y: number } {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.z)) return { kind: 'water', y: 0 };
  // F123 pit lake on the quarry floor, classified as water; the
  // rest of the pit is worked dirt at the analytic shell height.
  if (contains(QUARRY.lake, point)) return { kind: 'water', y: QUARRY.lakeY };
  // F128 reservoir basin: lake, jetty, crest path/road, sand shore
  // and levee grass at the analytic shell height.
  const reservoir = reservoirSurfaceAt(point);
  if (reservoir) return reservoir;
  // F127 hill: dirt on the switchback bench, wood on the summit
  // deck, grass on the flanks, all at the analytic shell height.
  if (insidePalmRidge(point) && palmRidgeHeightAt(point) > .05) {
    const height = palmRidgeHeightAt(point);
    if (onPalmRidgeTrack(point)) return { kind: 'dirt', y: height };
    const deck = PALM_RIDGE.deck;
    if (Math.hypot(point.x - deck.x, point.z - deck.z) < deck.r)
      return { kind: 'wood', y: deck.y };
    return { kind: 'grass', y: height };
  }
  if (insideQuarryPit(point)) {
    // Sand shore ring keeps its classification for swim exit.
    let sand = false;
    for (const feature of featureBands.get(bandAt(point.x)) ?? EMPTY_FEATURE_BAND)
      if (feature.shade === 'beach' && typeof feature.y === 'number'
        && feature.y < -1 && contains(feature.polygon, point)) sand = true;
    return { kind: sand ? 'sand' : 'dirt', y: quarryHeightAt(point) };
  }
  let result: IslandSurface = 'water', top = -Infinity;
  const cell = groundPointIndex ? pointIndexCell(groundPointIndex, point) : -1;
  const indexed = cell >= 0 ? groundPointIndex : null;
  const band = indexed ? EMPTY_FEATURE_BAND : featureBands.get(bandAt(point.x)) ?? EMPTY_FEATURE_BAND;
  const first = indexed ? indexed.offsets[cell]! : 0;
  const end = indexed ? indexed.offsets[cell + 1]! : band.length;
  for (let i = first; i < end; i++) {
    const feature = indexed ? media[indexed.indices[i]!]! : band[i]!;
    const kind = surfaceKind(feature.shade);
    if (!kind || typeof feature.y !== 'number' || feature.y <= top
      || !boundsContainPoint(feature.range, point) || !contains(feature.polygon, point)) continue;
    result = kind;
    top = feature.y;
  }
  return { kind: result, y: top === -Infinity ? 0 : top };
}

export type IslandLayerRole = 'ground' | 'road' | 'deck' | 'bed' | 'water';
export interface IslandSurfaceLayer {
  readonly kind: IslandSurface;
  readonly y: number;
  /** Standing role: solid ground, carriageway, deck over a void, lake bed, water. */
  readonly role: IslandLayerRole;
}

/** Authored water volume at a point: surface level plus bed height. */
export interface IslandWaterVolume {
  readonly level: number;
  readonly bedY: number | null;
}

/**
 * Standing role from the authored shade. Bridge/timber slabs are decks
 * over a void (water can exist underneath); carriageway paint is road;
 * everything else (land, beach, quay, sidewalk, promenade, approach)
 * is solid ground that displaces water. Paint shades without a surface
 * kind (lines, shallows, shelf) never become layers, so shallows paint
 * alone never invents a volume over dry ground (stilling pool).
 */
function shadeRole(shade: Shade): IslandLayerRole {
  switch (shade) {
    case 'bridge': case 'timber': case 'timberSeam': return 'deck';
    case 'road': case 'local': case 'shoulder': return 'road';
    default: return 'ground';
  }
}

/** Painted dry layers at a point, highest first, near-duplicates merged. */
function dryLayersAt(point: Point): IslandSurfaceLayer[] {
  const found: (IslandSurfaceLayer & { order: number })[] = [];
  const cell = groundPointIndex ? pointIndexCell(groundPointIndex, point) : -1;
  const indexed = cell >= 0 ? groundPointIndex : null;
  const band = indexed ? EMPTY_FEATURE_BAND : featureBands.get(bandAt(point.x)) ?? EMPTY_FEATURE_BAND;
  const first = indexed ? indexed.offsets[cell]! : 0;
  const end = indexed ? indexed.offsets[cell + 1]! : band.length;
  for (let i = first; i < end; i++) {
    const feature = indexed ? media[indexed.indices[i]!]! : band[i]!;
    const kind = surfaceKind(feature.shade);
    if (!kind || typeof feature.y !== 'number'
      || !boundsContainPoint(feature.range, point) || !contains(feature.polygon, point)) continue;
    found.push({ kind, y: feature.y, role: shadeRole(feature.shade), order: feature.order });
  }
  // Highest first; at equal height the earliest authored feature wins,
  // exactly the tie-break `surfaceInfoAt` has always used.
  found.sort((a, b) => b.y - a.y || a.order - b.order);
  const layers: IslandSurfaceLayer[] = [];
  for (const layer of found) {
    const previous = layers.at(-1);
    if (previous && previous.kind === layer.kind && Math.abs(previous.y - layer.y) <= .005) continue;
    layers.push({ kind: layer.kind, y: layer.y, role: layer.role });
  }
  return layers;
}

/**
 * Sea presence from the dry stack: the volume exists only where no
 * solid ground displaces it and every dry layer is a deck or the
 * carriageway painted on that deck (road at most ~0.1 over the slab).
 * Dry concrete over grass (marina), a grass median, beach, quay and a
 * road on land therefore have no sea underneath; a bridge deck, a
 * timber pier and open water do.
 */
function seaVolumeAt(layers: readonly IslandSurfaceLayer[]): IslandWaterVolume | null {
  if (layers.some(layer => layer.role === 'ground')) return null;
  const decks = layers.filter(layer => layer.role === 'deck');
  for (const layer of layers) {
    if (layer.role === 'deck') continue;
    if (layer.role !== 'road'
      || !decks.some(deck => layer.y - deck.y >= -.005 && layer.y - deck.y <= .1))
      return null;
  }
  return { level: 0, bedY: null };
}

/**
 * F147 authored water volume, separate from standing support. The
 * quarry lake polygon and the reservoir basin (only where the bed is
 * really below the lake level, so the flat shore ring and the jetty
 * root over the crest stay dry) are local volumes; everywhere else
 * the sea is present only under decks / open water, never invented
 * under dry land. Analytic site shells replace the painted features
 * they cut, so no phantom sea appears inside the pit, basin or hill.
 */
export function waterVolumeAt(point: Point): IslandWaterVolume | null {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.z))
    return { level: 0, bedY: null };
  if (contains(QUARRY.lake, point))
    return { level: QUARRY.lakeY, bedY: quarryHeightAt(point) };
  if (reservoirSurfaceAt(point)) {
    const bedY = reservoirHeightAt(point);
    return insideReservoirWater(point) && bedY < RESERVOIR.waterY
      ? { level: RESERVOIR.waterY, bedY } : null;
  }
  if (insideQuarryPit(point)) return null;
  if (insidePalmRidge(point) && palmRidgeHeightAt(point) > .05) return null;
  return seaVolumeAt(dryLayersAt(point));
}

/**
 * F147 layer stack at a point, highest first: every authored surface an
 * actor could stand on, swim in or drive over, not only the top one.
 * The first entry always equals `surfaceInfoAt` (parity-tested on a
 * grid); lower entries distinguish e.g. asphalt painted under a grass
 * median and the sea under a pier/bridge deck. A water layer appears
 * only where a volume is authored (plus the reservoir's flat shore
 * ring, whose top classification stays water while the volume is
 * absent); the bed under a volume carries the `bed` role so standing
 * on it never reads as standing on dry support.
 */
export function surfaceLayersAt(point: Point): IslandSurfaceLayer[] {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.z))
    return [{ kind: 'water', y: 0, role: 'water' }];
  if (contains(QUARRY.lake, point))
    return [{ kind: 'water', y: QUARRY.lakeY, role: 'water' },
      { kind: 'sand', y: quarryHeightAt(point), role: 'bed' }];
  const reservoir = reservoirSurfaceAt(point);
  if (reservoir) {
    const volume = waterVolumeAt(point);
    const bedY = reservoirHeightAt(point);
    if (reservoir.kind === 'wood') {
      // Jetty over the lake: deck, water, bed. Jetty root over the
      // crest and the downstream footbridge: deck over dry ground,
      // no invented reservoir level underneath.
      return volume
        ? [{ kind: 'wood', y: reservoir.y, role: 'deck' },
          { kind: 'water', y: volume.level, role: 'water' },
          { kind: 'sand', y: bedY, role: 'bed' }]
        : [{ kind: 'wood', y: reservoir.y, role: 'deck' },
          { kind: 'sand', y: bedY, role: 'ground' }];
    }
    if (reservoir.kind === 'water')
      return [{ kind: 'water', y: reservoir.y, role: 'water' },
        { kind: 'sand', y: bedY, role: volume ? 'bed' : 'ground' }];
    return [{ kind: reservoir.kind, y: reservoir.y, role: 'ground' }];
  }
  if (insidePalmRidge(point) && palmRidgeHeightAt(point) > .05) {
    const height = palmRidgeHeightAt(point);
    if (onPalmRidgeTrack(point)) return [{ kind: 'dirt', y: height, role: 'ground' }];
    const deck = PALM_RIDGE.deck;
    if (Math.hypot(point.x - deck.x, point.z - deck.z) < deck.r)
      return [{ kind: 'wood', y: deck.y, role: 'deck' },
        { kind: 'grass', y: height, role: 'ground' }];
    return [{ kind: 'grass', y: height, role: 'ground' }];
  }
  if (insideQuarryPit(point)) {
    let sand = false;
    for (const feature of featureBands.get(bandAt(point.x)) ?? EMPTY_FEATURE_BAND)
      if (feature.shade === 'beach' && typeof feature.y === 'number'
        && feature.y < -1 && contains(feature.polygon, point)) sand = true;
    return [{ kind: sand ? 'sand' : 'dirt', y: quarryHeightAt(point), role: 'ground' }];
  }
  const layers = dryLayersAt(point);
  if (seaVolumeAt(layers)) {
    layers.push({ kind: 'water', y: 0, role: 'water' });
    // Stable sort: a deck at sea level stays above the water layer.
    layers.sort((a, b) => b.y - a.y);
  }
  return layers;
}

/** F093: raised-sidewalk height at a point, 0 on carriageway, crossings,
 * driveways and everywhere else. The highest authored pavement layer wins,
 * so a road or approach painted over a sidewalk drops the curb there. */
export function curbHeightAt(point: Point): number {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.z)) return 0;
  let top = -Infinity, raised = false;
  const cell = groundPointIndex ? pointIndexCell(groundPointIndex, point) : -1;
  const indexed = cell >= 0 ? groundPointIndex : null;
  const band = indexed ? EMPTY_FEATURE_BAND : featureBands.get(bandAt(point.x)) ?? EMPTY_FEATURE_BAND;
  const first = indexed ? indexed.offsets[cell]! : 0;
  const end = indexed ? indexed.offsets[cell + 1]! : band.length;
  for (let i = first; i < end; i++) {
    const feature = indexed ? media[indexed.indices[i]!]! : band[i]!;
    if (typeof feature.y !== 'number' || !pavementShades.has(feature.shade)
      || feature.y < top || !boundsContainPoint(feature.range, point)
      || !contains(feature.polygon, point)) continue;
    if (feature.y > top) { top = feature.y; raised = feature.shade === 'sidewalk'; }
    else if (feature.shade === 'sidewalk') raised = true;
  }
  return raised ? CURB_HEIGHT : 0;
}

/** Read-only benchmark counters for the ordinary point lookup, not the
 * special quarry pit override. No counters or allocations in gameplay scans. */
export function groundQueryIndexDiagnostics(points: readonly Point[]) {
  let xBandCandidates = 0, pointCandidates = 0, fallbackPoints = 0;
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.z)) continue;
    const band = featureBands.get(bandAt(point.x))?.length ?? 0;
    xBandCandidates += band;
    const cell = groundPointIndex ? pointIndexCell(groundPointIndex, point) : -1;
    if (groundPointIndex && cell >= 0)
      pointCandidates += groundPointIndex.offsets[cell + 1]! - groundPointIndex.offsets[cell]!;
    else { pointCandidates += band; fallbackPoints++; }
  }
  return { features: media.length, xBandCandidates, pointCandidates, fallbackPoints,
    cellSize: ISLAND_PLACEMENT_GRID_SIZE, gridCells: groundPointIndex ? groundPointIndex.width * groundPointIndex.height : 0,
    eligibleFeatures: groundPointIndex?.eligibleFeatures ?? 0,
    occupiedCells: groundPointIndex?.occupiedCells ?? 0, memberships: groundPointIndex?.indices.length ?? 0,
    indexBytes: groundPointIndex ? groundPointIndex.offsets.byteLength + groundPointIndex.indices.byteLength : 0,
    buildScratchBytes: groundPointIndex ? groundPointIndex.offsets.byteLength - Uint32Array.BYTES_PER_ELEMENT : 0,
    buildMs: groundPointIndexBuildMs };
}

/** Conservative whole-canopy clearance on authored ground, not only the plant origin. */
export function isVegetationFootprintClear(bounds: Bounds): boolean {
  const { min, max } = bounds;
  const second = min.x > EAST_ISLAND.west && max.x < EAST_ISLAND.east;
  if (second && (intersects(bounds,EAST_ISLAND.prisonReserve) || intersects(bounds,FARM.bounds) || CONSTRUCTION.some(site=>intersects(bounds,site.bounds)) || max.x >= EAST_ISLAND.downtownStart)) return false;
  if (!second && (min.x <= -400 || max.x >= 400)) return false;
  // The cut shoreline and start of beach are piecewise linear at these breaks.
  for (const x of breaks(min.x, max.x)) {
    if (second) {
      if (min.z <= eastNorthShore(x)+4 || max.z >= eastSouthShore(x)-9) return false;
    } else {
      const { bay, ocean, beach } = sampleIsland(x);
      if (min.z <= bay || max.z >= ocean - beach) return false;
    }
  }
  for (const feature of featuresIn(bounds)) {
    const kind = surfaceKind(feature.shade);
    if (kind && kind !== 'grass' && intersects(feature.range, bounds)
      && clip(feature.polygon, bounds).length >= 3) return false;
  }
  if (VILLAGE.gardenBounds.some(garden => intersects(bounds,garden))) return false;
  if (intersects(bounds,LIFEGUARD.bounds) || intersects(bounds,MOTEL.bounds) || intersects(bounds,HOSPITAL.bounds) || intersects(bounds,PORTSIDE.bounds) || intersects(bounds,QUARRY.bounds) || intersects(bounds,QUARRY.trackBounds) || intersects(bounds,COAST_GUARD.bounds) || intersects(bounds,COAST_GUARD.trackBounds) || intersects(bounds,COURTHOUSE.bounds) || intersects(bounds,PALM_RIDGE.bounds) || intersects(bounds,RESERVOIR.bounds)) return false;
  if ([LIGHTHOUSE.path,LIGHTHOUSE.terrace,AIRPORT.apron,AIRPORT.taxiway].some(poly=>intersects(bounds,rangeOf(poly)) && clip(poly,bounds).length >= 3)) return false;
  return !DISTRICT_BUILDINGS.some(plot => intersects(bounds, {
    min: p(plot.bounds.min.x - .45, plot.bounds.min.z - .45),
    max: p(plot.bounds.max.x + .45, plot.bounds.max.z + .45),
  }));
}


type BuildingTriangle = { readonly verts: readonly Vertex[]; readonly color: readonly number[]; readonly slot?: string; readonly finish?: number; readonly vertexColor?: (x:number,z:number)=>readonly number[] };
// Small original rails and posts share the same clipping as building facades.
const dockDetails: BuildingTriangle[] = [];
function detailBox(x1: number, x2: number, z1: number, z2: number, y1: number, y2: number,
  target: BuildingTriangle[], sideColor: readonly number[], topColor: readonly number[]): void {
  const A: Vertex = [x1,y1,z1], B: Vertex = [x2,y1,z1], C: Vertex = [x2,y1,z2], D: Vertex = [x1,y1,z2];
  const a: Vertex = [x1,y2,z1], b: Vertex = [x2,y2,z1], c: Vertex = [x2,y2,z2], d: Vertex = [x1,y2,z2];
  const face = (a: Vertex,b: Vertex,c: Vertex,d: Vertex,color: readonly number[]) => {
    target.push({ verts:[a,b,c],color }, { verts:[a,c,d],color });
  };
  face(a,d,c,b,topColor);
  face(A,a,b,B,sideColor); face(B,b,c,C,sideColor);
  face(C,c,d,D,sideColor); face(D,d,a,A,sideColor);
}
for (const [a,b] of dockEdges) {
  const x = Math.min(a.x,b.x), z = Math.min(a.z,b.z), X = Math.max(a.x,b.x), Z = Math.max(a.z,b.z);
  const length = Math.hypot(X-x,Z-z), count = Math.ceil(length / 2.8);
  detailBox(x-.075,X+.075,z-.075,Z+.075,.72,.84,dockDetails,colors.rail,colors.railTop);
  for (let i = 0; i < count; i++) {
    const t = i / count, px = lerp(a.x,b.x,t), pz = lerp(a.z,b.z,t);
    detailBox(px-.13,px+.13,pz-.13,pz+.13,-.24,.91,dockDetails,colors.rail,colors.railTop);
  }
}
const dockBounds: Bounds = { min: p(headWest-.2,charter.tip-.2),
  max: p(charter.east+.2,Math.max(bay(dockWest),bay(dockEast))+.2) };
const bridgeDetails: {bounds: Bounds; triangles: BuildingTriangle[]}[] = [];
{
  const {from,to,halfWidth} = BRIDGES[1];
  for (let x=from.x; x<to.x; x+=20) {
    const end=Math.min(to.x,x+20), triangles:BuildingTriangle[]=[];
    for (const side of [-1,1]) {
      const z=from.z+side*(halfWidth-.33);
      detailBox(x,end,z-.19,z+.19,.68,.83,triangles,colors.road,colors.bridge);
      detailBox(x,end,z-.26,z+.26,-.31,.10,triangles,colors.road,colors.bridge);
      for (let post=x+2;post<end;post+=4)
        detailBox(post-.15,post+.15,z-.19,z+.19,.09,.75,triangles,colors.approach,colors.bridge);
      const pier=x+10, support=from.z+side*7.7;
      detailBox(pier-1.6,pier+1.6,support-.85,support+.85,-1.7,-.02,triangles,colors.shoulder,colors.bridge);
    }
    bridgeDetails.push({bounds:{min:p(x,from.z-halfWidth),max:p(end,from.z+halfWidth)},triangles});
  }
}
const airportDetails: BuildingTriangle[] = [];
const airportColors = new Map<string, number[]>();
emitAirport((a,b,c,hex,finish)=>{
  let color=airportColors.get(hex);
  if (!color) { color=linearColor(hex); airportColors.set(hex,color); }
  airportDetails.push({verts:[a,b,c],color,...(finish===undefined?{}:{finish})});
});
const prisonDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const prisonColors = new Map<string, number[]>();
emitPrison((a,b,c,hex,finish)=>{
  let color=prisonColors.get(hex);
  if (!color) { color=linearColor(hex); prisonColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=prisonDetails.get(band);
    if(list) list.push(face); else prisonDetails.set(band,[face]);
  }
});
const farmDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const farmColors = new Map<string, number[]>();
emitFarm((a,b,c,hex,finish)=>{
  let color=farmColors.get(hex);
  if (!color) { color=linearColor(hex); farmColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=farmDetails.get(band);
    if(list) list.push(face); else farmDetails.set(band,[face]);
  }
});
const motelDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const motelColors = new Map<string, number[]>();
emitMotel((a,b,c,hex,finish)=>{
  let color=motelColors.get(hex);
  if (!color) { color=linearColor(hex); motelColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=motelDetails.get(band);
    if(list) list.push(face); else motelDetails.set(band,[face]);
  }
});
const hospitalDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const hospitalColors = new Map<string, number[]>();
emitHospital((a,b,c,hex,finish)=>{
  let color=hospitalColors.get(hex);
  if (!color) { color=linearColor(hex); hospitalColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=hospitalDetails.get(band);
    if(list) list.push(face); else hospitalDetails.set(band,[face]);
  }
});
const portsideDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const portsideColors = new Map<string, number[]>();
emitPortside((a,b,c,hex,finish,upper)=>{
  let color=portsideColors.get(hex);
  if (!color) { color=linearColor(hex); portsideColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish}),
    ...(upper?{slot:'skyline-upper:portside-warehouse'}:{})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=portsideDetails.get(band);
    if(list) list.push(face); else portsideDetails.set(band,[face]);
  }
});
const windFarmDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const windFarmColors = new Map<string, number[]>();
emitWindFarm((a,b,c,hex,finish)=>{
  let color=windFarmColors.get(hex);
  if (!color) { color=linearColor(hex); windFarmColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=windFarmDetails.get(band);
    if(list) list.push(face); else windFarmDetails.set(band,[face]);
  }
});
const quarryDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const quarryColors = new Map<string, number[]>();
const quarryCollision: (readonly Vertex[])[] = [];
emitQuarry((a,b,c,hex,finish)=>{
  let color=quarryColors.get(hex);
  if (!color) { color=linearColor(hex); quarryColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=quarryDetails.get(band);
    if(list) list.push(face); else quarryDetails.set(band,[face]);
  }
}, (a,b,c)=>quarryCollision.push([a,b,c]));
const coastGuardDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const coastGuardColors = new Map<string, number[]>();
emitCoastGuard((a,b,c,hex,finish)=>{
  let color=coastGuardColors.get(hex);
  if (!color) { color=linearColor(hex); coastGuardColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=coastGuardDetails.get(band);
    if(list) list.push(face); else coastGuardDetails.set(band,[face]);
  }
});
const villageDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const villageColors = new Map<string, number[]>();
emitVillage((a,b,c,hex,finish)=>{
  let color=villageColors.get(hex);
  if (!color) { color=linearColor(hex); villageColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=villageDetails.get(band);
    if(list) list.push(face); else villageDetails.set(band,[face]);
  }
});
const palmRidgeDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const palmRidgeColors = new Map<string, number[]>();
const palmRidgeCollision: (readonly Vertex[])[] = [];
emitPalmRidgeTerrain((a,b,c,hex,finish)=>{
  let color=palmRidgeColors.get(hex);
  if (!color) { color=linearColor(hex); palmRidgeColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=palmRidgeDetails.get(band);
    if(list) list.push(face); else palmRidgeDetails.set(band,[face]);
  }
}, (a,b,c)=>palmRidgeCollision.push([a,b,c]));
const reservoirDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const reservoirColors = new Map<string, number[]>();
const reservoirCollision: (readonly Vertex[])[] = [];
emitReservoir((a,b,c,hex,finish)=>{
  let color=reservoirColors.get(hex);
  if (!color) { color=linearColor(hex); reservoirColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=reservoirDetails.get(band);
    if(list) list.push(face); else reservoirDetails.set(band,[face]);
  }
}, (a,b,c)=>reservoirCollision.push([a,b,c]));
const constructionDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const constructionColors = new Map<string, number[]>();
function sampleConstructionSoil(x:number,z:number): readonly number[] {
  const hex=constructionSoilColor(x,z);
  let color=constructionColors.get(hex);
  if (!color) { color=linearColor(hex); constructionColors.set(hex,color); }
  return color;
}
emitConstruction((a,b,c,hex,finish)=>{
  let color=constructionColors.get(hex);
  if (!color) { color=linearColor(hex); constructionColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish}),
    ...(finish===FINISH.dirt?{vertexColor:sampleConstructionSoil}:{})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=constructionDetails.get(band);
    if(list) list.push(face); else constructionDetails.set(band,[face]);
  }
});

const civicDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const civicColors = new Map<string, number[]>();
emitCivic((a,b,c,hex,finish)=>{
  let color=civicColors.get(hex);
  if(!color){ color=linearColor(hex); civicColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=civicDetails.get(band);
    if(list) list.push(face); else civicDetails.set(band,[face]);
  }
});

const parkingDeckDetails: BuildingTriangle[] = [];
const parkingDeckCollision: (readonly Vertex[])[] = [];
function parkingFace(upper:boolean) {
  return (a:Vertex,b:Vertex,c:Vertex,hex:string,finish?:number) => parkingDeckDetails.push({
    verts:[a,b,c],color:linearColor(hex), ...(finish===undefined?{}:{finish}),
    ...(upper?{slot:'skyline-upper:public-parking'}:{})});
}
emitPublicParking(parkingFace(false),(a,b,c)=>parkingDeckCollision.push([a,b,c]),parkingFace(true));
const waterfrontDetails = new Map<number, (BuildingTriangle & { range: Bounds })[]>();
const waterfrontColors = new Map<string, number[]>();
emitWaterfront((a,b,c,hex,finish)=>{
  let color=waterfrontColors.get(hex);
  if(!color){ color=linearColor(hex); waterfrontColors.set(hex,color); }
  const range=rangeOf([a,b,c].map(([x,,z])=>p(x,z)));
  const face={verts:[a,b,c] as const,color,range,...(finish===undefined?{}:{finish})};
  for(let band=bandAt(range.min.x);band<=bandAt(range.max.x);band++){
    const list=waterfrontDetails.get(band);
    if(list) list.push(face); else waterfrontDetails.set(band,[face]);
  }
});
const promenadeDetails: BuildingTriangle[] = [];
const promenadeColors = new Map<string, number[]>();
PROMENADE.emitDetails((a,b,c,hex)=>{
  let color=promenadeColors.get(hex);
  if (!color) { color=linearColor(hex); promenadeColors.set(hex,color); }
  promenadeDetails.push({verts:[a,b,c],color});
});


const buildingMeshes = DISTRICT_BUILDINGS.map(building => {
  const { center, side, kind, style, width, depth } = building;
  const transform = ([x, y, z]: Vertex): Vertex => [center.x + side * x, y, center.z + side * z];
  const triangles: BuildingTriangle[] = [];
  const colors = new Map<string, number[]>();
  emitBuilding(kind, width, depth, style, (a, b, c, hex, slot, plaster) => {
    let color = colors.get(hex);
    if (!color) { color = linearColor(hex); colors.set(hex, color); }
    const verts = [transform(a), transform(b), transform(c)] as const;
    const glass = hex === '#408087' || hex === '#326272';
    const cx = (verts[0][0] + verts[1][0] + verts[2][0]) / 3;
    const cy = (verts[0][1] + verts[1][1] + verts[2][1]) / 3;
    const cz = (verts[0][2] + verts[1][2] + verts[2][2]) / 3;
    triangles.push({ verts, color,
      finish: glass ? (windowLitAt(cx, cy, cz) ? FINISH.windowLit : FINISH.windowDark)
        : plaster ? wallFinish(a, b, c) : FINISH.plain,
      ...(slot ? { slot: slot === 'shell' ? building.id : `${building.id}:${slot}` } : {}) });
  });
  const solids = buildingSolids(kind, style).map(({ left, right, front, back, height }) => ({
    corners: [[left, front], [right, front], [right, back], [left, back]]
      .map(([x, z]) => p(center.x + side * x! * width, center.z + side * z! * depth)),
    height,
  }));
  return { bounds: building.bounds, triangles, solids };
});

/** Triangle-shell collision cannot detect positions entirely inside a
 * building. Check the same authored solid footprints for saved outdoor spawns. */
export function isInsideBuildingSolid(point: Point, padding: number): boolean {
  return insideWaterfrontSolid(point,padding) || insideDowntownShopSolid(point,padding) || insideSkylineSolid(point,padding) || insideCivicSolid(point,padding) || insidePrisonSolid(point,padding) || insideFarmSolid(point,padding) || insideMotelSolid(point,padding) || insideHospitalSolid(point,padding) || insidePortsideSolid(point,padding) || insideConstructionSolid(point,padding) || insideLifeguardSolid(point,padding) || insideLighthouseFootprint(point,padding) || insideAirportSolid(point,padding) || insideCoastGuardSolid(point,padding) || insideVillageSolid(point,padding) || insideCourthouseSolid(point,padding) || insidePalmRidgeSolid(point,padding) || insideReservoirSolid(point,padding)
    || PROMENADE.solids.some(({ corners }) => contains(corners, point))
    || buildingMeshes.some(building => {
    const { min, max } = building.bounds;
    if (point.x < min.x - padding || point.x > max.x + padding ||
        point.z < min.z - padding || point.z > max.z + padding) return false;
    return building.solids.some(({ corners }) => {
      const [a, , b] = corners;
      if (!a || !b) return false;
      return point.x >= Math.min(a.x,b.x) - padding && point.x <= Math.max(a.x,b.x) + padding &&
        point.z >= Math.min(a.z,b.z) - padding && point.z <= Math.max(a.z,b.z) + padding;
    });
  });
}

type ContactPatch = {
  polygon: readonly Point[]; range: Bounds; y: number; color: readonly number[];
  grade: number; weight(point: Point): number;
};
const foundationPatches = new Map<number, ContactPatch[]>();
type ContactTuft = { range: Bounds; triangles: BuildingTriangle[] };
const foundationTufts = new Map<number, ContactTuft[]>();
const foundationCuts = new Map<IslandFeature, ContactPatch[]>();
const foundationGroundPieces = new Map<IslandFeature, readonly (readonly Point[])[]>();
const indexByBand = <T>(map: Map<number, T[]>, range: Bounds, value: T): void => {
  for (let band = bandAt(range.min.x); band <= bandAt(range.max.x); band++) {
    const list = map.get(band);
    if (list) list.push(value); else map.set(band, [value]);
  }
};

function intersectConvex(subject: readonly Point[], mask: readonly Point[]): readonly Point[] {
  const sign = Math.sign(polygonArea(mask));
  let inside = subject;
  for (let i = 0; i < mask.length && significant(inside); i++) {
    const a = mask[i]!, b = mask[(i + 1) % mask.length]!;
    const next: Point[] = [];
    for (let j = 0; j < inside.length; j++) {
      const u = inside[j]!, v = inside[(j + 1) % inside.length]!;
      const du = area(a, b, u) * sign, dv = area(a, b, v) * sign;
      if (du >= 0) next.push(u);
      if (du * dv < 0) {
        const t = du / (du - dv);
        next.push(p(lerp(u.x, v.x, t), lerp(u.z, v.z, t)));
      }
    }
    inside = next;
  }
  return inside;
}

const foundationFootprints = [
  ...buildingMeshes.map(b => b.solids[0]!),
  ...DOWNTOWN_SHOPS.map(s => ({ corners: s.footprint, height: s.height })),
  ...SKYLINE.solids.filter(s => s.base === 0 && s.height >= 8),
  ...PRISON.solids.filter(s => s.height >= 3 && Math.abs(polygonArea(s.corners)) > 8),
  ...FARM.solids.filter(s => s.height >= 1.6),
];
const tuftColors = [linearColor('#536b38'), linearColor('#829447')];
let foundationArtReady = false;
// Foundation contact art is only consumed by buildIslandMesh; generating it
// lazily keeps importing this module (constants, surface queries) cheap.
function ensureFoundationArt(): void {
  if (foundationArtReady) return;
  foundationArtReady = true;
  for (const { corners } of foundationFootprints) {
    const seed = Math.imul(Math.round(corners[0]!.x * 100), 37) ^ Math.round(corners[0]!.z * 100);
    for (const strip of foundationStrips(corners, seed)) {
      const bounds = rangeOf(strip.polygon);
      const nearby = [...featuresIn(bounds)].filter(feature =>
        typeof feature.y === 'number' && hasPlanarOverlap(bounds, feature.range));
      for (const ground of nearby) {
        const kind = surfaceKind(ground.shade), height = ground.y;
        if ((kind !== 'grass' && kind !== 'dirt') || ground.shade === 'median' || typeof height !== 'number') continue;
        const intersection = intersectConvex(strip.polygon, ground.polygon);
        if (!significant(intersection)) continue;
        let pieces = [intersection];
        for (const mask of nearby) {
          if (typeof mask.y !== 'number' || mask === ground || !surfaceKind(mask.shade)
            || mask.y < height || (mask.y === height && mask.order > ground.order)) continue;
          pieces = pieces.flatMap(piece => cutPavement(piece, mask.polygon));
          if (!pieces.length) break;
        }
        for (const polygon of pieces) {
          const range = rangeOf(polygon), y = height;
          const patch = { polygon, range, y, color: colors[ground.shade],
            grade: kind === 'grass' ? FOUNDATION_GRASS : FOUNDATION_DIRT, weight: strip.weight };
          indexByBand(foundationPatches, range, patch);
          const cuts = foundationCuts.get(ground);
          if (cuts) cuts.push(patch); else foundationCuts.set(ground, [patch]);
          const tuft = strip.tuft;
          if (kind !== 'grass' || !tuft || !contains(polygon, tuft.point)
              || isInsideBuildingSolid(tuft.point, .10)) continue;
          // A tuft's full footprint stays on the same natural ground, even near a doorway.
          if ([-.22, .22].some(dx => [-.22, .22].some(dz =>
            surfaceAt(p(tuft.point.x + dx, tuft.point.z + dz)) !== 'grass'))) continue;
          const triangles: BuildingTriangle[] = [];
          emitFoundationTuft(tuft.point, y + .001, tuft.seed, (a, b, c, light) =>
            triangles.push({ verts: [a,b,c], color: tuftColors[light ? 1 : 0]! }));
          const tuftRange = rangeOf(triangles.flatMap(face => face.verts.map(([x,,z]) => p(x,z))));
          indexByBand(foundationTufts, tuftRange, { range: tuftRange, triangles });
        }
      }
    }
  }

  // Contact art replaces the original visual pixels, rather than layering
  // coplanar decals. The collider still consumes feature.visible verbatim.
  for (const [ground, patches] of foundationCuts) {
    let clear = ground.visible.map(polygon => ({ polygon, range: rangeOf(polygon) }));
    for (const patch of patches) {
      clear = clear.flatMap(piece => !hasPlanarOverlap(piece.range, patch.range) ? [piece]
        : cutPavement(piece.polygon, patch.polygon).map(polygon => ({ polygon, range: rangeOf(polygon) })));
    }
    foundationGroundPieces.set(ground, clear.map(piece => piece.polygon));
  }
  foundationCuts.clear();
}

function clipTriangle(input: readonly Vertex[], bounds: Bounds): readonly Vertex[] {
  // A face on a boundary still belongs to the original clipper. Strict
  // outside tests discard only faces entirely beyond the same clip plane.
  let anyOutside = 0, allOutside = 15;
  for (const [x,,z] of input) {
    const flags = Number(x < bounds.min.x) | (Number(x > bounds.max.x) << 1)
      | (Number(z < bounds.min.z) << 2) | (Number(z > bounds.max.z) << 3);
    anyOutside |= flags;
    allOutside &= flags;
  }
  if (!anyOutside) return input;
  if (allOutside) return [];
  let poly = input;
  for (const [axis, limit, sign] of edges(bounds)) {
    const index = axis === 'x' ? 0 : 2;
    const next: Vertex[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
      const ia = (a[index] - limit) * sign >= 0, ib = (b[index] - limit) * sign >= 0;
      if (ia) next.push(a);
      if (ia !== ib) {
        const [u, v] = a[index] < b[index] ? [a, b] : [b, a];
        const t = (limit - u[index]) / (v[index] - u[index]);
        next.push([index === 0 ? limit : lerp(u[0], v[0], t), lerp(u[1], v[1], t),
          index === 2 ? limit : lerp(u[2], v[2], t)]);
      }
    }
    poly = next;
  }
  return poly;
}

function visibleTriangle(a: Vertex, b: Vertex, c: Vertex): boolean {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  const u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2];
  return Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) > 1e-7;
}

export type TileMeshPhase = 'ground' | 'structures' | 'foundations' | 'parking' | 'pack';

/** Clip authored features to exact world-cell borders; physics and visuals share the top surface. */
export function buildIslandMesh(bounds: Bounds, mode: 'tile' | 'overview' | 'overview-detail' = 'tile',
  replace?: ReadonlySet<string>, parking: readonly ParkingSite[] = [], splitParking = false, parkingPads: readonly ParkingSite[] = [], foundations = true,
  phaseEnded?: (phase: TileMeshPhase) => void, catalogArt?: CatalogTileArt): IslandMesh {
  ensurePavementResolved();
  ensureFoundationArt();
  const physics = mode === 'tile';
  const positions:number[]=[], rgb:number[]=[], vertices:number[]=[], indices:number[]=[];
  const frame:number[]=[];
  const finish: number[] = [];
  const vehicleVertices: number[] = [], vehicleIndices: number[] = [];
  if (physics) for (const [a,b,lo = -.35,hi = 1.25] of vehicleBarriers) {
    const segment = clipSegment(a,b,bounds);
    if (!segment) continue;
    const [u,v] = segment, start = vehicleVertices.length / 3;
    vehicleVertices.push(u.x,lo,u.z,v.x,lo,v.z,u.x,hi,u.z,v.x,hi,v.z);
    vehicleIndices.push(start,start+1,start+2,start+1,start+3,start+2);
  }
  const skylineUpper = new Map<string,{positions:number[];colors:number[];finish:number[]}>();
  const fuelCanopy = { positions: [] as number[], colors: [] as number[] };
  const fallbacks = new Map<string, { positions: number[]; colors: number[]; finish?: number[] }>();
  const vertexIds=new Map<string,number>();
  const vertex=(v: Point,y: number) => {
    const x = Math.round(v.x * 1e5), h = Math.round(y * 1e5), z = Math.round(v.z * 1e5);
    const key = `${x},${h},${z}`;
    let id=vertexIds.get(key);
    if(id===undefined){id=vertices.length/3; vertexIds.set(key,id); vertices.push(x/1e5,h/1e5,z/1e5);}
    return id;
  };
  for (const feature of mode === 'overview' ? media : featuresIn(bounds)) {
    if (!intersects(bounds, feature.range)
      || (mode === 'overview' && ['line','wornLine','wornEdge','leaf','lightLeaf'].includes(feature.shade))) continue;
    const surfaceFinish = feature.shade === 'road' || feature.shade === 'local' || feature.shade === 'shoulder'
      ? FINISH.asphalt : feature.shade === 'timber' ? FINISH.timber
        : feature.shade === 'sidewalk' ? FINISH.sidewalk
        : feature.shade === 'approach' || feature.shade === 'promenade'
          || feature.shade === 'quay' ? FINISH.concrete
          : surfaceKind(feature.shade) === 'grass' ? FINISH.grass
            : feature.shade === 'beach' || feature.shade === 'wetSand' ? FINISH.sand
              : feature.shade === 'dirt' || feature.shade === 'gravel' ? FINISH.dirt : FINISH.plain;
    // Winning pavement pieces sit flush at grade, except F093 sidewalks,
    // which rise one curb above the carriageway (quay stays as-is).
    const visualY = feature.shade === 'sidewalk' ? pavementHeight + CURB_HEIGHT
      : pavementShades.has(feature.shade) && feature.shade !== 'quay' ? pavementHeight : feature.y;
    const contactPieces = physics && foundations ? foundationGroundPieces.get(feature) : undefined;
    if (contactPieces && feature.ground) for (const polygon of feature.visible) {
      const poly = clip(polygon, bounds);
      for (let i = 2; i < poly.length; i++) {
        const a = poly[0]!, b = poly[i - 1]!, c = poly[i]!;
        const winding = area(a, b, c);
        if (Math.abs(winding) < .00001) continue;
        indices.push(...(winding > 0 ? [a,c,b] : [a,b,c]).map(v => vertex(v, 0)));
      }
    }
    for (const polygon of contactPieces ?? feature.visible) {
      const poly=clip(polygon,bounds);
      for(let i=2;i<poly.length;i++){
        const a=poly[0]!, b=poly[i-1]!, c=poly[i]!;
        const winding=area(a,b,c);
        if(Math.abs(winding)<0.00001) continue;
        const tri=winding>0?[a,c,b]:[a,b,c];
        for(const q of tri){positions.push(q.x,typeof visualY === 'number' ? visualY : visualY(q),q.z);rgb.push(...colors[feature.shade]); if (physics) { finish.push(surfaceFinish); frame.push(...(feature.frame?.(q) ?? [0,0])); }}
        if(physics&&feature.ground&&!contactPieces) indices.push(...tri.map(v=>vertex(v,0)));
      }
      // F093 curb face around each raised sidewalk piece. Both windings:
      // the face must read from the carriageway and from the verge.
      if (feature.shade === 'sidewalk') {
        const top = pavementHeight + CURB_HEIGHT;
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
          if (Math.hypot(b.x - a.x, b.z - a.z) < .01) continue;
          const quad: readonly (readonly [Point, number])[] = [
            [a, pavementHeight], [b, pavementHeight], [b, top],
            [a, pavementHeight], [b, top], [a, top],
            [a, pavementHeight], [b, top], [b, pavementHeight],
            [a, pavementHeight], [a, top], [b, top],
          ];
          for (const [q, y] of quad) {
            positions.push(q.x, y, q.z); rgb.push(...colors.curb);
            if (physics) { finish.push(FINISH.concrete); frame.push(0,0); }
          }
        }
      }
    }
  }
  if(physics) for(const [a,b] of barriers){
    const segment=clipSegment(a,b,bounds);
    if(!segment) continue;
    const [u,v]=segment, a0=vertex(u,-0.35), b0=vertex(v,-0.35), a1=vertex(u,1.25), b1=vertex(v,1.25);
    indices.push(a0,b0,a1,b0,b1,a1);
  }
  phaseEnded?.('ground');
  const detailTarget = physics ? { positions, colors: rgb, finish, frame } : { positions, colors: rgb };
  const appendDetails = (triangles: readonly BuildingTriangle[], clipOverview = false): void => {
    for (const { verts, color, slot, vertexColor, finish: faceFinish = FINISH.plain } of triangles) {
      const poly = physics || clipOverview ? clipTriangle(verts, bounds) : verts;
      if (poly.length < 3) continue;
      let target: { positions: number[]; colors: number[]; finish?: number[]; frame?: number[] } = detailTarget;
      if (physics && slot?.startsWith('skyline-upper:')) {
        const id=slot.slice('skyline-upper:'.length);
        const part=skylineUpper.get(id)??{positions:[],colors:[],finish:[]};
        skylineUpper.set(id,part);
        target=part;
      }
      else if (physics && slot === 'fuel-station:roof') target = fuelCanopy;
      else if (slot && replace?.has(slot)) {
        const existing = fallbacks.get(slot);
        if (existing) target = existing;
        else { target = { positions: [], colors: [], finish: [] }; fallbacks.set(slot, target); }
      }
      for (let i = 2; i < poly.length; i++) {
        const a = poly[0]!, b = poly[i - 1]!, c = poly[i]!;
        if (!visibleTriangle(a, b, c)) continue;
        target.positions.push(...a, ...b, ...c);
        if (vertexColor) target.colors.push(...vertexColor(a[0],a[2]), ...vertexColor(b[0],b[2]), ...vertexColor(c[0],c[2]));
        else target.colors.push(...color, ...color, ...color);
        target.finish?.push(faceFinish, faceFinish, faceFinish);
        target.frame?.push(0,0,0,0,0,0);
      }
    }
  };
  const appendSolid = (corners: readonly Point[],height: number,base = 0) => {
    for (let i = 0; i < corners.length; i++) {
      const segment = clipSegment(corners[i]!, corners[(i + 1) % corners.length]!, bounds);
      if (!segment) continue;
      const [u,v] = segment, a0 = vertex(u,base), b0 = vertex(v,base), a1 = vertex(u,height), b1 = vertex(v,height);
      indices.push(a0,b0,a1,b0,b1,a1);
    }
    const top=clip(corners,bounds);
    for(let i=2;i<top.length;i++){
      const a=top[0]!, b=top[i-1]!,c=top[i]!;
      if(area(a,b,c)>1e-7) {
        indices.push(vertex(a,height),vertex(c,height),vertex(b,height));
        if(base>0) indices.push(vertex(a,base),vertex(b,base),vertex(c,base));
      }
    }
  };
  if (intersects(bounds, dockBounds)) appendDetails(dockDetails);
  for (const detail of bridgeDetails) if (detail.bounds.min.x < bounds.max.x && detail.bounds.max.x > bounds.min.x
    && intersects(bounds,detail.bounds)) appendDetails(detail.triangles);
  if (PROMENADE.bounds.some(bound => intersects(bounds, bound))) {
    appendDetails(promenadeDetails);
    if (physics) for (const { corners, height } of PROMENADE.solids) appendSolid(corners,height);
  }
  if (intersects(bounds,FARM.bounds)) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of farmDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) for(const {corners,height} of FARM.solids) appendSolid(corners,height);
  }
  if (intersects(bounds,MOTEL.bounds)) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of motelDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) for(const {corners,height,base} of MOTEL.solids) appendSolid(corners,height,base);
  }
  if (intersects(bounds,HOSPITAL.bounds)) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of hospitalDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) for(const {corners,height,base} of HOSPITAL.solids) appendSolid(corners,height,base);
  }
  if (intersects(bounds,PORTSIDE.bounds)) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of portsideDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) for(const {corners,height,base} of PORTSIDE.solids) appendSolid(corners,height,base);
  }
  if (intersects(bounds,WIND_FARM.bounds)) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of windFarmDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) for(const {corners,height} of WIND_FARM.solids) appendSolid(corners,height);
  }
  if (intersects(bounds,QUARRY.bounds) || intersects(bounds,QUARRY.trackBounds)) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of quarryDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) {
      for(const {corners,height,base} of QUARRY.solids) appendSolid(corners,height,base);
      for(const face of quarryCollision) {
        const poly=clipTriangle(face,bounds);
        for(let i=2;i<poly.length;i++) {
          const a=poly[0]!, b=poly[i-1]!, c=poly[i]!;
          if(!visibleTriangle(a,b,c))continue;
          indices.push(...[a,b,c].map(([x,y,z])=>vertex(p(x,z),y)));
        }
      }
    }
  }
  if (intersects(bounds,COAST_GUARD.bounds)) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of coastGuardDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) for(const {corners,height} of COAST_GUARD.solids) appendSolid(corners,height);
  }
  if (intersects(bounds,VILLAGE.bounds)) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of villageDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) for(const {corners,height} of VILLAGE.solids) appendSolid(corners,height);
  }
  if (intersects(bounds,COURTHOUSE.bounds)) {
    if(physics) for(const {corners,height,base} of COURTHOUSE.solids) appendSolid(corners,height,base);
  }
  if (intersects(bounds,PALM_RIDGE.bounds)) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of palmRidgeDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) {
      for(const {corners,height,base} of PALM_RIDGE.solids) appendSolid(corners,height,base);
      for(const face of palmRidgeCollision) {
        const poly=clipTriangle(face,bounds);
        for(let i=2;i<poly.length;i++) {
          const a=poly[0]!, b=poly[i-1]!, c=poly[i]!;
          if(!visibleTriangle(a,b,c))continue;
          indices.push(...[a,b,c].map(([x,y,z])=>vertex(p(x,z),y)));
        }
      }
    }
  }
  if (intersects(bounds,RESERVOIR.bounds)) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of reservoirDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) {
      for(const {corners,height,base} of RESERVOIR.solids) appendSolid(corners,height,base);
      for(const face of reservoirCollision) {
        const poly=clipTriangle(face,bounds);
        for(let i=2;i<poly.length;i++) {
          const a=poly[0]!, b=poly[i-1]!, c=poly[i]!;
          if(!visibleTriangle(a,b,c))continue;
          indices.push(...[a,b,c].map(([x,y,z])=>vertex(p(x,z),y)));
        }
      }
    }
  }
  const constructionSites = CONSTRUCTION.filter(site=>intersects(bounds,site.bounds));
  if (constructionSites.length) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of constructionDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) for(const site of constructionSites)
      for(const {corners,height} of site.solids) appendSolid(corners,height);
  }
  if (physics && intersects(bounds,LIFEGUARD.bounds))
    for (const { corners, height } of LIFEGUARD.solids) appendSolid(corners,height);
  if (intersects(bounds,PRISON.bounds)) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of prisonDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) for(const {corners,height} of PRISON.solids) appendSolid(corners,height);
  }
  if (SKYLINE.parcels.some(p=>intersects(bounds,p))) {
    if(physics) for(const {corners,height,base} of SKYLINE.solids) appendSolid(corners,height,base);
  }
  if (CIVIC.bounds.some(bound=>intersects(bounds,bound))) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of civicDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) for(const {corners,height,base} of CIVIC.solids) appendSolid(corners,height,base);
  }
  if (DOWNTOWN_SHOPS.some(shop=>intersects(bounds,shop.bounds))) {
    if(physics) for(const shop of DOWNTOWN_SHOPS)
      if(intersects(bounds,shop.bounds)) {
        appendSolid(shop.footprint,shop.height);
        for(const at of shop.planters) appendSolid(shopPlanterFootprint(at),.63);
      }
  }
  if (intersects(bounds,PUBLIC_PARKING.bounds)) {
    appendDetails(parkingDeckDetails,true);
    if(physics) for(const face of parkingDeckCollision) {
      const poly=clipTriangle(face,bounds);
      for(let i=2;i<poly.length;i++) {
        const a=poly[0]!, b=poly[i-1]!, c=poly[i]!;
        if(!visibleTriangle(a,b,c))continue;
        indices.push(...[a,b,c].map(([x,y,z])=>vertex(p(x,z),y)));
      }
    }
  }
  if (intersects(bounds,WATERFRONT.bounds)) {
    const faces = new Set<BuildingTriangle>();
    for(let i=bandAt(bounds.min.x);i<=bandAt(bounds.max.x);i++)
      for(const face of waterfrontDetails.get(i) ?? [])
        if(intersects(bounds,face.range)) faces.add(face);
    appendDetails([...faces],true);
    if(physics) for(const {corners,height,base} of WATERFRONT.solids) appendSolid(corners,height,base);
  }
  if (intersects(bounds,AIRPORT.bounds)) {
    appendDetails(airportDetails);
    if (physics) for (const { corners, height } of AIRPORT.solids) appendSolid(corners,height);
  }
  if (intersects(bounds,LIGHTHOUSE.towerBounds)) {
    if (physics) appendSolid(LIGHTHOUSE.footprint,LIGHTHOUSE.towerHeight);
  }
  const lightCenter=LIGHTHOUSE.center;
  const ownsAirport = physics && intersects(bounds,AIRPORT.bounds);
  const ownsLighthouse = physics && lightCenter.x >= bounds.min.x && lightCenter.x < bounds.max.x &&
    lightCenter.z >= bounds.min.z && lightCenter.z < bounds.max.z;
  for (const building of buildingMeshes) {
    if (!intersects(bounds, building.bounds)) continue;
    appendDetails(building.triangles);
    if (physics) for (const { corners,height } of building.solids) appendSolid(corners,height);
  }
  appendDetails(catalogArt ?? catalogTileArtForTests(bounds), true);
  phaseEnded?.('structures');
  if (physics && foundations) {
    const patches = new Set<ContactPatch>();
    const tufts = new Set<ContactTuft>();
    for (let band = bandAt(bounds.min.x); band <= bandAt(bounds.max.x); band++) {
      for (const patch of foundationPatches.get(band) ?? []) if (intersects(bounds,patch.range)) patches.add(patch);
      for (const tuft of foundationTufts.get(band) ?? []) if (intersects(bounds,tuft.range)) tufts.add(tuft);
    }
    for (const { polygon, color, y, grade, weight } of patches) {
      const poly = clip(polygon, bounds);
      for (let i = 2; i < poly.length; i++) {
        const a = poly[0]!, b = poly[i - 1]!, c = poly[i]!;
        const winding = area(a,b,c);
        if (Math.abs(winding) < 1e-5) continue;
        for (const q of winding > 0 ? [a,c,b] : [a,b,c]) {
          positions.push(q.x, y, q.z); rgb.push(...color); finish.push(grade + weight(q)); frame.push(0,0);
        }
      }
    }
    const pads = tufts.size ? [...parking, ...parkingPads].map(site => rangeOf(site.pad)) : [];
    for (const tuft of tufts)
      if (!pads.some(pad => hasPlanarOverlap(tuft.range, pad)))
        appendDetails(tuft.triangles);
  }
  phaseEnded?.('foundations');
  const parkedColliders: NonNullable<IslandMesh['parkedColliders']>[number][] = [];
  // Render the same fallback with optional independently owned physics.
  // Vehicle art is asynchronous, so reserve a visible shell until the GLB arrives.
  if (physics) for (const site of [...parking, ...parkingPads]) {
    const [a,b,c,d] = site.pad as readonly [Point,Point,Point,Point];
    for (const q of [a,c,b,a,d,c]) {
      positions.push(q.x,.025,q.z);
      rgb.push(...colors.road); finish.push(FINISH.asphalt); frame.push(0,0);
    }
    if (parkingPads.includes(site)) continue;
    const fallbackPositions: number[] = [], fallbackColors: number[] = [];
    const lower = site.pose.position[1], upper = lower + site.scale * site.definition.size[1];
    const triangle = (a: Point, ay: number, b: Point, by: number, c: Point, cy: number) => {
      fallbackPositions.push(a.x,ay,a.z,b.x,by,b.z,c.x,cy,c.z);
      for (let n=0;n<3;n++) fallbackColors.push(...colors.approach);
      if (!splitParking) indices.push(vertex(a,ay),vertex(b,by),vertex(c,cy));
    };
    for (let j=0;j<4;j++) {
      const a=site.body[j]!, b=site.body[(j+1)%4]!;
      triangle(a,lower,a,upper,b,lower);
      triangle(b,lower,a,upper,b,upper);
    }
    const [v,w,x,y] = site.body as readonly [Point,Point,Point,Point];
    triangle(v,upper,x,upper,w,upper);
    triangle(v,upper,y,upper,x,upper);
    fallbacks.set(site.id, { positions: fallbackPositions, colors: fallbackColors });
    if (splitParking) parkedColliders.push({ id: site.id, shape: { vertices: new Float32Array(fallbackPositions),
      indices: Uint32Array.from({ length: fallbackPositions.length / 3 }, (_, i) => i) } });
  }
  phaseEnded?.('parking');
  const mesh: IslandMesh = { positions:new Float32Array(positions), colors:new Float32Array(rgb),
    ...(physics ? { finish: new Float32Array(finish), frame: new Float32Array(frame) } : {}),
    ...(fallbacks.size ? { fallbacks: Array.from(fallbacks, ([id, data]) => ({ id,
      positions: new Float32Array(data.positions), colors: new Float32Array(data.colors), ...(data.finish ? { finish: new Float32Array(data.finish) } : {}) })) } : {}),
    ...(ownsLighthouse ? { lighthouse:true as const } : {}),
    ...(ownsAirport ? { airport:true as const } : {}),
    ...(skylineUpper.size ? { skylineUpper: [...skylineUpper].filter(([,v])=>v.positions.length).map(([id,v])=>({
      id,positions:new Float32Array(v.positions),colors:new Float32Array(v.colors),finish:new Float32Array(v.finish),
    })) } : {}),
    ...(fuelCanopy.positions.length ? { fuelCanopy: { positions: new Float32Array(fuelCanopy.positions),
      colors: new Float32Array(fuelCanopy.colors) } } : {}),
    ...(parkedColliders.length ? { parkedColliders } : {}),
    ...(vehicleIndices.length ? {vehicleBarrier:{vertices:new Float32Array(vehicleVertices),indices:new Uint32Array(vehicleIndices)}} : {}),
    collider:indices.length?{vertices:new Float32Array(vertices),indices:new Uint32Array(indices)}:null };
  phaseEnded?.('pack');
  return mesh;
}

/** Tile-independent ground outlines for a small north-up map; omit paint and deck seams. */
export function getIslandMapLayers(): readonly { readonly kind: IslandSurface | 'shallows'; readonly polygon: readonly Point[] }[] {
  return surfaces.flatMap((surface, index) => {
    const { shade, polygon, y } = surface;
    if (typeof y !== 'number' || shade === 'timberSeam') return [];
    const kind: IslandSurface | 'shallows' | undefined = shade === 'shelf' || shade === 'shallows' ? 'shallows' : surfaceKind(shade);
    return kind ? [{ kind, polygon, y, index }] : [];
  }).sort((a, b) => a.y - b.y || b.index - a.index)
    .map(({ kind, polygon }) => ({ kind, polygon }))
    // F123 pit sits below grade; paint rim dirt, then the lake.
    .concat([{ kind: 'dirt' as const, polygon: QUARRY.rim },
      { kind: 'water' as const, polygon: QUARRY.lake },
      // F127 hill footprint reads as a grass mound on the map.
      { kind: 'grass' as const, polygon: Array.from({ length: 36 },
        (_, i) => palmRidgePolar(i * Math.PI / 18, 1)) },
      // F128 levee ring and lake read as grass rim + water.
      { kind: 'grass' as const, polygon: Array.from({ length: 36 },
        (_, i) => reservoirPolar(i * Math.PI / 18, 1.05)) },
      { kind: 'water' as const, polygon: Array.from({ length: 36 },
        (_, i) => reservoirPolar(i * Math.PI / 18, .83)) }]);
}

/** F140 read-only source inventory of specialised, non-catalog detail art.
 * Copies snapshot these faces; no source handles are retained in a city.
 * Quarry shell is deliberately not exported: the v2 single water plane
 * cannot represent its independent lake level yet. */
export function originalCityDetailGroups() {
  const unique=(bands:ReadonlyMap<number, readonly BuildingTriangle[]>)=>[...new Set([...bands.values()].flat())];
  const walls=(edges:readonly Barrier[])=>edges.flatMap(([a,b])=>{
    const A:Vertex=[a.x,-.35,a.z],B:Vertex=[b.x,-.35,b.z],C:Vertex=[a.x,1.25,a.z],D:Vertex=[b.x,1.25,b.z];
    return [[A,B,C],[B,D,C]] as const;
  });
  const result:{id:string;faces:readonly BuildingTriangle[];collision?:readonly (readonly Vertex[])[]}[]=[
    {id:'dock-rails',faces:dockDetails,collision:walls(dockEdges)},
    ...bridgeDetails.map((group,i)=>({id:'bridge-rails-'+i,faces:group.triangles,
      collision:walls([ [p(group.bounds.min.x,group.bounds.min.z),p(group.bounds.max.x,group.bounds.min.z)],
        [p(group.bounds.min.x,group.bounds.max.z),p(group.bounds.max.x,group.bounds.max.z)] ])})),
    {id:'promenade-detail',faces:promenadeDetails},
    {id:'airport-detail',faces:airportDetails},
    {id:'farm-detail',faces:unique(farmDetails)},
    {id:'motel-detail',faces:unique(motelDetails)},
    {id:'hospital-detail',faces:unique(hospitalDetails)},
    {id:'portside-detail',faces:unique(portsideDetails)},
    {id:'wind-farm-detail',faces:unique(windFarmDetails)},
    {id:'coast-guard-detail',faces:unique(coastGuardDetails)},
    {id:'village-detail',faces:unique(villageDetails)},
    {id:'construction-detail',faces:unique(constructionDetails)},
    {id:'prison-detail',faces:unique(prisonDetails)},
    {id:'civic-detail',faces:unique(civicDetails)},
    {id:'public-parking-deck',faces:parkingDeckDetails,collision:parkingDeckCollision},
    {id:'waterfront-detail',faces:unique(waterfrontDetails)},
  ];
  return result.filter(g=>g.faces.length>0);
}
