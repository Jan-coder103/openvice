import type { Vertex } from './building-art.ts';
import { DOWNTOWN } from './downtown.ts';
import type { Bounds, Point } from './island.ts';
import { FINISH } from './surface-finish.ts';

/** F104: the civic square and shaded pocket park on the parcels F102
 * reserved (civic-and-retail-3 and south-frontage-3, column 3 between the
 * 1162 and 1206 cross streets). Original procedural geometry in the F102/
 * F103 style: tile-clipped island triangles, simple solid footprints,
 * authored pavement surfaces and resident walks. Benches and signs reuse
 * the approved scenery models, lamps join the F078 knockdown pool inside
 * the existing night budget, and no new asset, light, render pass, actor
 * cap or traffic lane is added. Furniture and pedestrians stay off the
 * vehicle lanes; bollards close every entrance to cars. */

export interface CivicSurface {
  readonly polygon: readonly Point[];
  readonly shade: 'approach' | 'promenade' | 'promenadeEdge' | 'line' | 'meadow';
  readonly y: number;
}
export interface CivicSolid {
  readonly corners: readonly Point[];
  readonly height: number;
  readonly base?: number;
}
export interface CivicFurniture {
  readonly id: string;
  readonly kind: 'bench' | 'sign' | 'lamp';
  readonly position: Point;
  readonly yaw: number;
}
export interface CivicEntrance {
  readonly id: string;
  /** On the existing F102 sidewalk outside the parcel. */
  readonly outside: Point;
  /** Just inside the square or park. */
  readonly inside: Point;
}

const p = (x: number, z: number): Point => ({ x, z });
const parcel = (id: string): Bounds => DOWNTOWN.blocks.find(b => b.id === id)!;
const squareParcel = parcel(DOWNTOWN.reservations.civicSquare);
const parkParcel = parcel(DOWNTOWN.reservations.pocketPark);
const cx = (squareParcel.min.x + squareParcel.max.x) / 2; // 1184
const fountain = p(cx, -144.5);

const rect = (l: number, r: number, n: number, s: number): Point[] =>
  [p(l, n), p(r, n), p(r, s), p(l, s)];
/** Oriented rectangle, length along the tangent, corners in solid order. */
function oriented(center: Point, tangent: Point, length: number, width: number): Point[] {
  const len = Math.hypot(tangent.x, tangent.z) || 1;
  const tx = tangent.x / len, tz = tangent.z / len;
  const nx = -tz, nz = tx;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) =>
    p(center.x + tx * a! * length / 2 + nx * b! * width / 2,
      center.z + tz * a! * length / 2 + nz * b! * width / 2));
}
const ring = (center: Point, radius: number, count: number, phase = 0): Point[] =>
  Array.from({ length: count }, (_, i) => {
    const a = phase + i * 2 * Math.PI / count;
    return p(center.x + Math.cos(a) * radius, center.z + Math.sin(a) * radius);
  });
const yawToward = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);

// --- Ground surfaces -------------------------------------------------------
// Plaza paving fills the square parcel; terracotta bands and a teal
// fountain disc sit a hair above it. Entrance connectors cross the verge
// to the F102 sidewalks at curb-cut height, so the raised curb drops
// exactly where walkers enter (the F102/F103 approach convention).
const plaza = { l: squareParcel.min.x + .8, r: squareParcel.max.x - .8,
  n: squareParcel.min.z + 1.05, s: squareParcel.max.z - .8 };
