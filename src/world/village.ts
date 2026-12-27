import type { Vertex } from './building-art.ts';
import { ruralRoadCenter } from './east-island.ts';
import type { Bounds, Point } from './island.ts';
import type { SceneryPlacement } from './scenery.ts';
import { FINISH } from './surface-finish.ts';

/**
 * F125: Heron Village, the rural counterpoint to Downtown. Not a
 * row of houses along the country road: the village core sits
 * south of the rural north road (main street) east of the 792
 * crossing, built around a central green. A ring lane loops the
 * green, two curved side streets (west/east spokes) join it to
 * main street, and houses cluster on all four sides facing the
 * lanes and plaza at varied angles. Corner shop north-west faces
 * the green diagonally, chapel anchors the west side; the water tower
 * closes the east side. Reserve GLB houses/shop are scenery
 * placements with authored rotated solids here; lanes, green,
 * chapel, tower, gardens and signs are static tile-mesh art.
 */
const pt = (x: number, z: number): Point => ({ x, z });
const rect = (l: number, r: number, n: number, s: number) =>
  [pt(l, n), pt(r, n), pt(r, s), pt(l, s)];
const octagon = (cx: number, cz: number, radius: number): readonly Point[] =>
  Array.from({ length: 8 }, (_, i) => {
    const angle = Math.PI / 8 + i * Math.PI / 4;
    return pt(cx + Math.cos(angle) * radius, cz + Math.sin(angle) * radius);
  });
const ellipse = (cx: number, cz: number, rx: number, rz: number,
  count = 28): readonly Point[] => Array.from({ length: count }, (_, i) => {
    const angle = i * 2 * Math.PI / count;
    return pt(cx + Math.cos(angle) * rx, cz + Math.sin(angle) * rz);
  });
const footprint = (a: Point, b: Point, w: number): readonly Point[] => {
  const scale = w / Math.hypot(b.x - a.x, b.z - a.z);
  const dx = -(b.z - a.z) * scale, dz = (b.x - a.x) * scale;
  return [pt(a.x + dx, a.z + dz), pt(a.x - dx, a.z - dz),
    pt(b.x - dx, b.z - dz), pt(b.x + dx, b.z + dz)];
};
/** Ribbon quads along a curved centreline (side streets, paths). */
const ribbon = (path: readonly Point[], halfWidth: number) =>
  path.slice(1).map((b, i) => {
    const a = path[i]!;
    const back = path[Math.max(0, i - 1)]!, front = path[Math.min(path.length - 1, i + 2)]!;
    const len = Math.hypot(front.x - back.x, front.z - back.z);
    const dx = (front.z - back.z) * halfWidth / len;
    const dz = (back.x - front.x) * halfWidth / len;
    const bBack = a, bFront = path[Math.min(path.length - 1, i + 2)]!;
    const bLen = Math.hypot(bFront.x - bBack.x, bFront.z - bBack.z);
    const bx = (bFront.z - bBack.z) * halfWidth / bLen;
    const bz = (bBack.x - bFront.x) * halfWidth / bLen;
    return [pt(a.x + dx, a.z + dz), pt(b.x + bx, b.z + bz),
      pt(b.x - bx, b.z - bz), pt(a.x - dx, a.z - dz)];
  });
/** Ellipse ring quads between outer and inner radii. */
const ring = (cx: number, cz: number, rxo: number, rzo: number,
  rxi: number, rzi: number, count = 28): readonly (readonly Point[])[] =>
  Array.from({ length: count }, (_, i) => {
    const a0 = i * 2 * Math.PI / count, a1 = (i + 1) * 2 * Math.PI / count;
    const at = (rx: number, rz: number, a: number) =>
      pt(cx + Math.cos(a) * rx, cz + Math.sin(a) * rz);
    return [at(rxo, rzo, a0), at(rxo, rzo, a1), at(rxi, rzi, a1), at(rxi, rzi, a0)];
  });
