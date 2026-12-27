import type { Vertex } from './building-art.ts';
import { ruralRoadCenter } from './east-island.ts';
import type { Bounds, Point } from './island.ts';
import type { SceneryPlacement } from './scenery.ts';
import { FINISH } from './surface-finish.ts';

/**
 * F125: Heron Village, the rural counterpoint to Downtown, strung
 * along the existing north country road of the second island. The
 * road itself is the main street (traffic lanes, sidewalks and
 * pedestrian walks already run through); new front-garden houses
 * from the reserve GLB models fill both sides around the two
 * existing rural houses, with a corner shop at the centre, a
 * procedural chapel and water tower closing the east end, a small
 * green with notice board at the west entrance and village signs
 * at both ends. Chapel, tower, gardens, fences and signs are
 * static tile-mesh art; houses and shop are scenery placements
 * with authored solids here.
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

export interface VillagePlot {
  readonly id: string;
  readonly model: SceneryPlacement['model'];
  readonly x: number;
  readonly z: number;
  /** -1 north side (front faces south/+Z), +1 south side. */
  readonly side: -1 | 1;
  readonly halfX: number;
  readonly halfZ: number;
  readonly height: number;
  readonly scale: readonly [number, number, number];
  readonly hedge: string;
}
// Plot centres follow the road curve with the front anchored at the
// road-nearest corner, like the existing rural houses; the road
// falls steeply west of x=740 and is flat from x=760 east.
const plots: readonly VillagePlot[] = [
  { id: 'village:house-1', model: 'colonial-house-d6f8fd', x: 670, z: -179.7, side: 1, halfX: 3, halfZ: 3.6, height: 6.4, scale: [1, .9, .9], hedge: '#4c7a45' },
  { id: 'village:house-2', model: 'modern-cube-house-453bc4', x: 692, z: -219.6, side: -1, halfX: 3.6, halfZ: 3.6, height: 5.7, scale: [.9, .9, .9], hedge: '#577f4a' },
  { id: 'village:house-3', model: 'split-level-house-40fe1a', x: 688, z: -185.2, side: 1, halfX: 4.8, halfZ: 3.2, height: 5.8, scale: [.8, .8, .8], hedge: '#4c7a45' },
  { id: 'village:house-4', model: 'colonial-house-d6f8fd', x: 708, z: -231.9, side: -1, halfX: 3, halfZ: 3.6, height: 6.4, scale: [1, .9, .9], hedge: '#5d8a50' },
  { id: 'village:house-5', model: 'modern-cube-house-453bc4', x: 706, z: -194.3, side: 1, halfX: 3.6, halfZ: 3.6, height: 5.7, scale: [.9, .9, .9], hedge: '#4c7a45' },
  { id: 'village:house-6', model: 'split-level-house-40fe1a', x: 724, z: -242.4, side: -1, halfX: 4.8, halfZ: 3.2, height: 5.8, scale: [.8, .8, .8], hedge: '#577f4a' },
  { id: 'village:house-7', model: 'shopfront-house-43d94d', x: 722, z: -206.9, side: 1, halfX: 3.6, halfZ: 3.6, height: 6.3, scale: [.9, .85, .9], hedge: '#5d8a50' },
  { id: 'village:shop', model: 'corner-shop-5aec8c', x: 740, z: -216.3, side: 1, halfX: 4.2, halfZ: 4.2, height: 6.3, scale: [.95, .9, .95], hedge: '#4c7a45' },
  { id: 'village:house-8', model: 'split-level-house-40fe1a', x: 758, z: -225.2, side: 1, halfX: 4.8, halfZ: 3.2, height: 5.8, scale: [.8, .8, .8], hedge: '#577f4a' },
  { id: 'village:house-9', model: 'colonial-house-d6f8fd', x: 772, z: -255.6, side: -1, halfX: 3, halfZ: 3.6, height: 6.4, scale: [1, .9, .9], hedge: '#4c7a45' },
  { id: 'village:house-10', model: 'modern-cube-house-453bc4', x: 774, z: -228.3, side: 1, halfX: 3.6, halfZ: 3.6, height: 5.7, scale: [.9, .9, .9], hedge: '#5d8a50' },
];
const chapel = { l: 750, r: 762, n: -260.9, s: -250.9, wall: 4.2, ridge: 7.4 };
const tower = { x: 780, z: -262, tankR: 3.4, tankLo: 13.5, tankHi: 17.5 };
const green = { l: 660, r: 671, n: -207, s: -199 };
const notice = { x: 665.5, z: -201.5 };
const signs = [
  { x: 663, z: ruralRoadCenter(663, -1) + 6.4, side: 1 },
  { x: 785, z: ruralRoadCenter(785, -1) - 6.4, side: -1 },
] as const;
const shopForecourt = rect(733, 747, -227.5, -220.4);
const chapelYard = rect(748, 764, -263, -249.5);