const surfaces: CivicSurface[] = [
  { polygon: rect(plaza.l, plaza.r, plaza.n, plaza.s), shade: 'approach', y: .020 },
  // Terracotta border band just inside the plaza edge.
  { polygon: rect(plaza.l, plaza.r, plaza.n, plaza.n + 1.2), shade: 'promenade', y: .0215 },
  { polygon: rect(plaza.l, plaza.r, plaza.s - 1.2, plaza.s), shade: 'promenade', y: .0215 },
  { polygon: rect(plaza.l, plaza.l + 1.2, plaza.n, plaza.s), shade: 'promenade', y: .0215 },
  { polygon: rect(plaza.r - 1.2, plaza.r, plaza.n, plaza.s), shade: 'promenade', y: .0215 },
  // Fountain apron: pale disc with a teal ring under the basin.
  { polygon: ring(fountain, 5.6, 24), shade: 'promenade', y: .0215 },
  { polygon: ring(fountain, 4.7, 24), shade: 'promenadeEdge', y: .0225 },
  // Entrances: north to the boulevard sidewalk, south to the downtown-
  // south avenue sidewalk, west/east to the cross-street sidewalks.
  { polygon: rect(cx - 3.5, cx + 3.5, -167.4, plaza.n), shade: 'approach', y: .043 },
  { polygon: rect(cx - 3.5, cx + 3.5, plaza.s, -121.7), shade: 'approach', y: .043 },
  { polygon: rect(1168.4, plaza.l, fountain.z - 3.5, fountain.z + 3.5), shade: 'approach', y: .043 },
  { polygon: rect(plaza.r, 1199.6, fountain.z - 3.5, fountain.z + 3.5), shade: 'approach', y: .043 },
];

const entrances: CivicEntrance[] = [
  { id: 'square-north', outside: p(cx, -168.2), inside: p(cx, plaza.n + 2) },
  { id: 'square-south', outside: p(cx, -123), inside: p(cx, plaza.s - 2) },
  { id: 'square-west', outside: p(1167.4, fountain.z), inside: p(plaza.l + 2, fountain.z) },
  { id: 'square-east', outside: p(1200.6, fountain.z), inside: p(plaza.r - 2, fountain.z) },
];

// --- Furniture, planting and solids ---------------------------------------
const furniture: CivicFurniture[] = [];
const solids: CivicSolid[] = [];
const bench = (id: string, position: Point, facing: Point) =>
  furniture.push({ id, kind: 'bench', position, yaw: yawToward(position, facing) });
const lamp = (id: string, position: Point) =>
  furniture.push({ id, kind: 'lamp', position, yaw: yawToward(position, fountain) });

// Corner lamps, at least 22 m apart so every one survives the F078
// 17 m spacing filter in the shared knockdown pool.
for (const [i, x] of [plaza.l + 2.2, plaza.r - 2.2].entries())
  for (const [j, z] of [plaza.n + 2.7, plaza.s - 2.7].entries())
    lamp(`civic:square-lamp-${i * 2 + j}`, p(x, z));
// Diagonal benches face the fountain across its apron.
for (const [i, a] of [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4].entries()) {
  const at = p(fountain.x + Math.cos(a) * 6.4, fountain.z + Math.sin(a) * 6.4);
  bench(`civic:fountain-bench-${i}`, at, fountain);
}
furniture.push(
  { id: 'civic:square-sign-north', kind: 'sign', position: p(cx - 4.2, plaza.n + 1.8), yaw: Math.PI },
  { id: 'civic:square-sign-south', kind: 'sign', position: p(cx + 4.2, plaza.s - 1.8), yaw: 0 },
);

// Pergolas shade the east and west seating rows; only the posts and the
// slatted roof are solid, the benches beneath stay walkable scenery.
interface Pergola { readonly l: number; readonly r: number; readonly n: number; readonly s: number }
const pergolas: Pergola[] = [
  { l: plaza.l + 1.4, r: plaza.l + 4.6, n: fountain.z - 7.5, s: fountain.z + 7.5 },
  { l: plaza.r - 4.6, r: plaza.r - 1.4, n: fountain.z - 7.5, s: fountain.z + 7.5 },
];
for (const [i, g] of pergolas.entries()) {
  for (const x of [g.l + .35, g.r - .35])
    for (const z of [g.n + .35, g.s - .35])
      solids.push({ corners: rect(x - .11, x + .11, z - .11, z + .11), height: 2.62 });
  solids.push({ corners: rect(g.l - .25, g.r + .25, g.n - .25, g.s + .25), height: 2.8, base: 2.62 });
  const midX = (g.l + g.r) / 2;
  for (const [j, dz] of [-3.8, 3.8].entries())
    bench(`civic:pergola-bench-${i * 2 + j}`, p(midX, fountain.z + dz), fountain);
}