const curve = (points: readonly Point[], steps = 6): readonly Point[] => {
  // Catmull-Rom through the authored knots, sampled for ribbons.
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!, p1 = points[i]!,
      p2 = points[i + 1]!, p3 = points[Math.min(points.length - 1, i + 2)]!;
    for (let s = i === 0 ? 0 : 1; s <= steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const axis = (a: number, b: number, c: number, d: number) =>
        .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2
          + (-a + 3 * b - 3 * c + d) * t3);
      out.push(pt(axis(p0.x, p1.x, p2.x, p3.x), axis(p0.z, p1.z, p2.z, p3.z)));
    }
  }
  return out;
};

export interface VillagePlot {
  readonly id: string;
  readonly model: SceneryPlacement['model'];
  readonly x: number;
  readonly z: number;
  /** Unit front direction the entrance faces (toward its lane). */
  readonly face: Point;
  /** Gate point where the front path meets lane/sidewalk/plaza. */
  readonly gate: Point;
  readonly halfX: number;
  readonly halfZ: number;
  readonly height: number;
  readonly scale: readonly [number, number, number];
  readonly hedge: string;
}
const E = pt(1, 0), W = pt(-1, 0), N = pt(0, -1);
const NE = pt(Math.SQRT1_2, -Math.SQRT1_2), NW = pt(-Math.SQRT1_2, -Math.SQRT1_2);
const SE = pt(Math.SQRT1_2, Math.SQRT1_2);
// Houses cluster west, south and east of the green; shop anchors
// the north-west corner, chapel the west side of the plaza.
const plots: readonly VillagePlot[] = [
  { id: 'village:house-1', model: 'colonial-house-d6f8fd', x: 808, z: -236, face: E, gate: pt(816, -236), halfX: 3, halfZ: 3.6, height: 6.4, scale: [1, .9, .9], hedge: '#4c7a45' },
  { id: 'village:house-2', model: 'modern-cube-house-453bc4', x: 820, z: -195, face: N, gate: pt(820, -204), halfX: 3.6, halfZ: 3.6, height: 5.7, scale: [.9, .9, .9], hedge: '#577f4a' },
  { id: 'village:house-3', model: 'split-level-house-40fe1a', x: 811, z: -205, face: NE, gate: pt(820, -213), halfX: 4.8, halfZ: 3.2, height: 5.8, scale: [.8, .8, .8], hedge: '#4c7a45' },
  { id: 'village:house-4', model: 'colonial-house-d6f8fd', x: 828, z: -198, face: N, gate: pt(828, -207), halfX: 3, halfZ: 3.6, height: 6.4, scale: [1, .9, .9], hedge: '#5d8a50' },
  { id: 'village:house-5', model: 'split-level-house-40fe1a', x: 845, z: -196.5, face: N, gate: pt(845, -205), halfX: 4.8, halfZ: 3.2, height: 5.8, scale: [.8, .8, .8], hedge: '#4c7a45' },
  { id: 'village:house-6', model: 'modern-cube-house-453bc4', x: 862, z: -198, face: N, gate: pt(862, -207), halfX: 3.6, halfZ: 3.6, height: 5.7, scale: [.9, .9, .9], hedge: '#577f4a' },
  { id: 'village:house-7', model: 'shopfront-house-43d94d', x: 876, z: -206, face: NW, gate: pt(867, -214), halfX: 3.6, halfZ: 3.6, height: 6.3, scale: [.9, .85, .9], hedge: '#5d8a50' },
  { id: 'village:house-8', model: 'colonial-house-d6f8fd', x: 880, z: -222, face: W, gate: pt(867, -222), halfX: 3, halfZ: 3.6, height: 6.4, scale: [1, .9, .9], hedge: '#4c7a45' },
  { id: 'village:house-9', model: 'split-level-house-40fe1a', x: 878, z: -238, face: W, gate: pt(868, -238), halfX: 4.8, halfZ: 3.2, height: 5.8, scale: [.8, .8, .8], hedge: '#577f4a' },
  { id: 'village:house-10', model: 'modern-cube-house-453bc4', x: 886, z: -231, face: W, gate: pt(875, -231), halfX: 3.6, halfZ: 3.6, height: 5.7, scale: [.9, .9, .9], hedge: '#5d8a50' },
  { id: 'village:shop', model: 'corner-shop-5aec8c', x: 828, z: -237, face: SE, gate: pt(835, -230), halfX: 4.2, halfZ: 4.2, height: 6.3, scale: [.95, .9, .95], hedge: '#4c7a45' },
];
const center = pt(843, -219);
const chapel = { x: 811, z: -219, face: E, halfX: 5.5, halfZ: 4.5, wall: 4.2, ridge: 7.4 };
const tower = { x: 887, z: -210, tankR: 3.4, tankLo: 13.5, tankHi: 17.5 };
const notice = { x: 832, z: -219 };
const signs = [
  { x: 814, z: ruralRoadCenter(814, -1) + 6.2 },
  { x: 872, z: ruralRoadCenter(872, -1) + 6.2 },
] as const;
const westLane = curve([pt(818, -248), pt(819, -239), pt(821, -231), pt(824, -224)]);
const eastLane = curve([pt(868, -252), pt(867, -242), pt(865, -233), pt(862, -225)]);
const lamps = [pt(822, -234), pt(864, -234), pt(824, -208), pt(862, -208),
  pt(843, -233), pt(843, -205)] as const;
