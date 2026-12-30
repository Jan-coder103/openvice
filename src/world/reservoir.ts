import type { Vertex } from './building-art.ts';
import { ruralRoadCenter } from './east-island.ts';
import type { Bounds, Point } from './island.ts';
import type { SceneryPlacement } from './scenery.ts';
import { FINISH } from './surface-finish.ts';

/**
 * F128: Heron Reservoir on the empty south-east plain of the second
 * island, east of the quarry and the rural construction site, west
 * of Downtown. The plain was plain grass; nothing accepted was
 * replaced. Florida is flat, so the reservoir is a raised basin:
 * an organic levee ring (crest 3.35 m) holds the lake at 2.6 m,
 * and the south side is a higher dam (crest 4.35 m) with a gravel
 * crest road, guardrail, riprap faces and a concrete spillway
 * chute dropping to a stilling pool and an outflow channel that
 * runs south to the coast. Downstream ground stays at grade, so
 * the water level difference reads from the dam crest.
 *
 * One analytic height field drives the shell geometry, collision,
 * drive/exit support, teleport/save landing and surface
 * classification, like the F123 quarry and F127 hill fields. The
 * north shore carries a timber fishing jetty (F088 spot) with a
 * moored boat for off-sea boating; the levee crest is a shore
 * path all the way round, and a dirt ramp climbs from the parking
 * apron to the crest so cars can reach the dam road. The boat is
 * contained by the levee: it cannot leave the reservoir, and sea
 * boats cannot enter (teleport checks the water level too).
 */
const pt = (x: number, z: number): Point => ({ x, z });
const rect = (l: number, r: number, n: number, s: number) =>
  [pt(l, n), pt(r, n), pt(r, s), pt(l, s)];
const octagon = (cx: number, cz: number, radius: number): readonly Point[] =>
  Array.from({ length: 8 }, (_, i) => {
    const angle = Math.PI / 8 + i * Math.PI / 4;
    return pt(cx + Math.cos(angle) * radius, cz + Math.sin(angle) * radius);
  });
const blob = (cx: number, cz: number, rx: number, rz: number,
  phase: number): readonly Point[] =>
  Array.from({ length: 14 }, (_, i) => {
    const angle = i * Math.PI / 7;
    const wobble = 1 + .07 * Math.sin(3 * angle + phase)
      + .045 * Math.sin(5 * angle + phase * 2.7);
    return pt(cx + Math.cos(angle) * rx * wobble,
      cz + Math.sin(angle) * rz * wobble);
  });
const footprint = (a: Point, b: Point, w: number): readonly Point[] => {
  const scale = w / Math.hypot(b.x - a.x, b.z - a.z);
  const dx = -(b.z - a.z) * scale, dz = (b.x - a.x) * scale;
  return [pt(a.x + dx, a.z + dz), pt(a.x - dx, a.z - dz),
    pt(b.x - dx, b.z - dz), pt(b.x + dx, b.z + dz)];
};

export const RESERVOIR_CENTER = pt(996, -38);
const RX = 42, RZ = 38;
export const RESERVOIR_WATER_Y = 2.6;
export const RESERVOIR_CREST_Y = 3.35;
export const RESERVOIR_DAM_Y = 4.35;
const BED_Y = .85;
/** Swim capsule centre in the reservoir (sea level uses +0.35). */
export const RESERVOIR_SWIM_CENTER_Y = RESERVOIR_WATER_Y + .48;
const SPILLWAY_THETA = 1.12;

/** Irregular contour radius factor: lobes, never a rectangle. */
const rimWobble = (theta: number) => 1 + .08 * Math.sin(3 * theta + 2.2)
  + .05 * Math.sin(5 * theta + .6) + .035 * Math.sin(8 * theta + 4.4);
/** Point on the contour scaled by k (1 = crest outer edge). */
export function reservoirPolar(theta: number, k: number): Point {
  const wobble = rimWobble(theta);
  return pt(RESERVOIR_CENTER.x + Math.cos(theta) * RX * wobble * k,
    RESERVOIR_CENTER.z + Math.sin(theta) * RZ * wobble * k);
}
function polarOf(p: Point): { theta: number; k: number } {
  const dx = p.x - RESERVOIR_CENTER.x, dz = p.z - RESERVOIR_CENTER.z;
  const theta = Math.atan2(dz / RZ, dx / RX);
  const wobble = rimWobble(theta);
  const rx = Math.cos(theta) * RX * wobble, rz = Math.sin(theta) * RZ * wobble;
  const k = (dx * rx + dz * rz) / (rx * rx + rz * rz);
  return { theta, k };
}
const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
/** Dam sector weight: 1 on the south arc, 0 on the levee ring. */
export function reservoirDamFactor(theta: number): number {
  let t = theta;
  while (t > Math.PI) t -= 2 * Math.PI;
  while (t < -Math.PI) t += 2 * Math.PI;
  if (t <= 0) return 0;
  return smooth((1.28 - Math.abs(t - Math.PI / 2)) / .55);
}
const crestYAt = (theta: number) =>
  RESERVOIR_CREST_Y + (RESERVOIR_DAM_Y - RESERVOIR_CREST_Y)
    * reservoirDamFactor(theta)
    // Spillway notch: the crest dips where the chute crosses.
    - .45 * Math.exp(-((theta - SPILLWAY_THETA) ** 2) / .012);
