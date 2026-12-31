import { DOWNTOWN } from './downtown.ts';
import type { Bounds, Point } from './island.ts';
import type { SceneryPlacement } from './scenery.ts';

/**
 * F126: Heron County Courthouse and police headquarters on the
 * downtown civic-and-retail-1 parcel (x 1082-1110, z -178.7..-126),
 * two blocks west of the civic square in the same row. The complex
 * reads as one civic place, not two facades on a street: the
 * courthouse (steps, six-column portico, pediment, cupola) closes
 * the north side, the police HQ closes the south side, and a paved
 * forecourt plaza with flags, benches and planters joins their
 * entrances; a west colonnade links the buildings. South of the HQ
 * a fenced cruiser yard (restricted: trespass, like F124) holds
 * ready cruisers nose-out to a gate on the downtown-south avenue,
 * while visitor parking with a marked accessible bay sits outside
 * the fence to the west with its own avenue driveway. Both
 * buildings have walk-in interiors (island-interiors.ts); arrest
 * respawn outside the HQ entrance mirrors the F117 death respawn.
 * Reviewed catalog GLB art in the tile mesh; no new light,
 * render pass or traffic lane. The drivable yard cruiser is a
 * dynamic vehicle in main.ts (F118 ambulance pattern); the other
 * cruisers and visitor cars are static scenery with solids here.
 */
const pt = (x: number, z: number): Point => ({ x, z });
const rect = (l: number, r: number, n: number, s: number) =>
  [pt(l, n), pt(r, n), pt(r, s), pt(l, s)];
const octagon = (cx: number, cz: number, radius: number): readonly Point[] =>
  Array.from({ length: 8 }, (_, i) => {
    const angle = Math.PI / 8 + i * Math.PI / 4;
    return pt(cx + Math.cos(angle) * radius, cz + Math.sin(angle) * radius);
  });
const footprint = (a: Point, b: Point, w: number): readonly Point[] => {
  const scale = w / Math.hypot(b.x - a.x, b.z - a.z);
  const dx = -(b.z - a.z) * scale, dz = (b.x - a.x) * scale;
  return [pt(a.x + dx, a.z + dz), pt(a.x - dx, a.z - dz),
    pt(b.x - dx, b.z - dz), pt(b.x + dx, b.z + dz)];
};

const parcel = DOWNTOWN.blocks.find(b => b.id === DOWNTOWN.reservations.courthouse)!;
const cx = 1096; // shared civic axis of both buildings and the plaza

// Courthouse north, portico and steps facing south onto the plaza.
const courthouse = { l: 1086, r: 1106, n: -176, s: -164, h: 9.5 };
const portico = { l: 1090, r: 1102, n: -164, s: -160.8, landing: .54 };
const columnXs = [1090.8, 1092.9, 1095, 1097.1, 1099.2, 1101.2];
const columnZ = -161.4;
const steps = { l: 1092, r: 1100, n: -160.8, s: -159.3 };
// Police HQ south, entrance facing north onto the plaza.
const hq = { l: 1086, r: 1106, n: -148, s: -139, h: 7.5 };
const plaza = { l: 1083, r: 1109, n: -160.5, s: -148 };
// Fenced cruiser yard south-east of the HQ; visitor lot south-west.
const yard = { l: 1093.5, r: 1107.8, n: -137.5, s: -126.8 };
const yardGate = { l: 1099, r: 1105 };
const visitorLot = { l: 1083, r: 1092.5, n: -137.5, s: -126.8 };
const cruiserBays = [1096.2, 1099.8, 1103.4].map(x =>
  ({ x, z: -135.2, w: 3.2, len: 5.6 }));
const visitorBays = [-134.6, -131.2, -127.8].map((z, i) =>
  ({ x: 1086.4, z, w: 3, len: 5.6, accessible: i === 2 }));
const visitorCars = [
  { id: 'visitor-minivan', model: 'family-minivan-924de0', bay: 0, halfW: 1.02, halfL: 2.1 },
  { id: 'visitor-pickup', model: 'suburban-pickup-truck-d15ea2', bay: 1, halfW: .84, halfL: 2.35 },
] as const;
const staticCruisers = [0, 1] as const; // bay 2 is the drivable cruiser
const flagPoles = [pt(1092.5, -156.5), pt(1099.5, -156.5)];
const trees = [pt(1084.6, -158.8), pt(1107.4, -158.8), pt(1084.6, -150),
  pt(1107.4, -150), pt(1088, -177.2), pt(1104, -177.2)];
const lamps = [pt(1085, -154.5), pt(1107, -154.5), pt(1091, -128.5), pt(1106.5, -128.5)];