const parked = [
  { id: 'village:car-1', model: 'suburban-pickup-truck-d15ea2' as const, x: 834, z: -208.2, yaw: Math.PI / 2, halfW: .84, halfL: 2.35 },
  { id: 'village:car-2', model: 'boxy-delivery-van-a3ceae' as const, x: 853, z: -208.2, yaw: -Math.PI / 2, halfW: .88, halfL: 2.52 },
] as const;

/** Local frame: u across the front, v toward the front. */
const frame = (plot: { x: number; z: number; face: Point }) => {
  const f = plot.face, r = pt(-f.z, f.x);
  return (u: number, v: number) => pt(plot.x + r.x * u + f.x * v,
    plot.z + r.z * u + f.z * v);
};
const rotatedRect = (plot: { x: number; z: number; face: Point },
  halfX: number, halfZ: number, vShift = 0): readonly Point[] => {
  const at = frame(plot);
  // Frame determinant is -1, so local order reverses to keep the
  // positive signed area solids/surfaces expect.
  return [at(-halfX, -halfZ + vShift), at(-halfX, halfZ + vShift),
    at(halfX, halfZ + vShift), at(halfX, -halfZ + vShift)];
};
const aabb = (corners: readonly Point[], pad = 0): Bounds => ({
  min: pt(Math.min(...corners.map(c => c.x)) - pad,
    Math.min(...corners.map(c => c.z)) - pad),
  max: pt(Math.max(...corners.map(c => c.x)) + pad,
    Math.max(...corners.map(c => c.z)) + pad),
});
const hedgeRuns = plots.flatMap(plot => {
  const at = frame(plot), v = plot.halfZ + 2.4, w = plot.halfX + 1.1;
  return [
    { a: at(-w, v), b: at(-1.1, v), color: plot.hedge },
    { a: at(1.1, v), b: at(w, v), color: plot.hedge },
  ];
});
const chapelYard = rotatedRect(chapel, chapel.halfX + 1.3, chapel.halfZ + 1.5, .3);
const shopForecourt = rotatedRect(plots.at(-1)!, 6.4, 3.4, 6.2);
const solids = [
  ...plots.map(plot => ({ corners: rotatedRect(plot, plot.halfX, plot.halfZ),
    height: plot.height })),
  { corners: rotatedRect(chapel, chapel.halfX, chapel.halfZ), height: chapel.ridge },
  { corners: octagon(tower.x, tower.z, 2.6), height: tower.tankHi },
  ...hedgeRuns.map(({ a, b }) => ({ corners: footprint(a, b, .22), height: .85 })),
  ...parked.map(car => ({ corners: rect(car.x - car.halfL, car.x + car.halfL,
    car.z - car.halfW, car.z + car.halfW), height: 2.2 })),
  ...lamps.map(lamp => ({ corners: rect(lamp.x - .14, lamp.x + .14,
    lamp.z - .14, lamp.z + .14), height: 4.6 })),
  { corners: rect(notice.x - .15, notice.x + .15, notice.z - 1.1, notice.z + 1.1),
    height: 1.9 },
  ...signs.map(sign => ({ corners: rect(sign.x - .12, sign.x + .12,
    sign.z - .12, sign.z + .12), height: 2.4 })),
];