/** Contour scale where the inner slope crosses the water level. */
export const reservoirWaterK = (theta: number) =>
  .825 + .01 * reservoirDamFactor(theta);

/**
 * Access ramp from the parking apron up the north-west levee face
 * to the crest path. The bench is blended into the height field
 * like the Palm Ridge switchback, so cars climb at ~12% and the
 * cross-slope stays flat.
 */
const rampFoot = pt(985, -102);
const rampTop = reservoirPolar(-2.2, .94);
function rampBlend(p: Point): { distance: number; height: number } {
  const dx = rampTop.x - rampFoot.x, dz = rampTop.z - rampFoot.z;
  const t = Math.max(0, Math.min(1,
    ((p.x - rampFoot.x) * dx + (p.z - rampFoot.z) * dz) / (dx * dx + dz * dz)));
  const near = pt(rampFoot.x + dx * t, rampFoot.z + dz * t);
  return { distance: Math.hypot(p.x - near.x, p.z - near.z),
    height: RESERVOIR_CREST_Y * smooth(t) };
}

/** Analytic basin height at a point; 0 outside the levee foot. */
export function reservoirHeightAt(p: Point): number {
  const { theta, k } = polarOf(p);
  const dam = reservoirDamFactor(theta);
  const crest = crestYAt(theta);
  let height: number;
  if (k <= .70) height = BED_Y;
  else if (k < .88) {
    // Inner slope: gentle sand shore on the levee ring, steep
    // riprap face against the dam.
    const start = .70 + .08 * dam;
    height = k <= start ? BED_Y
      : BED_Y + (crest - BED_Y) * smooth((k - start) / (.88 - start));
  } else if (k <= 1.0) height = crest;
  else {
    const run = .17 - .05 * dam;
    height = k >= 1 + run ? 0 : crest * (1 - smooth((k - 1) / run));
  }
  const ramp = rampBlend(p);
  if (ramp.distance < 6) {
    const weight = 1 - smooth((ramp.distance - 2.6) / 3.4);
    height += (ramp.height - height) * weight;
  }
  return height;
}
export const insideReservoir = (p: Point): boolean =>
  polarOf(p).k < 1.18 || rampBlend(p).distance < 3.4;
/** True on the dam crest road (south arc plateau). */
export function onReservoirDam(p: Point): boolean {
  const { theta, k } = polarOf(p);
  return reservoirDamFactor(theta) > .55 && k >= .86 && k <= 1.02;
}
export const insideReservoirWater = (p: Point): boolean => {
  const { theta, k } = polarOf(p);
  return k < reservoirWaterK(theta);
};

// Access: dirt track south from the rural south road to the
// parking apron north-west of the levee, east of the rural
// construction yard; apron tongue to the ramp foot, joined
// without a grass gap.
const roadZ = ruralRoadCenter(990, 1);
const accessTrack = footprint(pt(990, roadZ - 2), pt(990, -104), 2.4);
const parking = { l: 954, r: 998, n: -112, s: -94 };
const bays = [963, 966.6, 970.2, 973.8, 977.4, 981].map((x, i) =>
  ({ x, z: -107.5, w: 3.2, len: 6, accessible: i === 5 }));
const parkedCars = [
  { id: 'visitor-pickup', model: 'suburban-pickup-truck-d15ea2', bay: 1, halfW: .84, halfL: 2.35 },
  { id: 'visitor-hatch', model: 'boxy-delivery-van-a3ceae', bay: 3, halfW: .88, halfL: 2.52 },
] as const;
const sign = { x: 996.5, z: roadZ + 7 };
// Picnic shelter on the west apron, clear of the bays and lane.
const shelter = { x: 958.5, z: -98 };
const picnicTables = [pt(955, -95.5), pt(962, -95.5)] as const;

// Fishing jetty on the north shore: timber deck from the crest
// path out over the water, boat moored along its east side.
const jetty = { l: 998.6, r: 1001.4, n: -76.5, s: -57, y: 3.05 };
const jettyPolygon = rect(jetty.l, jetty.r, jetty.n, jetty.s);
const fishingStand = pt(999.2, -58.4);
const fishingWater = pt(1000, -53);
const boatBerth = { x: 1002.8, y: RESERVOIR_WATER_Y - .32, z: -60.5 };
const boatBoarding = pt(1000, -60.5);
const infoBoard = pt(996.6, -75.4);

// Spillway chute, stilling pool and outflow channel to the coast.
const spillwayTop = reservoirPolar(SPILLWAY_THETA, .90);
const spillwayFoot = reservoirPolar(SPILLWAY_THETA, 1.24);
const poolCenter = reservoirPolar(SPILLWAY_THETA, 1.34);
const pool = blob(poolCenter.x, poolCenter.z, 7, 5, 2.4);
const poolSand = blob(poolCenter.x, poolCenter.z, 9, 6.6, 2.4);
const channel: readonly Point[] = [
  pt(poolCenter.x + 2, poolCenter.z + 4), pt(1035, 30),
  pt(1030, 50), pt(1028, 78),
];
// Footbridge over the channel and a downstream path from the dam
// foot east end to the pool viewpoint.
const bridge = { x: 1033.5, z: 24, y: .55 };
const downstreamPath: readonly Point[] = [
  reservoirPolar(.75, 1.16), pt(1040, 8), pt(1038, 20), pt(1036.5, bridge.z),
];

