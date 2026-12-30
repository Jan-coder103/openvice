import type { Vertex } from './building-art.ts';
import { DOWNTOWN } from './downtown.ts';
import type { Bounds, Point } from './island.ts';
import { FINISH } from './surface-finish.ts';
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
 * Original procedural art in the tile mesh; no new asset, light,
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

type Face = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number) => void;

// 3x5 pixel glyphs for the frieze and HQ signage.
const GLYPHS: Record<string, readonly string[]> = {
  C: ['111', '100', '100', '100', '111'], O: ['111', '101', '101', '101', '111'],
  U: ['101', '101', '101', '101', '111'], R: ['110', '101', '110', '101', '101'],
  T: ['111', '010', '010', '010', '010'], H: ['101', '101', '111', '101', '101'],
  S: ['111', '100', '111', '001', '111'], E: ['111', '100', '110', '100', '111'],
  P: ['110', '101', '110', '100', '100'], L: ['100', '100', '100', '100', '111'],
  I: ['111', '010', '010', '010', '111'],
};

/** Static complex art baked into the tile mesh. */
export function emitCourthouse(emitFace: Face): void {
  const emit: Face = emitFace;
  const stone = '#e8dfc8', stoneDark = '#c9b992', trim = '#f4ecd8',
    roof = '#7a5a44', teal = '#2e7f86', blue = '#274b73', glass = '#33454e',
    timber = '#8a6a48', leaf = '#397456', leafLight = '#4c8a52', steel = '#8d979c';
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
    if (lo > .05)
      for (let i = 2; i < q.length; i++)
        emit(v(q[0]!, lo), v(q[i - 1]!, lo), v(q[i]!, lo), c);
  };
  const box = (l: number, r: number, n: number, s: number,
    lo: number, hi: number, c: string, top = c, finish?: number) =>
    slab(rect(l, r, n, s), lo, hi, c, top, finish);
  /** South-facing pixel text; cell = pixel size in metres. */
  function sign(text: string, centerX: number, z: number, topY: number,
    cell: number, color: string, mirror = false) {
    const width = text.length * 4 * cell - cell;
    [...text].forEach((ch, i) => {
      const glyph = GLYPHS[ch]; if (!glyph) return;
      glyph.forEach((row, ry) => [...row].forEach((bit, rx) => {
        if (bit !== '1') return;
        // North-facing signs read mirrored from the plaza unless
        // the glyph order flips with the viewing direction.
        const along = mirror ? width - (i * 4 + rx) * cell - cell
          : (i * 4 + rx) * cell;
        const x = centerX - width / 2 + along;
        box(x, x + cell * .92, z, z + .07, topY - (ry + 1) * cell,
          topY - ry * cell, color, color);
      }));
    });
  }
  function windows(l: number, r: number, z: number, ys: readonly number[],
    facing: 1 | -1) {
    for (let x = l + 1.6; x < r - 1.2; x += 2.6)
      for (const y of ys) {
        if (Math.abs(x + .55 - cx) < 1.7 && y < 3.4) continue; // door bay
        const lit = ((Math.round(x * 10) + Math.round(y * 10)) % 5) < 3;
        box(x, x + 1.1, Math.min(z, z + facing * .08), Math.max(z, z + facing * .08),
          y, y + 1.7, lit ? '#f5d98a' : glass, glass,
          lit ? FINISH.windowLit : FINISH.windowDark);
      }
  }

  // --- Courthouse: stone block, rusticated base, cornice, shallow
  // hip roof and a teal cupola closing the downtown skyline.
  const c = courthouse;
  box(c.l, c.r, c.n, c.s, 0, c.h, stone, stoneDark);
  box(c.l - .25, c.r + .25, c.n - .25, c.s + .25, 0, 1.1, stoneDark, stone);
  box(c.l - .35, c.r + .35, c.n - .35, c.s + .35, c.h - .7, c.h, trim, trim);
  slab(rect(c.l - .2, c.r + .2, c.n - .2, c.s + .2), c.h, c.h + .5, roof, roof);
  slab(octagon(cx, -170, 2.6), c.h + .5, c.h + 1.1, stone, stoneDark);
  slab(octagon(cx, -170, 2.1), c.h + 1.1, c.h + 2.9, trim, trim);
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + i * Math.PI / 4;
    const x = cx + Math.cos(a) * 2.1, z = -170 + Math.sin(a) * 2.1;
    box(x - .14, x + .14, z - .14, z + .14, c.h + 1.1, c.h + 2.9, stoneDark, stone);
  }
  slab(octagon(cx, -170, 2.5), c.h + 2.9, c.h + 3.3, teal, teal);
  for (let i = 0; i < 8; i++) {
    const a0 = Math.PI / 8 + i * Math.PI / 4, a1 = Math.PI / 8 + (i + 1) * Math.PI / 4;
    emit([cx + Math.cos(a0) * 2.5, c.h + 3.3, -170 + Math.sin(a0) * 2.5],
      [cx + Math.cos(a1) * 2.5, c.h + 3.3, -170 + Math.sin(a1) * 2.5],
      [cx, c.h + 5.2, -170], teal);
  }
  box(cx - .07, cx + .07, -170.07, -169.93, c.h + 5.2, c.h + 6.1, steel, steel);
  box(cx + .07, cx + 1.5, -170.04, -169.96, c.h + 5.45, c.h + 6.05, '#c23b2e', '#d04a3a');
  // Pilasters and tall windows on the south and north faces.
  for (let x = c.l + 2.5; x < c.r - 1; x += 2.6)
    box(x - .28, x + .28, c.s, c.s + .18, 1.1, c.h - .7, trim, trim);
  windows(c.l, c.r, c.s + .02, [2.2, 5.4], 1);
  windows(c.l, c.r, c.n - .02, [2.2, 5.4], -1);
  // Entrance doors under the portico, lit transom above.
  box(cx - 1.5, cx + 1.5, c.s, c.s + .12, portico.landing, 3.6, '#4a3626', '#5a4230');
  box(cx - 1.5, cx + 1.5, c.s, c.s + .12, 3.6, 4.3, '#f5d98a', glass, FINISH.windowLit);
  box(cx - .06, cx + .06, c.s + .12, c.s + .18, portico.landing, 3.6, trim, trim);

  // --- Portico: landing, six columns, entablature, pediment with
  // a teal seal disc, COURTHOUSE frieze, steps and side ramps.
  box(portico.l, portico.r, portico.n, portico.s, 0, portico.landing, stoneDark, stone);
  box(steps.l, steps.r, steps.n, steps.n + .5, 0, .36, stoneDark, stone);
  box(steps.l, steps.r, steps.n + .5, steps.s, 0, .18, stoneDark, stone);
  for (const side of [-1, 1]) // stepped accessible ramps
    for (let i = 0; i < 3; i++)
      box(cx + side * 6 - 1, cx + side * 6 + 1,
        portico.s + i * .5, portico.s + (i + 1) * .5, 0, .54 - i * .18, stoneDark, stone);
  for (const x of columnXs) {
    slab(octagon(x, columnZ, .34), portico.landing, 7.2, trim, trim);
    box(x - .45, x + .45, columnZ - .45, columnZ + .45, portico.landing, .95, stone, stone);
    box(x - .45, x + .45, columnZ - .45, columnZ + .45, 6.8, 7.2, stone, stone);
  }
  box(portico.l - .4, portico.r + .4, portico.n, portico.s + .5, 7.2, 8.15, trim, stone);
  sign('COURTHOUSE', cx, portico.s + .5, 8.05, .17, blue);
  // Pediment triangle over the entablature.
  emit([portico.l - .4, 8.15, portico.s + .5], [portico.r + .4, 8.15, portico.s + .5],
    [cx, 9.9, portico.s + .5], stone);
  emit([portico.r + .4, 8.15, portico.n], [portico.l - .4, 8.15, portico.n],
    [cx, 9.9, portico.n], stoneDark);
  quad([portico.l - .4, 8.15, portico.s + .5], [cx, 9.9, portico.s + .5],
    [cx, 9.9, portico.n], [portico.l - .4, 8.15, portico.n], roof);
  quad([cx, 9.9, portico.s + .5], [portico.r + .4, 8.15, portico.s + .5],
    [portico.r + .4, 8.15, portico.n], [cx, 9.9, portico.n], roof);
  box(cx - .5, cx + .5, portico.s + .5, portico.s + .62, 8.55, 9.35, teal, teal);
  box(cx - .26, cx + .26, portico.s + .62, portico.s + .7, 8.79, 9.11, '#f2d06b', '#f2d06b');

  // --- Police HQ: blue-banded block, entrance canopy, POLICE sign,
  // lit windows, roof plant and antenna.
  const q = hq;
  box(q.l, q.r, q.n, q.s, 0, q.h, '#d8d2c2', stoneDark);
  box(q.l - .25, q.r + .25, q.n - .25, q.s + .25, 0, .9, blue, blue);
  box(q.l - .3, q.r + .3, q.n - .3, q.s + .3, q.h - .55, q.h, trim, trim);
  box(q.l - .15, q.r + .15, q.n - .15, q.s + .15, q.h, q.h + .4, '#5a6468', '#6a7478');
  box(q.l, q.r, q.n - .1, q.n, 4.6, 5.5, blue, blue);
  sign('POLICE', cx, q.n - .18, 5.42, .16, trim, true);
  windows(q.l, q.r, q.n - .02, [1.8, 5.9], -1);
  windows(q.l, q.r, q.s + .02, [1.8, 5.9], 1);
  box(cx - 1.6, cx + 1.6, q.n - .12, q.n, 0, 3.4, glass, glass, FINISH.windowDark);
  box(cx - 2.6, cx + 2.6, q.n - 1.9, q.n, 3.4, 3.65, blue, teal);
  for (const dx of [-2.3, 2.3])
    box(cx + dx - .11, cx + dx + .11, q.n - 1.75, q.n - 1.53, 0, 3.4, steel, steel);
  box(cx - 2.6, cx + 2.6, q.n - 1.98, q.n - 1.9, 3.05, 3.4, '#f5d98a', glass, FINISH.windowLit);
  box(1089, 1093, -145, -142, q.h + .4, q.h + 1.5, '#9aa5a3', '#aeb8b5');
  box(1100, 1103.4, -144, -141.6, q.h + .4, q.h + 1.3, '#9aa5a3', '#aeb8b5');
  box(1104.9, 1105.1, -140.1, -139.9, q.h + .4, q.h + 5.4, steel, steel);
  box(1104.2, 1105.8, -140.06, -139.94, q.h + 4.6, q.h + 4.78, steel, steel);
  // Yard-side sally-port door and a small blue beacon over it.
  box(1100.8, 1103.2, q.s, q.s + .12, 0, 3.1, '#3c4a54', '#4a5a64');
  box(1101.7, 1102.3, q.s + .12, q.s + .3, 3.3, 3.65, '#3a74c8', blue, FINISH.windowLit);

  // --- West colonnade linking the buildings, plaza furniture,
  // flags (abstract stripes + county teal), planters and lamps.
  for (const z of [-162, -158, -154, -150])
    box(1084.2, 1084.7, z - .25, z + .25, 0, 3.2, trim, trim);
  box(1084, 1086, -164, -148, 3.2, 3.45, roof, '#8a6a52');
  for (const [i, p] of flagPoles.entries()) {
    box(p.x - .07, p.x + .07, p.z - .07, p.z + .07, 0, 7.5, steel, steel);
    if (i === 0) {
      for (let s = 0; s < 5; s++)
        box(p.x + .07, p.x + 1.9, p.z - .04, p.z + .04,
          6.15 + s * .24, 6.39 + s * .24, s % 2 ? trim : '#c23b2e', trim);
      box(p.x + .07, p.x + .85, p.z - .05, p.z + .05, 6.87, 7.35, blue, blue);
    } else {
      box(p.x + .07, p.x + 1.9, p.z - .04, p.z + .04, 6.15, 7.35, teal, teal);
      box(p.x + .68, p.x + 1.22, p.z - .06, p.z + .06, 6.48, 7.02, '#f2d06b', '#f2d06b');
    }
  }
  for (const p of trees) {
    slab(octagon(p.x, p.z, 1.15), 0, .5, '#c47a56', stoneDark);
    box(p.x - .16, p.x + .16, p.z - .16, p.z + .16, .5, 2.4, timber, timber);
    slab(octagon(p.x, p.z, 1.7), 2.2, 3.6, leaf, leafLight);
    slab(octagon(p.x, p.z, 1.15), 3.6, 4.7, leafLight, leaf);
  }
  for (const [x, z, yaw] of [[1090, -152, 0], [1102, -152, 0],
    [1090, -158.6, 1], [1102, -158.6, 1]] as const) {
    box(x - 1.1, x + 1.1, z - .3, z + .3, .42, .52, timber, '#a07a52');
    box(x - 1.1, x + 1.1, z + (yaw ? .3 : -.42), z + (yaw ? .42 : -.3), .52, 1.0, timber, timber);
    for (const dx of [-.9, .9]) box(x + dx - .08, x + dx + .08, z - .24, z + .24, 0, .42, steel, steel);
  }
  for (const p of lamps) {
    box(p.x - .11, p.x + .11, p.z - .11, p.z + .11, 0, 5.2, '#2e383c', steel);
    box(p.x - .5, p.x + .5, p.z - .16, p.z + .16, 5.2, 5.5,
      '#2e383c', '#f5ead1', FINISH.windowLit);
  }
  // Monument sign at the plaza south-west corner.
  box(1084.6, 1087.4, -149.6, -149.2, 0, 1.5, stone, trim);
  box(1084.6, 1087.4, -149.68, -149.6, 1.05, 1.5, blue, blue);
  box(1085.1, 1086.9, -149.68, -149.6, .35, .75, teal, teal);

  // --- Cruiser yard fence with an open gate leaf, wheel stops and
  // a POLICE ONLY ground sign by the gate.
  for (const { a, b } of fenceRuns) {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const count = Math.max(1, Math.round(length / 3));
    for (let i = 0; i <= count; i++) {
      const x = a.x + (b.x - a.x) * i / count, z = a.z + (b.z - a.z) * i / count;
      box(x - .06, x + .06, z - .06, z + .06, 0, 2.25, '#4c565a', steel);
    }
    for (const y of [.7, 1.5, 2.12])
      slab(footprint(a, b, .04), y, y + .07, steel, '#6a7478');
  }
  for (const y of [.7, 1.5, 2.12])
    slab(footprint(pt(yardGate.r, yard.s), pt(yardGate.r + 3.4, yard.s - 4.2), .04),
      y, y + .07, blue, steel);
  for (const bay of cruiserBays)
    box(bay.x - .8, bay.x + .8, bay.z - bay.len / 2 + .25,
      bay.z - bay.len / 2 + .5, .02, .2, stoneDark, stone);
  for (const bay of visitorBays)
    box(bay.x - bay.len / 2 + .25, bay.x - bay.len / 2 + .5,
      bay.z - .8, bay.z + .8, .02, .2, stoneDark, stone);
  // Accessible pictogram: white disc and bar on the blue field.
  slab(octagon(1086.5, -127.8, .55), .03, .07, trim, trim);
  box(1086.42, 1086.58, -128.9, -127.9, .03, .07, trim, trim);
}