export const VILLAGE = {
  name: 'Heron Village',
  center,
  plots,
  shop: pt(828, -237),
  chapel: pt(chapel.x, chapel.z),
  tower: pt(tower.x, tower.z),
  green: center,
  lanes: { west: westLane, east: eastLane },
  bounds: { min: pt(800, -256), max: pt(894, -188) } as Bounds,
  gardenBounds: [
    ...plots.map(plot => aabb(rotatedRect(plot, plot.halfX + 1.6,
      plot.halfZ + 3.2, 1.2))),
    aabb(chapelYard),
    { min: pt(center.x - 16, center.z - 9.5), max: pt(center.x + 16, center.z + 9.5) },
    { min: pt(833, -243), max: pt(853, -234) },
    { min: pt(tower.x - 5, tower.z - 5), max: pt(tower.x + 5, tower.z + 5) },
  ] as readonly Bounds[],
  surfaces: [
    // Ring lane around the green: sidewalk ring under asphalt ring,
    // green disc on top, plaza paths crossing it.
    ...ring(center.x, center.z, 23, 15, 21.2, 13.2)
      .map(polygon => ({ polygon, shade: 'sidewalk' as const, y: .021 })),
    ...ring(center.x, center.z, 21.2, 13.2, 15.6, 8.8)
      .map(polygon => ({ polygon, shade: 'local' as const, y: .029 })),
    // Side streets joining the ring to main street, sidewalk under asphalt.
    ...ribbon(westLane, 4.25).map(polygon => ({ polygon, shade: 'sidewalk' as const, y: .021 })),
    ...ribbon(eastLane, 4.25).map(polygon => ({ polygon, shade: 'sidewalk' as const, y: .021 })),
    ...ribbon(westLane, 2.6).map(polygon => ({ polygon, shade: 'local' as const, y: .030 })),
    ...ribbon(eastLane, 2.6).map(polygon => ({ polygon, shade: 'local' as const, y: .030 })),
    { polygon: ellipse(center.x, center.z, 15, 8.2), shade: 'meadow' as const, y: .012 },
    { polygon: rect(center.x - 15, center.x + 15, center.z - 1, center.z + 1),
      shade: 'approach' as const, y: .034 },
    { polygon: rect(center.x - 1, center.x + 1, center.z - 8.2, center.z + 8.2),
      shade: 'approach' as const, y: .034 },
    // Front paths from each door to its lane/plaza gate point.
    ...plots.map(plot => {
      const at = frame(plot);
      const door = at(0, plot.halfZ - .4);
      return { polygon: footprint(door, plot.gate, 1.25),
        shade: 'approach' as const, y: .032 };
    }),
    { polygon: shopForecourt, shade: 'approach' as const, y: .033 },
    // Community garden filling the block between the side streets.
    { polygon: rect(834, 852, -242, -235), shade: 'dirt' as const, y: .02 },
    { polygon: chapelYard, shade: 'dirt' as const, y: .032 },
    // Painted parking bays on the south ring lane, road-paint height.
    ...[830.5, 834.5, 838.5, 849.5, 853.5, 857.5].map(x => ({
      polygon: rect(x, x + .18, -210.4, -206.2), shade: 'line' as const, y: .054 })),
    { polygon: rect(830.5, 857.7, -206.38, -206.2), shade: 'line' as const, y: .054 },
  ],
  // Resident walks: side-street sidewalks, ring sidewalk, plaza cross.
  walks: [
    westLane.map(p => pt(p.x + 3.4, p.z)),
    eastLane.map(p => pt(p.x + 3.4, p.z)),
    ellipse(center.x, center.z, 22.1, 14.1, 36),
    [pt(center.x - 14, center.z), pt(center.x + 14, center.z)],
    [pt(center.x, center.z - 7.5), pt(center.x, center.z + 7.5)],
  ] as readonly (readonly Point[])[],
  solids,
  preview: pt(center.x, center.z + 11),
} as const;