const fenceRuns = [
  { a: pt(yard.l, yard.n), b: pt(yard.r, yard.n) },
  { a: pt(yard.r, yard.n), b: pt(yard.r, yard.s) },
  { a: pt(yard.r, yard.s), b: pt(yardGate.r, yard.s) },
  { a: pt(yardGate.l, yard.s), b: pt(yard.l, yard.s) },
  { a: pt(yard.l, yard.s), b: pt(yard.l, yard.n) },
];

const wall = (l: number, r: number, n: number, s: number, h: number, base = 0) =>
  ({ corners: rect(l, r, n, s), height: h, base });
const solids = [
  wall(courthouse.l, courthouse.r, courthouse.n, courthouse.s, courthouse.h),
  wall(hq.l, hq.r, hq.n, hq.s, hq.h),
  // Portico landing, steps and side ramps (low, steppable solids).
  wall(portico.l, portico.r, portico.n, portico.s, portico.landing),
  wall(steps.l, steps.r, steps.n, steps.n + .5, .36),
  wall(steps.l, steps.r, steps.n + .5, steps.s, .18),
  ...columnXs.map(x => wall(x - .3, x + .3, columnZ - .3, columnZ + .3, 7.2)),
  // West colonnade posts between the buildings.
  ...[-162, -158, -154, -150].map(z => wall(1084.2, 1084.7, z - .25, z + .25, 3.2)),
  wall(1084, 1086, -164, -148, 3.45, 3.2),
  // Yard fence (gate gap stays open) and monument sign.
  ...fenceRuns.map(({ a, b }) => ({ corners: footprint(a, b, .09), height: 2.2, base: 0 })),
  wall(1084.6, 1087.4, -149.6, -149.2, 1.5),
  ...flagPoles.map(p => wall(p.x - .12, p.x + .12, p.z - .12, p.z + .12, 7.5)),
  ...trees.map(p => wall(p.x - .17, p.x + .17, p.z - .17, p.z + .17, 2.4)),
  ...lamps.map(p => wall(p.x - .14, p.x + .14, p.z - .14, p.z + .14, 5.2)),
  // Static cruisers nose-out in their bays; visitor cars nose-west.
  ...staticCruisers.map(i => { const bay = cruiserBays[i]!;
    return wall(bay.x - .88, bay.x + .88, bay.z - 2.16, bay.z + 2.16, 1.6); }),
  ...visitorCars.map(car => { const bay = visitorBays[car.bay]!;
    return wall(bay.x - car.halfL, bay.x + car.halfL,
      bay.z - car.halfW, bay.z + car.halfW, 1.9); }),
];

type Surface = { polygon: readonly Point[]; shade: 'approach' | 'promenade' | 'promenadeEdge' | 'line' | 'meadow' | 'local'; y: number };
const surfaces: Surface[] = [
  // Forecourt plaza paving joins portico steps to the HQ entrance;
  // terracotta bands and a teal medallion sit a hair above it.
  { polygon: rect(plaza.l, plaza.r, plaza.n, plaza.s), shade: 'approach', y: .02 },
  { polygon: rect(plaza.l, plaza.r, plaza.n, plaza.n + 1.1), shade: 'promenade', y: .0215 },
  { polygon: rect(plaza.l, plaza.r, plaza.s - 1.1, plaza.s), shade: 'promenade', y: .0215 },
  { polygon: octagon(cx, -154.5, 3.4), shade: 'promenade', y: .0215 },
  { polygon: octagon(cx, -154.5, 2.6), shade: 'promenadeEdge', y: .0225 },
  // Plaza entries west/east cross the verges to the cross-street
  // sidewalks at curb-cut height; the west path continues south
  // past the HQ to the visitor lot and the avenue sidewalk.
  { polygon: rect(1078.2, plaza.l, -156.5, -153.5), shade: 'approach', y: .043 },
  { polygon: rect(plaza.r, 1113.8, -156.5, -153.5), shade: 'approach', y: .043 },
  { polygon: rect(1083.4, 1085.4, plaza.s, -121.7), shade: 'approach', y: .02 },
  { polygon: rect(1107.9, 1109.7, plaza.s, -121.7), shade: 'approach', y: .02 },
  // Aprons behind both buildings so no grass gap touches a wall.
  { polygon: rect(1084, 1108, -178.4, courthouse.n), shade: 'approach', y: .018 },
  { polygon: rect(1084, 1108, hq.s, yard.n), shade: 'approach', y: .018 },
  // Cruiser yard and visitor lot: one connected paved ground with
  // the plaza paths, driveways crossing the avenue sidewalk at
  // curb-cut height to the downtown-south avenue.
  { polygon: rect(yard.l, yard.r, yard.n, yard.s), shade: 'local', y: .02 },
  { polygon: rect(visitorLot.l, visitorLot.r, visitorLot.n, visitorLot.s), shade: 'local', y: .02 },
  { polygon: rect(yardGate.l, yardGate.r, yard.s, -121.2), shade: 'local', y: .043 },
  { polygon: rect(1088.5, 1092.5, visitorLot.s, -121.2), shade: 'local', y: .043 },
  // Bay paint at road-paint height (.054), above the pavement
  // render height, or the lines sink under the apron (F124 lesson).
  ...cruiserBays.flatMap(bay => [
    ...[-bay.w / 2, bay.w / 2].map(dx => ({
      polygon: rect(bay.x + dx - .09, bay.x + dx + .09,
        bay.z - bay.len / 2, bay.z + bay.len / 2),
      shade: 'line' as const, y: .054 })),
    { polygon: rect(bay.x - bay.w / 2, bay.x + bay.w / 2,
        bay.z - bay.len / 2, bay.z - bay.len / 2 + .18),
      shade: 'line' as const, y: .054 },
  ]),
  ...visitorBays.flatMap(bay => [
    ...[-bay.w / 2, bay.w / 2].map(dz => ({
      polygon: rect(bay.x - bay.len / 2, bay.x + bay.len / 2,
        bay.z + dz - .09, bay.z + dz + .09),
      shade: 'line' as const, y: .054 })),
    { polygon: rect(bay.x - bay.len / 2, bay.x - bay.len / 2 + .18,
        bay.z - bay.w / 2, bay.z + bay.w / 2),
      shade: 'line' as const, y: .054 },
  ]),
  // Accessible bay: blue field with a white wheelchair pictogram
  // block, closest to the west path and the HQ entrance route.
  { polygon: rect(1083.9, 1089.1, -129.2, -126.4), shade: 'promenadeEdge', y: .03 },
];