const wall = (l: number, r: number, n: number, s: number, height: number) =>
  ({ corners: rect(l, r, n, s), height });
// Front-garden hedge runs along each plot front with a path gap.
const hedgeRuns = plots.flatMap(plot => {
  const frontZ = plot.z - plot.side * (plot.halfZ + 2.6);
  const l = plot.x - plot.halfX - 1.2, r = plot.x + plot.halfX + 1.2;
  return [
    { a: pt(l, frontZ), b: pt(plot.x - 1.1, frontZ), color: plot.hedge },
    { a: pt(plot.x + 1.1, frontZ), b: pt(r, frontZ), color: plot.hedge },
  ];
});
const solids = [
  ...plots.map(plot => wall(plot.x - plot.halfX, plot.x + plot.halfX,
    plot.z - plot.halfZ, plot.z + plot.halfZ, plot.height)),
  wall(chapel.l, chapel.r, chapel.n, chapel.s, chapel.ridge),
  { corners: octagon(tower.x, tower.z, 2.6), height: tower.tankHi },
  ...hedgeRuns.map(({ a, b }) => ({ corners: footprint(a, b, .22), height: .85 })),
  wall(notice.x - 1.1, notice.x + 1.1, notice.z - .15, notice.z + .15, 1.9),
  ...signs.map(sign => wall(sign.x - .12, sign.x + .12, sign.z - .12, sign.z + .12, 2.4)),
];

export const VILLAGE = {
  name: 'Heron Village',
  center: pt(740, ruralRoadCenter(740, -1)),
  plots,
  shop: pt(740, -216.3),
  chapel: pt(756, -255.9),
  tower: pt(tower.x, tower.z),
  green: pt(665.5, -203),
  bounds: { min: pt(658, -268), max: pt(788, -170) } as Bounds,
  // Garden/plot exclusion for vegetation, kept off the two existing
  // rural houses so their seeded garden plants stay put.
  gardenBounds: [
    ...plots.map(plot => ({ min: pt(plot.x - plot.halfX - 2, plot.z - plot.halfZ - 3.4),
      max: pt(plot.x + plot.halfX + 2, plot.z + plot.halfZ + 3.4) })),
    { min: pt(chapelYard[0]!.x, chapelYard[0]!.z), max: pt(chapelYard[2]!.x, chapelYard[2]!.z) },
    { min: pt(green.l, green.n), max: pt(green.r, green.s) },
    { min: pt(tower.x - 5, tower.z - 5), max: pt(tower.x + 5, tower.z + 5) },
  ] as readonly Bounds[],
  surfaces: [
    // Driveway/path approaches from each front door to the sidewalk,
    // following the road curve at both edges.
    ...plots.map(plot => {
      const frontAt = (x: number) => ruralRoadCenter(x, -1)
        + plot.side * (3.2 + 1.65);
      return { polygon: [pt(plot.x - 1.25, frontAt(plot.x - 1.25) - plot.side * .5),
        pt(plot.x + 1.25, frontAt(plot.x + 1.25) - plot.side * .5),
        pt(plot.x + 1.25, plot.z - plot.side * plot.halfZ),
        pt(plot.x - 1.25, plot.z - plot.side * plot.halfZ)],
        shade: 'approach' as const, y: .022 };
    }),
    { polygon: shopForecourt, shade: 'approach' as const, y: .026 },
    // Painted parking bays on the shop forecourt, at road-paint
    // height so they stay above the pavement render (F124 lesson).
    ...[734.5, 737.5, 740.5, 743.5].map(x => ({
      polygon: rect(x, x + .18, -227.2, -222.6), shade: 'line' as const, y: .054 })),
    { polygon: rect(734.5, 746.7, -222.78, -222.6), shade: 'line' as const, y: .054 },
    { polygon: chapelYard, shade: 'dirt' as const, y: .015 },
    { polygon: rect(green.l, green.r, green.n, green.s), shade: 'dirt' as const, y: .014 },
  ],
  solids,
  preview: pt(740, ruralRoadCenter(740, -1) + 4.1),
} as const;