// Benches: north crest and jetty facing the water, dam viewpoint
// facing north over the lake. Yaw convention: direction of facing.
const benchAt = (at: Point, y: number) => ({
  x: at.x, z: at.z, y,
  yaw: Math.atan2(RESERVOIR_CENTER.x - at.x, RESERVOIR_CENTER.z - at.z),
});
const benches = [
  benchAt(pt(992.5, -74.8), RESERVOIR_CREST_Y),
  benchAt(pt(999.0, -73.5), jetty.y),
  benchAt(reservoirPolar(.75, .94), crestYAt(.75)),
] as const;
// Lamp posts: parking, jetty root/end, dam crest, spillway, pool.
const lamps: readonly { at: Point; base: number }[] = [
  { at: pt(994, -96), base: 0 },
  { at: pt(998.9, -75.8), base: jetty.y },
  { at: pt(1001.1, -61.6), base: jetty.y },
  ...[.7, 1.57, 2.45].map(theta => {
    const at = reservoirPolar(theta, 1.01);
    return { at, base: reservoirHeightAt(at) };
  }),
  { at: pt(poolCenter.x - 7.5, poolCenter.z - 2), base: 0 },
];
// Rocks: riprap boulders at the dam foot and along the channel.
const rocks = [
  ...[.62, .85, 1.42, 1.75, 2.1, 2.5].map((theta, i) => {
    const at = reservoirPolar(theta, 1.16);
    return { at, r: 1.0 + (i % 3) * .25, h: 1.1 + (i % 2) * .4, base: 0 };
  }),
  { at: pt(1030, 38), r: 1.5, h: .9, base: 0 },
  { at: pt(1034, 58), r: 1.8, h: 1.1, base: 0 },
] as const;
// Guardrail along the dam crest outer edge.
const guardRuns = Array.from({ length: 22 }, (_, i) => {
  const a = .42 + i * (Math.PI - .84) / 22;
  const b = .42 + (i + 1) * (Math.PI - .84) / 22;
  return { a: reservoirPolar(a, 1.0), b: reservoirPolar(b, 1.0),
    base: Math.min(crestYAt(a), crestYAt(b)) };
});

interface ReservoirSolid {
  readonly corners: readonly Point[];
  readonly height: number;
  readonly base?: number;
}
const wall = (l: number, r: number, n: number, s: number,
  height: number, base?: number): ReservoirSolid =>
  ({ corners: rect(l, r, n, s), height, ...(base === undefined ? {} : { base }) });
const solids: readonly ReservoirSolid[] = [
  // Jetty deck top is walkable; rails solid with an east boarding
  // gap beside the moored boat and an open fishing end.
  { corners: jettyPolygon, height: jetty.y, base: jetty.y - .5 },
  { corners: footprint(pt(jetty.l + .1, jetty.n), pt(jetty.l + .1, jetty.s), .08),
    height: jetty.y + .95, base: jetty.y },
  { corners: footprint(pt(jetty.r - .1, jetty.n), pt(jetty.r - .1, -64), .08),
    height: jetty.y + .95, base: jetty.y },
  { corners: footprint(pt(jetty.r - .1, -57.5), pt(jetty.r - .1, jetty.s), .08),
    height: jetty.y + .95, base: jetty.y },
  ...benches.map(bench => {
    const dx = Math.cos(bench.yaw), dz = -Math.sin(bench.yaw);
    return { corners: footprint(
      pt(bench.x - dx * .88, bench.z - dz * .88),
      pt(bench.x + dx * .88, bench.z + dz * .88), .34),
      height: bench.y + .92, base: bench.y };
  }),
  wall(infoBoard.x - .9, infoBoard.x + .9, infoBoard.z - .12, infoBoard.z + .12,
    RESERVOIR_CREST_Y + 1.5, RESERVOIR_CREST_Y),
  ...lamps.map(lamp => wall(lamp.at.x - .11, lamp.at.x + .11,
    lamp.at.z - .11, lamp.at.z + .11, lamp.base + 4.2, lamp.base)),
  ...guardRuns.map(run => ({ corners: footprint(run.a, run.b, .09),
    height: run.base + .78, base: run.base })),
  // Spillway side walls follow the chute down the dam face.
  ...[-2.6, 2.6].flatMap(side => Array.from({ length: 5 }, (_, i) => {
    const t0 = i / 5, t1 = (i + 1) / 5;
    const at = (t: number) => {
      const p = reservoirPolar(SPILLWAY_THETA, .90 + .34 * t);
      const dx = -(spillwayFoot.z - spillwayTop.z);
      const dz = spillwayFoot.x - spillwayTop.x;
      const len = Math.hypot(dx, dz);
      return pt(p.x + dx / len * side, p.z + dz / len * side);
    };
    const base = 3.9 + (.3 - 3.9) * t1;
    return { corners: footprint(at(t0), at(t1), .22),
      height: base + 1.0, base };
  })),
  // Footbridge deck and rails over the outflow channel.
  { corners: rect(bridge.x - 3.4, bridge.x + 3.4, bridge.z - 1.1, bridge.z + 1.1),
    height: bridge.y, base: bridge.y - .3 },
  ...[-1, 1].map(side => ({ corners: footprint(
    pt(bridge.x - 3.4, bridge.z + side * 1.0),
    pt(bridge.x + 3.4, bridge.z + side * 1.0), .08),
    height: bridge.y + .9, base: bridge.y })),
  // Picnic shelter posts and tables on the apron.
  ...[-2.6, 2.6].flatMap(dx => [-1.8, 1.8].map(dz =>
    wall(shelter.x + dx - .11, shelter.x + dx + .11,
      shelter.z + dz - .11, shelter.z + dz + .11, 2.6))),
  ...picnicTables.map(table =>
    wall(table.x - 1, table.x + 1, table.z - .55, table.z + .55, .78)),
  wall(sign.x - .14, sign.x + .14, sign.z - .14, sign.z + .14, 2.6),
  ...parkedCars.map(car => { const bay = bays[car.bay]!; return wall(
    bay.x - car.halfW, bay.x + car.halfW,
    bay.z - car.halfL, bay.z + car.halfL, 1.9); }),
  ...rocks.map(rock => ({
    corners: octagon(rock.at.x, rock.at.z, rock.r * .8),
    height: rock.base + rock.h, base: rock.base,
  })),
];