export const COURTHOUSE = {
  name: 'Heron County Courthouse and Police Headquarters',
  parcel, center: pt(cx, -154.5),
  courthouse, portico, steps, hq, plaza, yard, yardGate, visitorLot,
  cruiserBays, visitorBays, flagPoles,
  /** Door triggers at plaza level, at the foot of the steps / canopy. */
  courtEntrance: pt(cx, -158.9),
  hqEntrance: pt(cx, -149.2),
  /** Arrest respawn: outside the HQ entrance on the plaza. */
  respawn: pt(cx, -150.2),
  /** Drivable cruiser home pose, nose-out in the east yard bay. */
  cruiserHome: { x: cruiserBays[2]!.x, z: cruiserBays[2]!.z, yaw: 0 },
  /** Restricted cruiser yard (trespass zone). */
  zone: { min: pt(yard.l, yard.n), max: pt(yard.r, yard.s) } as Bounds,
  bounds: { min: pt(1078, -179), max: pt(1114, -121) } as Bounds,
  surfaces, solids,
  /** Inspect spawn on the plaza axis, courthouse ahead, HQ behind. */
  preview: pt(cx, -155.5),
  previewYard: pt(1102, -122.5),
  viewBounds: { min: pt(1062, -196), max: pt(1130, -112) } as Bounds,
} as const;

export const COURTHOUSE_PLACEMENTS: readonly SceneryPlacement[] = [
  ...staticCruisers.map(i => { const bay = cruiserBays[i]!; return {
    id: `courthouse:cruiser-${i}`, model: 'police-cruiser-a2d25e' as const,
    yaw: 0, position: [bay.x, .027, bay.z] as const,
    scale: [.9, .9, .9] as const,
    bounds: { min: { x: bay.x - 1, z: bay.z - 2.3 },
      max: { x: bay.x + 1, z: bay.z + 2.3 } },
  }; }),
  ...visitorCars.map(car => { const bay = visitorBays[car.bay]!; return {
    id: `courthouse:${car.id}`, model: car.model, yaw: -Math.PI / 2,
    position: [bay.x, .027, bay.z] as const, scale: [.84, .84, .84] as const,
    bounds: { min: { x: bay.x - car.halfL - .12, z: bay.z - car.halfW - .12 },
      max: { x: bay.x + car.halfL + .12, z: bay.z + car.halfW + .12 } },
  }; }),
];

/** True inside the restricted cruiser yard. */
export function insideCruiserYard(p: Point): boolean {
  return p.x >= yard.l && p.x <= yard.r && p.z >= yard.n && p.z <= yard.s;
}

export function insideCourthouseSolid(p: Point, padding: number): boolean {
  const { min, max } = COURTHOUSE.bounds;
  if (p.x < min.x - padding || p.x > max.x + padding
    || p.z < min.z - padding || p.z > max.z + padding) return false;
  return solids.some(s => !s.base && s.corners.every((a, i) => {
    const b = s.corners[(i + 1) % s.corners.length]!;
    return (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)
      >= -padding * Math.hypot(b.x - a.x, b.z - a.z);
  }));
}