// Corner planters carry the square's shade trees; two more flank the
// north entrance. Tree trunks are the only planting solids.
interface Tree { readonly at: Point; readonly scale: number; readonly tone: number }
const trees: Tree[] = [];
interface Planter { readonly corners: Point[]; readonly soil: Point[] }
const planters: Planter[] = [];
function planter(center: Point, length: number, width: number, tangent: Point = p(1, 0)): void {
  const corners = oriented(center, tangent, length, width);
  planters.push({ corners, soil: oriented(center, tangent, length - .5, width - .5) });
  solids.push({ corners, height: .52 });
}
for (const x of [plaza.l + 3.1, plaza.r - 3.1])
  for (const z of [plaza.n + 6.2, plaza.s - 6.2]) {
    planter(p(x, z), 3.6, 2.4);
    trees.push({ at: p(x, z), scale: 1.05, tone: trees.length % 3 });
  }
for (const dx of [-6.2, 6.2]) {
  planter(p(cx + dx, plaza.n + 2.6), 2.2, 2.2);
  trees.push({ at: p(cx + dx, plaza.n + 2.6), scale: .9, tone: trees.length % 3 });
}
for (const tree of trees)
  solids.push({ corners: rect(tree.at.x - .17, tree.at.x + .17, tree.at.z - .17, tree.at.z + .17), height: 2.4 });

// Fountain basin and pedestal solids; the water itself is visual only.
solids.push({ corners: ring(fountain, 3.65, 12, Math.PI / 12), height: .62 });
solids.push({ corners: ring(fountain, .62, 8), height: 1.78 });

// Bollards close every entrance to vehicles while walkers pass between.
const bollards: Point[] = [];
for (const [x, z, dx, dz] of [
  [cx, plaza.n + .7, 1, 0], [cx, plaza.s - .7, 1, 0],
  [plaza.l + .7, fountain.z, 0, 1], [plaza.r - .7, fountain.z, 0, 1],
] as const)
  for (const offset of [-1.9, 0, 1.9]) bollards.push(p(x + dx * offset, z + dz * offset));
for (const at of bollards)
  solids.push({ corners: rect(at.x - .13, at.x + .13, at.z - .13, at.z + .13), height: .78 });

// Residents stroll a rectangular loop around the fountain, clear of the
// benches, pergolas, planters and lamps. The loop stays on plaza paving,
// so the existing concrete-run path builder keeps it whole.
const loopWalk: Point[] = [];
{
  const l = cx - 7.6, r = cx + 7.6, n = fountain.z - 12, s = fountain.z + 12;
  const corners = [p(l, n), p(r, n), p(r, s), p(l, s)];
  for (let i = 0; i < 4; i++) {
    const a = corners[i]!, b = corners[(i + 1) % 4]!;
    const steps = Math.round(Math.hypot(b.x - a.x, b.z - a.z) / .5);
    for (let j = 0; j < steps; j++)
      loopWalk.push(p(a.x + (b.x - a.x) * j / steps, a.z + (b.z - a.z) * j / steps));
  }
  loopWalk.push(loopWalk[0]!);
}

export const CIVIC = {
  squareParcel, parkParcel, fountain, plaza, surfaces, entrances,
  furniture, solids, walks: [loopWalk] as readonly (readonly Point[])[],
  bounds: [
    { min: p(1168, -168), max: p(1200, -121) },
  ] as readonly Bounds[],
  center: fountain,
  viewBounds: { min: p(1158, -172), max: p(1210, -56) } satisfies Bounds,
  preview: {
    square: p(cx, plaza.s - 2.5),
    park: p(cx, parkParcel.min.z + 3),
  },
} as const;