const waterFan = Array.from({ length: 48 }, (_, i) => {
  const a = i * Math.PI / 24, b = (i + 1) * Math.PI / 24;
  return { polygon: [RESERVOIR_CENTER,
    reservoirPolar(a, reservoirWaterK(a)),
    reservoirPolar(b, reservoirWaterK(b))],
    shade: 'shallows' as const, y: RESERVOIR_WATER_Y };
});

export const RESERVOIR = {
  name: 'Heron Reservoir',
  center: RESERVOIR_CENTER,
  waterY: RESERVOIR_WATER_Y,
  crestY: RESERVOIR_CREST_Y,
  damY: RESERVOIR_DAM_Y,
  jetty, fishingStand, fishingWater, boatBerth, boatBoarding,
  parking, bays, sign, shelter, benches, lamps, rocks,
  spillwayTop, spillwayFoot, poolCenter, pool, channel, bridge,
  rampFoot, rampTop,
  damViewpoint: reservoirPolar(.75, .94),
  bounds: { min: pt(932, roadZ - 6), max: pt(1074, 84) } as Bounds,
  viewBounds: { min: pt(918, -178), max: pt(1088, 96) } as Bounds,
  surfaces: [
    { polygon: accessTrack, shade: 'dirt' as const, y: .014 },
    // One gravel apron: parking, picnic ground and the tongue east
    // to the ramp foot, joined without a grass gap.
    { polygon: rect(parking.l, parking.r, parking.n, parking.s),
      shade: 'gravel' as const, y: .013 },
    { polygon: rect(978, 994, -106, -90), shade: 'gravel' as const, y: .012 },
    // Bay paint at road-paint height (.054), above the gravel
    // render height, or the lines sink under the apron (F124).
    ...bays.flatMap(bay => [
      ...[-bay.w / 2, bay.w / 2].map(dx => ({
        polygon: rect(bay.x + dx - .09, bay.x + dx + .09,
          bay.z - bay.len / 2, bay.z + bay.len / 2),
        shade: 'line' as const, y: .054 })),
      { polygon: rect(bay.x - bay.w / 2, bay.x + bay.w / 2,
          bay.z + bay.len / 2 - .18, bay.z + bay.len / 2),
        shade: 'line' as const, y: .054 },
    ]),
    // Accessible bay: blue field, empty, nearest the ramp path.
    { polygon: rect(bays[5]!.x - 1.5, bays[5]!.x + 1.5,
        bays[5]!.z - 2.9, bays[5]!.z + 2.9),
      shade: 'promenadeEdge' as const, y: .03 },
    // Lake surface (F091 shallows) as a fan over the basin.
    ...waterFan,
    // Stilling pool and outflow channel: sand banks, dirt bed and
    // a narrow wet stream strip down to the coast.
    { polygon: poolSand, shade: 'beach' as const, y: .04 },
    { polygon: pool, shade: 'shallows' as const, y: .07 },
    ...channel.slice(1).flatMap((b, i) => [
      { polygon: footprint(channel[i]!, b, 2.3),
        shade: 'dirt' as const, y: .012 },
      { polygon: footprint(channel[i]!, b, .85),
        shade: 'shallows' as const, y: .03 },
    ]),
    ...downstreamPath.slice(1).map((b, i) => ({
      polygon: footprint(downstreamPath[i]!, b, 1.1),
      shade: 'dirt' as const, y: .013,
    })),
  ],
  solids,
  /** Inspect spawns: parking apron, dam crest viewpoint, jetty. */
  preview: pt(972, -99),
  previewDam: reservoirPolar(.84, .94),
  previewJetty: pt(1000, -70),
} as const;

export const RESERVOIR_PLACEMENTS: readonly SceneryPlacement[] = [
  ...benches.map((bench, i) => ({
    id: `reservoir:bench-${i}`, model: 'park-bench-dc8b62' as const,
    yaw: bench.yaw, position: [bench.x, bench.y, bench.z] as const,
    scale: [1, 1, 1] as const,
    bounds: { min: { x: bench.x - 1, z: bench.z - 1 },
      max: { x: bench.x + 1, z: bench.z + 1 } },
  })),
  ...parkedCars.map(car => { const bay = bays[car.bay]!; return {
    id: `reservoir:${car.id}`, model: car.model,
    yaw: 0, position: [bay.x, .027, bay.z] as const,
    scale: [.84, .84, .84] as const,
    bounds: { min: { x: bay.x - car.halfW - .12, z: bay.z - car.halfL - .12 },
      max: { x: bay.x + car.halfW + .12, z: bay.z + car.halfL + .12 } },
  }; }),
];