export const VILLAGE_PLACEMENTS: readonly SceneryPlacement[] = [
  ...plots.map(plot => ({
    id: plot.id, model: plot.model,
    position: [plot.x, 0, plot.z] as const, scale: plot.scale,
    // GLB entrances face local +Z; yaw aims that at the plot front.
    yaw: Math.atan2(plot.face.x, plot.face.z),
    bounds: aabb(rotatedRect(plot, plot.halfX + .12, plot.halfZ + .12)),
  })),
  ...parked.map(car => ({
    id: car.id, model: car.model,
    position: [car.x, .03, car.z] as const, scale: [1, 1, 1] as const,
    yaw: car.yaw,
    bounds: { min: pt(car.x - car.halfL - .1, car.z - car.halfW - .1),
      max: pt(car.x + car.halfL + .1, car.z + car.halfW + .1) },
  })),
];

export function insideVillageSolid(p: Point, padding: number): boolean {
  const { min, max } = VILLAGE.bounds;
  if (p.x < min.x - padding || p.x > max.x + padding
    || p.z < min.z - padding || p.z > max.z + padding) return false;
  return solids.some(({ corners }) => corners.every((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    return (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)
      >= -padding * Math.hypot(b.x - a.x, b.z - a.z);
  }));
}

type Face = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number) => void;
type VillagePrefabPart = 'village-chapel' | 'village-water-tower' | 'village-notice-board' | 'village-bench' | 'village-flag' | 'village-garden-pavilion' | 'village-lamp' | 'village-sign';