/** Ground-level solid test for saved spawns and lamp clearance. */
export function insideCivicSolid(point: Point, padding: number): boolean {
  if (!CIVIC.bounds.some(b => point.x >= b.min.x - padding && point.x <= b.max.x + padding
    && point.z >= b.min.z - padding && point.z <= b.max.z + padding)) return false;
  return solids.some(s => !s.base && s.corners.every((a, i) => {
    const b = s.corners[(i + 1) % s.corners.length]!;
    return (b.x - a.x) * (point.z - a.z) - (b.z - a.z) * (point.x - a.x)
      >= -padding * Math.hypot(b.x - a.x, b.z - a.z);
  }));
}

type Emit = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number) => void;
const stone = '#d9c9a8', stoneDark = '#b39b72', terracotta = '#c47a56';
const soil = '#6b4a33', timber = '#8a5f3d', timberDark = '#6e4a2f';
const water = '#57b8c4', waterPale = '#cdeef2', cream = '#f5ead1', teal = '#2e6f73';
const leafTones = ['#397456', '#4c8a52', '#5c9a5e'] as const;

/** Original low-poly art; lit fountain-rim studs reuse the F078 window
 * finish instead of adding a real light. */
export function emitCivic(emit: Emit): void {
  const quad = (a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: string, finish?: number) => {
    emit(a, b, c, color, finish); emit(a, c, d, color, finish);
  };
  const at = (q: Point, y: number): Vertex => [q.x, y, q.z];
  /** Vertical prism over a convex footprint, optionally tapered. */
  function prism(corners: readonly Point[], y0: number, y1: number, color: string,
    top = color, shrink = 0, center?: Point, finish?: number) {
    const upper = shrink && center
      ? corners.map(q => p(center.x + (q.x - center.x) * (1 - shrink),
        center.z + (q.z - center.z) * (1 - shrink)))
      : corners;
    for (let i = 0; i < corners.length; i++) {
      const j = (i + 1) % corners.length;
      quad(at(corners[i]!, y0), at(corners[j]!, y0), at(upper[j]!, y1), at(upper[i]!, y1), color, finish);
    }
    for (let i = 2; i < upper.length; i++)
      emit(at(upper[0]!, y1), at(upper[i]!, y1), at(upper[i - 1]!, y1), top, finish);
    if (y0 > .05)
      for (let i = 2; i < corners.length; i++)
        emit(at(corners[0]!, y0), at(corners[i - 1]!, y0), at(corners[i]!, y0), color);
  }
  const box = (l: number, r: number, n: number, s: number, y0: number, y1: number,
    color: string, top = color, finish?: number) => prism(rect(l, r, n, s), y0, y1, color, top, 0, undefined, finish);
  /** Flattened octahedron canopy or shrub blob. */
  function blob(center: Point, radius: number, base: number, top: number, color: string) {
    const waist = ring(center, radius, 8, Math.PI / 8);
    const y = base + (top - base) * .42;
    for (let i = 0; i < 8; i++) {
      const a = waist[i]!, b = waist[(i + 1) % 8]!;
      emit(at(a, y), at(b, y), [center.x, top, center.z], color);
      emit(at(b, y), at(a, y), [center.x, base, center.z], color);
    }
  }
  function tree({ at: pos, scale, tone }: Tree) {
    const trunk = ring(pos, .19 * scale, 6);
    prism(trunk, .45, 2.35 * scale, timberDark, timberDark, .35, pos);
    const leaf = leafTones[tone]!;
    blob(pos, 2.05 * scale, 1.95 * scale, 4.35 * scale, leaf);
    blob(p(pos.x + .85 * scale, pos.z - .5 * scale), 1.25 * scale,
      2.7 * scale, 4.7 * scale, leafTones[(tone + 1) % 3]!);
    blob(p(pos.x - .9 * scale, pos.z + .55 * scale), 1.1 * scale,
      2.55 * scale, 4.45 * scale, leafTones[(tone + 2) % 3]!);
  }
  function shrub(center: Point, radius: number, tone: number) {
    blob(center, radius, .42, .42 + radius * 1.35, leafTones[tone % 3]!);
  }

  // Fountain: stepped basin, still water, pedestal, upper bowl and
  // static arched jets falling back into the basin.
  prism(ring(fountain, 3.85, 12, Math.PI / 12), 0, .18, stoneDark, stone);
  prism(ring(fountain, 3.65, 12, Math.PI / 12), .18, .58, stone, stoneDark);
  prism(ring(fountain, 3.78, 12, Math.PI / 12), .58, .68, terracotta, terracotta);
  prism(ring(fountain, 3.3, 12, Math.PI / 12), .5, .56, water, waterPale);
  prism(ring(fountain, .62, 8), .5, 1.42, stone, stoneDark, .25, fountain);
  prism(ring(fountain, 1.38, 12, Math.PI / 12), 1.42, 1.62, stone, terracotta, -.12, fountain);
  prism(ring(fountain, 1.22, 12, Math.PI / 12), 1.6, 1.66, water, waterPale);
  prism(ring(fountain, .2, 6), 1.62, 2.24, stoneDark, stone, .3, fountain);
  blob(fountain, .3, 2.14, 2.52, waterPale);
  const jet = (angle: number, fromR: number, fromY: number, toR: number, toY: number, lift: number) => {
    const dir = p(Math.cos(angle), Math.sin(angle));
    const side = p(-dir.z * .045, dir.x * .045);
    let prev: Vertex | undefined, prevSide: Vertex | undefined;
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      const r = fromR + (toR - fromR) * t;
      const y = fromY + (toY - fromY) * t + lift * 4 * t * (1 - t);
      const q = p(fountain.x + dir.x * r, fountain.z + dir.z * r);
      const here: Vertex = [q.x + side.x, y, q.z + side.z];
      const there: Vertex = [q.x - side.x, y, q.z - side.z];
      if (prev && prevSide) quad(prev, here, there, prevSide, waterPale);
      prev = here; prevSide = there;
    }
  };
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + Math.PI / 8;
    jet(a, .16, 2.34, 2.95, .58, .55);
    jet(a + Math.PI / 8, 1.3, 1.68, 3.15, .58, .3);
  }
  // Lit rim studs: emissive finish only, inside the F078 budget.
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6 + Math.PI / 12;
    const q = p(fountain.x + Math.cos(a) * 3.78, fountain.z + Math.sin(a) * 3.78);
    box(q.x - .09, q.x + .09, q.z - .09, q.z + .09, .68, .8, cream, cream, FINISH.windowLit);
  }

  for (const g of pergolas) {
    for (const x of [g.l + .35, g.r - .35])
      for (const z of [g.n + .35, g.s - .35]) {
        box(x - .11, x + .11, z - .11, z + .11, 0, 2.62, timber, timberDark);
        box(x - .17, x + .17, z - .17, z + .17, 0, .3, stoneDark, stone);
      }
    // Side beams plus cross slats: shade without a solid roof slab.
    for (const x of [g.l + .35, g.r - .35])
      box(x - .14, x + .14, g.n - .2, g.s + .2, 2.5, 2.68, timberDark, timber);
    for (let z = g.n - .1; z <= g.s + .1; z += .62)
      box(g.l - .25, g.r + .25, z - .09, z + .09, 2.68, 2.8, timber, timberDark);
  }

  for (const [i, item] of planters.entries()) {
    prism(item.corners, 0, .5, terracotta, stoneDark);
    prism(item.soil, .5, .56, soil, soil);
    const c = item.corners.reduce((a, q) => p(a.x + q.x / 4, a.z + q.z / 4), p(0, 0));
    shrub(p(c.x - 1.15, c.z + .45), .42, i);
    shrub(p(c.x + 1.2, c.z - .4), .38, i + 1);
  }
  for (const item of trees) tree(item);
  for (const atPos of bollards) {
    box(atPos.x - .13, atPos.x + .13, atPos.z - .13, atPos.z + .13, 0, .68, teal, teal);
    box(atPos.x - .16, atPos.x + .16, atPos.z - .16, atPos.z + .16, .68, .78, cream, cream);
  }
}