/**
 * Authored palms and bushes on the outer levee slopes and around
 * the pool, clear of the ramp, jetty, dam road and spillway.
 * vegetation.ts turns them into plantings at analytic height.
 */
export const RESERVOIR_PLANTINGS: readonly {
  readonly id: string;
  readonly model: 'palm-tree-a307da' | 'bush-8bb596' | 'tropical-fern-bush-c70147';
  readonly origin: Point;
  readonly height: number;
  readonly scale: number;
  readonly yaw: number;
}[] = [
  ...[
    [-2.55, 1.1, .85], [-1.95, 1.12, .78], [-1.25, 1.1, .9],
    [-.55, 1.12, .8], [.05, 1.1, .88], [2.35, 1.14, .72],
  ].map(([theta, k, scale], i) => {
    const origin = reservoirPolar(theta!, k!);
    return { id: `reservoir:palm-${i}`, model: 'palm-tree-a307da' as const,
      origin, height: reservoirHeightAt(origin), scale: scale!,
      yaw: i * 2.399 };
  }),
  { id: 'reservoir:palm-6', model: 'palm-tree-a307da' as const,
    origin: pt(poolCenter.x - 10, poolCenter.z + 5), height: 0,
    scale: .82, yaw: 1.3 },
  ...[
    [-2.15, 1.08], [-1.6, 1.13], [-.85, 1.08], [-.2, 1.13], [.25, 1.1],
  ].map(([theta, k], i) => {
    const origin = reservoirPolar(theta!, k!);
    return { id: `reservoir:bush-${i}`,
      model: (i % 2 ? 'tropical-fern-bush-c70147' : 'bush-8bb596') as
        'bush-8bb596' | 'tropical-fern-bush-c70147',
      origin, height: reservoirHeightAt(origin), scale: 1.3,
      yaw: i * 1.7 };
  }),
];

export function insideReservoirSolid(p: Point, padding: number): boolean {
  const { min, max } = RESERVOIR.bounds;
  if (p.x < min.x - padding || p.x > max.x + padding
    || p.z < min.z - padding || p.z > max.z + padding) return false;
  // Deck/crest-height solids are stood on, not inside a building.
  return solids.some(s => (s.base ?? 0) < 2.4
    && !((s.base ?? 0) > 0 && s.height - (s.base ?? 0) <= .55)
    && s.corners.every((a, i) => {
      const b = s.corners[(i + 1) % s.corners.length]!;
      return (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)
        >= -padding * Math.hypot(b.x - a.x, b.z - a.z);
    }));
}

/** Analytic drive support from the basin height field. Falls down
 * a face are allowed; climbing one is not, so a car at grade never
 * teleports onto the crest or into the lake bed. */
export function reservoirDriveSupport(p: Point, previous: number): number | null {
  if (!insideReservoir(p)) return null;
  const height = reservoirHeightAt(p);
  return height <= previous + 1.35 ? height : null;
}

/** Exit probes use the crest/shore height the car occupies. */
export function reservoirUpperSupport(p: Point, current: number): number | null {
  if (!insideReservoir(p)) return null;
  const height = reservoirHeightAt(p);
  return Math.abs(height - current) < 1.6 ? height : null;
}

/** Surface classification inside the basin; null outside it. */
export function reservoirSurfaceAt(p: Point):
  { kind: 'asphalt' | 'dirt' | 'concrete' | 'grass' | 'sand' | 'wood' | 'water';
    y: number } | null {
  if (p.x >= jetty.l && p.x <= jetty.r && p.z >= jetty.n && p.z <= jetty.s)
    return { kind: 'wood', y: jetty.y };
  if (Math.abs(p.x - bridge.x) <= 3.4 && Math.abs(p.z - bridge.z) <= 1.1)
    return { kind: 'wood', y: bridge.y };
  const { theta, k } = polarOf(p);
  if (k < reservoirWaterK(theta))
    return { kind: 'water', y: RESERVOIR_WATER_Y };
  if (k >= 1.18 && rampBlend(p).distance >= 2.8) return null;
  const height = reservoirHeightAt(p);
  if (rampBlend(p).distance < 2.8 && k > .9)
    return { kind: 'dirt', y: height };
  if (k >= .88 && k <= 1.0) return { kind: 'dirt', y: height };
  if (k < .88) {
    // Sand swim shore on the levee ring; riprap against the dam.
    return reservoirDamFactor(theta) > .5
      ? { kind: 'dirt', y: height } : { kind: 'sand', y: height };
  }
  return { kind: 'grass', y: height };
}

type Face = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number) => void;
type Collide = (a: Vertex, b: Vertex, c: Vertex) => void;

// 3x5 pixel glyphs for the entrance sign.
const GLYPHS: Record<string, readonly string[]> = {
  H: ['101', '101', '111', '101', '101'], E: ['111', '100', '110', '100', '111'],
  R: ['110', '101', '110', '101', '101'], O: ['111', '101', '101', '101', '111'],
  N: ['101', '111', '111', '101', '101'], S: ['111', '100', '111', '001', '111'],
  V: ['101', '101', '101', '101', '010'], I: ['111', '010', '010', '010', '111'],
  A: ['111', '101', '111', '101', '101'],
};