/** Static chapel, water tower, green, gardens and signs in the tile mesh. */
export function emitVillage(emitFace: Face, select?: VillagePrefabPart): void {
  let part: VillagePrefabPart | undefined;
  const emit: Face = select === undefined ? emitFace : (...face) => {
    if (part === select) emitFace(...face);
  };
  const white = '#f2efe4', trim = '#d9d2bd', roof = '#7a4a3a', roofDark = '#63392c',
    steel = '#8d979c', steelDark = '#5f6b70', tank = '#b8c4c6', tankRoof = '#7d8a8c',
    wood = '#8a6a4a', woodDark = '#6e5439', stone = '#b5b0a2', glass = '#37505a';
  const quad = (a: Vertex, b: Vertex, c: Vertex, d: Vertex,
    color: string, finish?: number) => {
    emit(a, b, c, color, finish); emit(a, c, d, color, finish);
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
  };
  const box = (l: number, r: number, n: number, s: number,
    lo: number, hi: number, c: string, top = c, finish?: number) =>
    slab(rect(l, r, n, s), lo, hi, c, top, finish);
  // Rotated box in a plot/chapel local frame (u across, v front).
  const rbox = (plot: { x: number; z: number; face: Point },
    u0: number, u1: number, v0: number, v1: number,
    lo: number, hi: number, c: string, top = c, finish?: number) => {
    const at = frame(plot);
    slab([at(u0, v0), at(u0, v1), at(u1, v1), at(u1, v0)], lo, hi, c, top, finish);
  };

  part = 'village-chapel';
  // Chapel facing the green from the west: white nave, steep gable
  // roof along the front axis, front tower with spire and cross,
  // lit lancet windows, churchyard fence and gravestones.
  const cat = frame(chapel);
  rbox(chapel, -chapel.halfX, chapel.halfX, -chapel.halfZ, chapel.halfZ,
    .02, chapel.wall, white, trim);
  for (const side of [-1, 1] as const) {
    const eave = (v: number): Vertex => {
      const p = cat(side * (chapel.halfX + .35), v);
      return [p.x, chapel.wall, p.z];
    };
    const ridge = (v: number): Vertex => {
      const p = cat(0, v);
      return [p.x, chapel.ridge, p.z];
    };
    quad(eave(-chapel.halfZ - .3), eave(chapel.halfZ + .3),
      ridge(chapel.halfZ + .3), ridge(-chapel.halfZ - .3), roof);
  }
  for (const v of [-chapel.halfZ, chapel.halfZ]) {
    const a = cat(-chapel.halfX, v), b = cat(chapel.halfX, v), c = cat(0, v);
    emit([a.x, chapel.wall, a.z], [b.x, chapel.wall, b.z],
      [c.x, chapel.ridge, c.z], white);
  }
  rbox(chapel, -1.7, 1.7, chapel.halfZ - .4, chapel.halfZ + 2.2, .02, 8.6, white, trim);
  const towerC = cat(0, chapel.halfZ + .9);
  slab(octagon(towerC.x, towerC.z, 2.15), 8.6, 9.0, roofDark, roof);
  emit([towerC.x - 1.9, 9.0, towerC.z], [towerC.x + 1.9, 9.0, towerC.z],
    [towerC.x, 12.6, towerC.z], roofDark);
  emit([towerC.x, 9.0, towerC.z - 1.9], [towerC.x, 9.0, towerC.z + 1.9],
    [towerC.x, 12.6, towerC.z], roof);
  box(towerC.x - .09, towerC.x + .09, towerC.z - .08, towerC.z + .08,
    12.5, 13.7, steelDark, steel);
  box(towerC.x - .5, towerC.x + .5, towerC.z - .08, towerC.z + .08,
    13.15, 13.32, steelDark, steel);
  rbox(chapel, -.85, .85, chapel.halfZ + 2.2, chapel.halfZ + 2.32, .05, 2.9, woodDark, wood);
  rbox(chapel, -.55, .55, chapel.halfZ + 2.2, chapel.halfZ + 2.32,
    5.6, 7.6, glass, '#46626e', FINISH.windowLit);
  for (const sideU of [-chapel.halfX, chapel.halfX])
    for (const v of [-2.6, 0, 2.6])
      rbox(chapel, Math.min(sideU, sideU + Math.sign(sideU) * .1),
        Math.max(sideU, sideU + Math.sign(sideU) * .1),
        v - .55, v + .55, 1.7, 3.6, glass, '#46626e', FINISH.windowLit);
  part = undefined;
  for (let i = 0; i < chapelYard.length; i++) {
    const a = chapelYard[i]!, b = chapelYard[(i + 1) % chapelYard.length]!;
    // Gate gap on the plaza-facing (front) edge.
    if (i === 1) {
      const mid = pt((a.x + b.x) / 2, (a.z + b.z) / 2);
      slab(footprint(a, pt((a.x + mid.x) / 2, (a.z + mid.z) / 2), .06), .1, .75, wood, woodDark);
      slab(footprint(pt((b.x + mid.x) / 2, (b.z + mid.z) / 2), b, .06), .1, .75, wood, woodDark);
    } else slab(footprint(a, b, .06), .1, .75, wood, woodDark);
  }
  for (const [u, v] of [[-6.4, -5.4], [-4.8, -6], [6.2, -5.6], [4.6, -6.2],
    [-6.6, 3.4], [6.6, 3.8]] as const) {
    const p = cat(u, v);
    box(p.x - .32, p.x + .32, p.z - .09, p.z + .09, .05, .95, stone, '#c6c1b2');
  }

  part = 'village-water-tower';
  // Water tower east of the green: legs, braces, octagonal tank,
  // cone roof and lit beacon; village landmark from main street.
  for (const [dx, dz] of [[-2.2, -2.2], [2.2, -2.2], [2.2, 2.2], [-2.2, 2.2]] as const)
    box(tower.x + dx - .22, tower.x + dx + .22, tower.z + dz - .22,
      tower.z + dz + .22, 0, tower.tankLo, steelDark, steel);
  for (const y of [3.4, 7.2, 11])
    slab(octagon(tower.x, tower.z, 3.05), y, y + .32, steel, steelDark);
  slab(octagon(tower.x, tower.z, tower.tankR), tower.tankLo, tower.tankHi, tank, tankRoof);
  slab(octagon(tower.x, tower.z, tower.tankR + .18), tower.tankHi - .7,
    tower.tankHi - .25, '#3f7d6b', '#4c8a76');
  emit([tower.x - tower.tankR - .3, tower.tankHi, tower.z],
    [tower.x + tower.tankR + .3, tower.tankHi, tower.z],
    [tower.x, tower.tankHi + 2.2, tower.z], tankRoof);
  emit([tower.x, tower.tankHi, tower.z - tower.tankR - .3],
    [tower.x, tower.tankHi, tower.z + tower.tankR + .3],
    [tower.x, tower.tankHi + 2.2, tower.z], steel);
  box(tower.x - .16, tower.x + .16, tower.z - .16, tower.z + .16,
    tower.tankHi + 2.1, tower.tankHi + 2.75, '#c0392b', '#e04a38', FINISH.windowLit);

  part = undefined;
  // Front gardens: hedge runs with gate gaps, flower beds, mailboxes.
  for (const { a, b, color } of hedgeRuns)
    slab(footprint(a, b, .24), .02, .85, color, '#6a9a5c');
  for (const plot of plots) {
    rbox(plot, -plot.halfX, -1.6, plot.halfZ + .9, plot.halfZ + 1.9,
      .02, .22, '#7a5a40', '#c96a7a');
    rbox(plot, 1.6, plot.halfX, plot.halfZ + .9, plot.halfZ + 1.9,
      .02, .22, '#7a5a40', '#d8b13c');
    rbox(plot, 1.45, 1.58, plot.halfZ + 2.6, plot.halfZ + 2.74, 0, 1.05, woodDark, wood);
    rbox(plot, 1.3, 1.75, plot.halfZ + 2.45, plot.halfZ + 2.9, 1.0, 1.32, steel, steelDark);
  }
  // Shop sign board and crates on the forecourt facing the green.
  const shop = plots.at(-1)!;
  rbox(shop, -3.6, 3.6, shop.halfZ + 1.2, shop.halfZ + 1.4, 3.4, 4.5, '#eef0e8', '#f7f8f2');
  rbox(shop, -3.6, 3.6, shop.halfZ + 1.4, shop.halfZ + 1.5, 4.05, 4.5, '#3f7d6b', '#4c8a76');
  for (const [u, v, y] of [[4.6, 5.4, 0], [4.6, 6.3, 0], [4.6, 5.85, .62]] as const)
    rbox(shop, u - .4, u + .4, v - .4, v + .4, y, y + .6, wood, woodDark);

  part = 'village-notice-board';
  // Village green: notice board, benches, flag pole, shade trees.
  box(notice.x - .12, notice.x + .12, notice.z - 1.1, notice.z + 1.1,
    .75, 1.9, wood, woodDark);
  box(notice.x + .12, notice.x + .18, notice.z - .9, notice.z + .9,
    .95, 1.75, '#eef0e8', '#f7f8f2');
  for (const dz of [-1.35, 1.35])
    box(notice.x - .07, notice.x + .07, notice.z + dz - .07, notice.z + dz + .07,
      0, 2.15, woodDark, wood);
  part = 'village-bench';
  for (const [x, z, alongX] of [[838, -223.5, true], [848, -223.5, true],
    [838, -214.5, true], [848, -214.5, true]] as const) {
    if (select && (x !== 838 || z !== -223.5)) continue;
    box(x - (alongX ? 1 : .25), x + (alongX ? 1 : .25),
      z - (alongX ? .25 : 1), z + (alongX ? .25 : 1), .42, .55, wood, woodDark);
  }
  part = 'village-flag';
  box(center.x + 2.44, center.x + 2.56, center.z - 2.56, center.z - 2.44,
    0, 6.4, steelDark, steel);
  box(center.x + 2.56, center.x + 4.1, center.z - 2.54, center.z - 2.46,
    5.55, 6.35, '#3f7d6b', '#4c8a76');
  part = undefined;
  for (const [x, z] of [[834, -224], [852, -224], [834, -214], [852, -214]] as const) {
    box(x - .18, x + .18, z - .18, z + .18, 0, 2.2, woodDark, wood);
    slab(octagon(x, z, 1.9), 2.2, 3.6, '#4c7a45', '#6a9a5c');
    slab(octagon(x, z, 1.25), 3.6, 4.7, '#577f4a', '#7fae6a');
  }
  // Community garden: crop rows and a small pavilion north of the green.
  for (let row = 0; row < 4; row++)
    for (let bed = 0; bed < 3; bed++) {
      const x = 836 + bed * 5.4, z = -240.6 + row * 1.55;
      if (bed === 1 && row > 1) continue;
      box(x, x + 4.2, z, z + 1.05, .02, .3, '#6b4a33',
        row % 2 ? '#7fae6a' : '#c96a7a');
    }
  part = 'village-garden-pavilion';
  for (const [dx, dz] of [[-2.2, -1.8], [2.2, -1.8], [2.2, 1.8], [-2.2, 1.8]] as const)
    box(843 + dx - .09, 843 + dx + .09, -237 + dz - .09, -237 + dz + .09,
      0, 2.6, woodDark, wood);
  slab(rect(840.2, 845.8, -239.4, -234.6), 2.6, 2.85, roof, roofDark);
  box(841.6, 844.4, -237.5, -236.5, .45, .62, wood, woodDark);
  part = 'village-lamp';
  // Lane lamps around the ring.
  for (const lamp of lamps) {
    if (select && lamp !== lamps[0]) continue;
    box(lamp.x - .07, lamp.x + .07, lamp.z - .07, lamp.z + .07, 0, 4.6, steelDark, steel);
    box(lamp.x - .28, lamp.x + .28, lamp.z - .28, lamp.z + .28,
      4.6, 4.95, '#f5e6b8', '#fff3c4', FINISH.windowLit);
  }
  part = 'village-sign';
  // Village signs at both side-street mouths on main street.
  for (const sign of signs) {
    if (select && sign !== signs[0]) continue;
    for (const dx of [-1.2, 1.2])
      box(sign.x + dx - .07, sign.x + dx + .07, sign.z - .07, sign.z + .07,
        0, 2.4, steelDark, steel);
    box(sign.x - 1.8, sign.x + 1.8, sign.z - .09, sign.z + .09,
      1.35, 2.4, '#eef0e8', '#f7f8f2');
    box(sign.x - 1.8, sign.x + 1.8, sign.z - .15, sign.z - .09,
      2.0, 2.4, '#3f7d6b', '#4c8a76');
  }
}