export const VILLAGE_PLACEMENTS: readonly SceneryPlacement[] = plots.map(plot => ({
  id: plot.id, model: plot.model,
  position: [plot.x, 0, plot.z] as const, scale: plot.scale,
  yaw: plot.side > 0 ? Math.PI : 0,
  bounds: { min: pt(plot.x - plot.halfX - .12, plot.z - plot.halfZ - .12),
    max: pt(plot.x + plot.halfX + .12, plot.z + plot.halfZ + .12) },
}));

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
/** Static chapel, water tower, gardens and signs in the tile mesh. */
export function emitVillage(emit: Face): void {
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

  // Chapel: white nave, steep gable roof along Z, front tower with
  // spire and cross, lit lancet windows, churchyard fence + stones.
  const cx = (chapel.l + chapel.r) / 2;
  box(chapel.l, chapel.r, chapel.n, chapel.s, .02, chapel.wall, white, trim);
  for (const [x0, x1] of [[chapel.l - .35, cx], [chapel.r + .35, cx]] as const)
    quad([x0, chapel.wall, chapel.n - .3], [x0, chapel.wall, chapel.s + .3],
      [x1, chapel.ridge, chapel.s + .3], [x1, chapel.ridge, chapel.n - .3], roof);
  for (const z of [chapel.n, chapel.s])
    emit([chapel.l, chapel.wall, z], [chapel.r, chapel.wall, z],
      [cx, chapel.ridge, z], white);
  // Tower at the south front, spire and cross.
  box(cx - 1.7, cx + 1.7, chapel.s - .4, chapel.s + 2.6, .02, 8.6, white, trim);
  slab(octagon(cx, chapel.s + 1.1, 2.15), 8.6, 9.0, roofDark, roof);
  emit([cx - 1.9, 9.0, chapel.s + 1.1], [cx + 1.9, 9.0, chapel.s + 1.1],
    [cx, 12.6, chapel.s + 1.1], roofDark);
  emit([cx, 9.0, chapel.s - .8], [cx, 9.0, chapel.s + 3.0],
    [cx, 12.6, chapel.s + 1.1], roof);
  box(cx - .09, cx + .09, chapel.s + 1.02, chapel.s + 1.18, 12.5, 13.7, steelDark, steel);
  box(cx - .5, cx + .5, chapel.s + 1.02, chapel.s + 1.18, 13.15, 13.32, steelDark, steel);
  box(cx - .85, cx + .85, chapel.s + 2.6, chapel.s + 2.72, .05, 2.9, woodDark, wood);
  box(cx - .55, cx + .55, chapel.s + 2.6, chapel.s + 2.72, 5.6, 7.6, glass, '#46626e', FINISH.windowLit);
  for (const sideX of [chapel.l, chapel.r])
    for (const z of [-258.5, -255.9, -253.3])
      box(Math.min(sideX, sideX + (sideX === chapel.l ? -.1 : .1)),
        Math.max(sideX, sideX + (sideX === chapel.l ? -.1 : .1)),
        z - .55, z + .55, 1.7, 3.6, glass, '#46626e', FINISH.windowLit);
  // Churchyard: low fence with south gate gap, gravestones, path.
  for (const run of [
    [pt(748, -263), pt(764, -263)], [pt(764, -263), pt(764, -249.5)],
    [pt(764, -249.5), pt(758, -249.5)], [pt(754, -249.5), pt(748, -249.5)],
    [pt(748, -249.5), pt(748, -263)],
  ] as const) slab(footprint(run[0], run[1], .06), .1, .75, wood, woodDark);
  for (const [x, z] of [[749.6, -261.5], [751.2, -262.2], [762.4, -261.8],
    [760.8, -262.4], [749.8, -252], [762.2, -252.4]] as const)
    box(x - .32, x + .32, z - .09, z + .09, .05, .95, stone, '#c6c1b2');

  // Water tower: four legs with cross braces, octagonal tank, cone
  // roof and a lit beacon band; village landmark from the bridge.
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

  // Front gardens: hedge runs, flower beds and mailbox posts.
  for (const { a, b, color } of hedgeRuns)
    slab(footprint(a, b, .24), .02, .85, color, '#6a9a5c');
  for (const plot of plots) {
    const frontZ = plot.z - plot.side * (plot.halfZ + 1.5);
    box(plot.x - plot.halfX, plot.x - 1.6, frontZ - .5, frontZ + .5,
      .02, .22, '#7a5a40', '#c96a7a');
    box(plot.x + 1.6, plot.x + plot.halfX, frontZ - .5, frontZ + .5,
      .02, .22, '#7a5a40', '#d8b13c');
    const mailZ = plot.z - plot.side * (plot.halfZ + 3.1);
    box(plot.x + 1.45, plot.x + 1.58, mailZ - .07, mailZ + .07, 0, 1.05, woodDark, wood);
    box(plot.x + 1.3, plot.x + 1.75, mailZ - .22, mailZ + .22, 1.0, 1.32, steel, steelDark);
  }
  // Shop sign board over the forecourt and crate stack by the door.
  box(736.4, 743.6, -221.1, -220.9, 3.4, 4.5, '#eef0e8', '#f7f8f2');
  box(736.4, 743.6, -221.18, -221.1, 4.05, 4.5, '#3f7d6b', '#4c8a76');
  for (const [x, z, y] of [[745.6, -222.2, 0], [745.6, -221.3, 0], [745.6, -221.75, .62]] as const)
    box(x - .4, x + .4, z - .4, z + .4, y, y + .6, wood, woodDark);

  // Village green: notice board, bench slabs and flag pole.
  box(notice.x - 1.1, notice.x + 1.1, notice.z - .12, notice.z + .12,
    .75, 1.9, wood, woodDark);
  box(notice.x - .9, notice.x + .9, notice.z + .12, notice.z + .18,
    .95, 1.75, '#eef0e8', '#f7f8f2');
  for (const dx of [-1.35, 1.35])
    box(notice.x + dx - .07, notice.x + dx + .07, notice.z - .07, notice.z + .07,
      0, 2.15, woodDark, wood);
  box(662.4, 664.4, -204.4, -203.9, .42, .55, wood, woodDark);
  box(666.8, 668.8, -204.4, -203.9, .42, .55, wood, woodDark);
  box(665.44, 665.56, -205.56, -205.44, 0, 6.4, steelDark, steel);
  box(665.56, 667.1, -205.54, -205.46, 5.55, 6.35, '#3f7d6b', '#4c8a76');

  // Village signs at both entrances, boards facing oncoming traffic.
  for (const sign of signs) {
    for (const dx of [-1.2, 1.2])
      box(sign.x + dx - .07, sign.x + dx + .07, sign.z - .07, sign.z + .07,
        0, 2.4, steelDark, steel);
    box(sign.x - 1.8, sign.x + 1.8, sign.z - .09, sign.z + .09,
      1.35, 2.4, '#eef0e8', '#f7f8f2');
    box(sign.x - 1.8, sign.x + 1.8, sign.z + sign.side * .09,
      sign.z + sign.side * .15, 2.0, 2.4, '#3f7d6b', '#4c8a76');
  }
}