/** Basin shell, dam, jetty, spillway and site detail baked into
 * the tile mesh; the shell also emits collision. */
export function emitReservoir(emitFace: Face, collide?: Collide): void {
  const emit: Face = emitFace;
  const grass = '#86aa68', grassDark = '#73965a', grassPale = '#93b177',
    sand = '#e8d29a', bedSand = '#c9b183', riprap = '#8d8a80',
    riprapDark = '#716e63', gravel = '#b8ab90', dirt = '#b99568',
    concrete = '#c8cbc2', concreteDark = '#a9aca2', timber = '#b98653',
    timberDark = '#8a6238', steel = '#6d7a80', steelDark = '#4c565a',
    rockGrey = '#9a958a', rockDark = '#7c766b', foam = '#dff3ee';
  const quad = (a: Vertex, b: Vertex, c: Vertex, d: Vertex,
    color: string, finish?: number, solid = false) => {
    emit(a, b, c, color, finish); emit(a, c, d, color, finish);
    if (solid && collide) { collide(a, b, c); collide(a, c, d); }
  };
  const slab = (q: readonly Point[], lo: number, hi: number,
    c: string, top = c, finish?: number) => {
    const v = (p: Point, y: number): Vertex => [p.x, y, p.z];
    for (let i = 0; i < q.length; i++) {
      const a = q[i]!, b = q[(i + 1) % q.length]!;
      quad(v(a, lo), v(a, hi), v(b, hi), v(b, lo), c, finish);
    }
    for (let i = 2; i < q.length; i++)
      emit(v(q[0]!, hi), v(q[i]!, hi), v(q[i - 1]!, hi), top, finish);
    if (lo > .05)
      for (let i = 2; i < q.length; i++)
        emit(v(q[0]!, lo), v(q[i - 1]!, lo), v(q[i]!, lo), c);
  };
  const box = (l: number, r: number, n: number, s: number,
    lo: number, hi: number, c: string, top = c, finish?: number) =>
    slab(rect(l, r, n, s), lo, hi, c, top, finish);

  // Basin shell: polar grid over the height field. Bed and sand
  // shore inside, grass levee, dirt crest path, gravel dam crest
  // road and riprap dam faces. Both windings emit like the quarry
  // shell so slopes read from every camera side; collision matches.
  const SEGMENTS = 96;
  const RINGS = [0, .3, .55, .70, .78, .84, .88, .94, 1.0, 1.06, 1.12, 1.18];
  const vertexAt = (ring: number, i: number): Vertex => {
    const theta = i * 2 * Math.PI / SEGMENTS;
    const p = reservoirPolar(theta, RINGS[ring]!);
    return [p.x, reservoirHeightAt(p), p.z];
  };
  for (let ring = 0; ring < RINGS.length - 1; ring++) {
    for (let i = 0; i < SEGMENTS; i++) {
      const j = (i + 1) % SEGMENTS;
      const a = vertexAt(ring, i), b = vertexAt(ring, j);
      const c = vertexAt(ring + 1, j), d = vertexAt(ring + 1, i);
      const midK = (RINGS[ring]! + RINGS[ring + 1]!) / 2;
      const midTheta = (i + .5) * 2 * Math.PI / SEGMENTS;
      const mid = reservoirPolar(midTheta, midK);
      const dam = reservoirDamFactor(midTheta);
      const hash = Math.abs(Math.sin(i * 12.9898 + ring * 78.233)) % 1;
      let color: string, finish: number = FINISH.plain;
      if (midK < .70) { color = hash > .5 ? bedSand : sand; finish = FINISH.sand; }
      else if (midK < .88) {
        color = dam > .5 ? (hash > .5 ? riprap : riprapDark)
          : (hash > .45 ? sand : bedSand);
        finish = dam > .5 ? FINISH.dirt : FINISH.sand;
      } else if (midK <= 1.0) {
        color = dam > .5 ? (hash > .5 ? gravel : '#aa9c80')
          : (hash > .5 ? dirt : '#a37f52');
        finish = FINISH.dirt;
      } else if (dam > .5 && midK < 1.12) {
        color = hash > .5 ? riprap : riprapDark; finish = FINISH.dirt;
      } else {
        color = hash > .66 ? grassPale : hash > .33 ? grass : grassDark;
      }
      if (rampBlend(mid).distance < 2.7 && midK > .9) {
        color = hash > .5 ? dirt : '#a37f52'; finish = FINISH.dirt;
      }
      quad(a, d, c, b, color, finish, true);
      quad(a, b, c, d, color, finish, true);
    }
  }
  // Ripple rings on the lake surface, broken arcs near the shore.
  for (const [k, phase] of [[.62, 0], [.74, 2.1], [.80, 4.2]] as const) {
    for (let i = 0; i < 64; i++) {
      if (Math.sin(i * 1.7 + phase) < .15) continue;
      const a0 = i * Math.PI / 32, a1 = (i + 1) * Math.PI / 32;
      const p = (theta: number, kk: number): Vertex => {
        const q = reservoirPolar(theta, kk);
        return [q.x, RESERVOIR_WATER_Y + .02, q.z];
      };
      quad(p(a0, k), p(a1, k), p(a1, k + .012), p(a0, k + .012), foam);
    }
  }

  // Dam crest road centre dashes and outer guardrail.
  for (let theta = .5; theta < Math.PI - .45; theta += .14) {
    const a = reservoirPolar(theta, .94), b = reservoirPolar(theta + .07, .94);
    const y = Math.min(crestYAt(theta), crestYAt(theta + .07)) + .02;
    slab(footprint(a, b, .09), y, y + .015, '#f4ecd8', '#f4ecd8');
  }
  for (const run of guardRuns) {
    const length = Math.hypot(run.b.x - run.a.x, run.b.z - run.a.z);
    const count = Math.max(1, Math.round(length / 1.8));
    for (let i = 0; i <= count; i++) {
      const x = run.a.x + (run.b.x - run.a.x) * i / count;
      const z = run.a.z + (run.b.z - run.a.z) * i / count;
      const base = reservoirHeightAt(pt(x, z));
      box(x - .055, x + .055, z - .055, z + .055,
        base, base + .78, steelDark, steel);
    }
    for (const lift of [.38, .7])
      slab(footprint(run.a, run.b, .04), run.base + lift,
        run.base + lift + .07, steel, '#93a5ab');
  }

  // Spillway: segmented concrete chute from the crest notch down
  // the dam face, side walls, and a wet strip down its centre.
  const chuteAt = (t: number, side: number): Point => {
    const p = reservoirPolar(SPILLWAY_THETA, .90 + .34 * t);
    const dx = -(spillwayFoot.z - spillwayTop.z);
    const dz = spillwayFoot.x - spillwayTop.x;
    const len = Math.hypot(dx, dz);
    return pt(p.x + dx / len * side, p.z + dz / len * side);
  };
  for (let i = 0; i < 6; i++) {
    const t0 = i / 6, t1 = (i + 1) / 6;
    const y0 = 3.9 + (.3 - 3.9) * t0, y1 = 3.9 + (.3 - 3.9) * t1;
    quad([chuteAt(t0, -2.5).x, y0, chuteAt(t0, -2.5).z],
      [chuteAt(t0, 2.5).x, y0, chuteAt(t0, 2.5).z],
      [chuteAt(t1, 2.5).x, y1, chuteAt(t1, 2.5).z],
      [chuteAt(t1, -2.5).x, y1, chuteAt(t1, -2.5).z],
      i % 2 ? concrete : concreteDark, FINISH.concrete, true);
    quad([chuteAt(t0, -1.1).x, y0 + .04, chuteAt(t0, -1.1).z],
      [chuteAt(t0, 1.1).x, y0 + .04, chuteAt(t0, 1.1).z],
      [chuteAt(t1, 1.1).x, y1 + .04, chuteAt(t1, 1.1).z],
      [chuteAt(t1, -1.1).x, y1 + .04, chuteAt(t1, -1.1).z],
      '#68cfc0');
    for (const side of [-2.6, 2.6])
      slab(footprint(chuteAt(t0, side), chuteAt(t1, side), .22),
        y1, Math.max(y0, y1) + .95, concreteDark, concrete, FINISH.concrete);
  }

  // Fishing jetty: deck planks, posts into the water, rails with
  // an east boarding gap, mooring bollards by the boat.
  slab(jettyPolygon, jetty.y - .28, jetty.y, timberDark, timber, FINISH.timber);
  for (let z = jetty.n + 1.1; z < jetty.s - .5; z += 1.1)
    box(jetty.l + .08, jetty.r - .08, z - .035, z + .035,
      jetty.y, jetty.y + .012, timberDark, timberDark, FINISH.timber);
  for (const x of [jetty.l + .25, jetty.r - .25])
    for (const z of [-74, -70, -66, -62])
      box(x - .11, x + .11, z - .11, z + .11, .6, jetty.y - .2,
        timberDark, timber, FINISH.timber);
  const rail = (a: Point, b: Point) => {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const count = Math.max(1, Math.round(length / 1.6));
    for (let i = 0; i <= count; i++) {
      const x = a.x + (b.x - a.x) * i / count, z = a.z + (b.z - a.z) * i / count;
      box(x - .055, x + .055, z - .055, z + .055,
        jetty.y, jetty.y + .95, timberDark, timber, FINISH.timber);
    }
    for (const lift of [.5, .9])
      slab(footprint(a, b, .045), jetty.y + lift, jetty.y + lift + .07,
        timber, timberDark, FINISH.timber);
  };
  rail(pt(jetty.l + .1, jetty.n), pt(jetty.l + .1, jetty.s));
  rail(pt(jetty.r - .1, jetty.n), pt(jetty.r - .1, -64));
  rail(pt(jetty.r - .1, -57.5), pt(jetty.r - .1, jetty.s));
  for (const z of [-64, -57.5])
    box(jetty.r - .32, jetty.r - .08, z - .12, z + .12,
      jetty.y, jetty.y + .42, steelDark, steel);
  // Info board at the jetty root with a pale map panel.
  box(infoBoard.x - .95, infoBoard.x + .95, infoBoard.z - .09, infoBoard.z + .09,
    RESERVOIR_CREST_Y + .55, RESERVOIR_CREST_Y + 1.5, timberDark, timber,
    FINISH.timber);
  box(infoBoard.x - .8, infoBoard.x + .8, infoBoard.z + .09, infoBoard.z + .14,
    RESERVOIR_CREST_Y + .68, RESERVOIR_CREST_Y + 1.38, '#e8dfc8', '#f4ecd8');
  box(infoBoard.x - .6, infoBoard.x + .1, infoBoard.z + .14, infoBoard.z + .17,
    RESERVOIR_CREST_Y + .95, RESERVOIR_CREST_Y + 1.2, '#3b98a0', '#68cfc0');

  // Footbridge over the outflow channel.
  slab(rect(bridge.x - 3.4, bridge.x + 3.4, bridge.z - 1.1, bridge.z + 1.1),
    bridge.y - .24, bridge.y, timberDark, timber, FINISH.timber);
  for (const x of [bridge.x - 3, bridge.x + 3])
    for (const z of [bridge.z - .85, bridge.z + .85])
      box(x - .11, x + .11, z - .11, z + .11, -.1, bridge.y - .2,
        timberDark, timber, FINISH.timber);
  for (const side of [-1, 1]) {
    railBridge(side);
  }
  function railBridge(side: number) {
    const a = pt(bridge.x - 3.4, bridge.z + side * 1.0);
    const b = pt(bridge.x + 3.4, bridge.z + side * 1.0);
    for (let i = 0; i <= 4; i++) {
      const x = a.x + (b.x - a.x) * i / 4;
      box(x - .055, x + .055, a.z - .055, a.z + .055,
        bridge.y, bridge.y + .9, timberDark, timber, FINISH.timber);
    }
    for (const lift of [.45, .84])
      slab(footprint(a, b, .045), bridge.y + lift, bridge.y + lift + .07,
        timber, timberDark, FINISH.timber);
  }

  // Lamp posts with lit heads (parking, jetty, dam, pool).
  for (const lamp of lamps) {
    box(lamp.at.x - .07, lamp.at.x + .07, lamp.at.z - .07, lamp.at.z + .07,
      lamp.base, lamp.base + 4.2, steelDark, steel);
    box(lamp.at.x - .42, lamp.at.x + .42, lamp.at.z - .13, lamp.at.z + .13,
      lamp.base + 4.2, lamp.base + 4.48, '#f2e3b3', '#f7ecc4',
      FINISH.windowLit);
  }
  // Rocks at the dam foot and along the channel.
  for (const rock of rocks) {
    slab(octagon(rock.at.x, rock.at.z, rock.r), rock.base - .2,
      rock.base + rock.h * .6, rockDark, rockGrey, FINISH.dirt);
    slab(octagon(rock.at.x, rock.at.z, rock.r * .62),
      rock.base + rock.h * .6, rock.base + rock.h, rockGrey, '#aaa498',
      FINISH.dirt);
  }
  // Picnic shelter: posts, pitched roof, tables with benches.
  for (const dx of [-2.6, 2.6]) for (const dz of [-1.8, 1.8])
    box(shelter.x + dx - .09, shelter.x + dx + .09,
      shelter.z + dz - .09, shelter.z + dz + .09, 0, 2.6, timberDark, timber);
  for (const side of [-1, 1]) {
    const eave: Vertex[] = [
      [shelter.x - 3.3, 2.6, shelter.z + side * 2.5],
      [shelter.x + 3.3, 2.6, shelter.z + side * 2.5]];
    const ridge: Vertex[] = [
      [shelter.x - 3.3, 3.45, shelter.z], [shelter.x + 3.3, 3.45, shelter.z]];
    quad(eave[0]!, eave[1]!, ridge[1]!, ridge[0]!, '#7a5a44', FINISH.timber);
    quad(eave[1]!, eave[0]!, ridge[0]!, ridge[1]!, '#8a6a48', FINISH.timber);
  }
  for (const table of picnicTables) {
    box(table.x - 1, table.x + 1, table.z - .5, table.z + .5,
      .68, .78, timber, timber, FINISH.timber);
    for (const dz of [-.85, .85])
      box(table.x - 1, table.x + 1, table.z + dz - .16, table.z + dz + .16,
        .4, .48, timberDark, timber, FINISH.timber);
    for (const dx of [-.8, .8])
      box(table.x + dx - .08, table.x + dx + .08, table.z - .45, table.z + .45,
        0, .68, timberDark, timber);
  }
  // Entrance sign beside the access track at the rural road, with
  // HERON RESERVOIR pixel letters on both faces.
  for (const dx of [-2.6, 2.6])
    box(sign.x + dx - .09, sign.x + dx + .09, sign.z - .09, sign.z + .09,
      0, 2.6, timberDark, timber);
  box(sign.x - 3.2, sign.x + 3.2, sign.z - .1, sign.z + .1,
    1.55, 2.75, '#1f4d5a', '#2a6373');
  const text = 'HERON RESERVOIR', cell = .1;
  const width = text.length * 4 * cell - cell;
  for (const face of [1, -1] as const) {
    [...text].forEach((ch, i) => {
      const glyph = GLYPHS[ch]; if (!glyph) return;
      glyph.forEach((row, ry) => [...row].forEach((bit, rx) => {
        if (bit !== '1') return;
        const along = (i * 4 + rx) * cell;
        const x = face > 0 ? sign.x - width / 2 + along
          : sign.x + width / 2 - along - cell;
        box(x, x + cell * .92,
          face > 0 ? sign.z + .1 : sign.z - .17,
          face > 0 ? sign.z + .17 : sign.z - .1,
          2.62 - (ry + 1) * cell, 2.62 - ry * cell, '#f4ecd8', '#f4ecd8');
      }));
    });
  }
}
