import type { Vertex } from './building-art.ts';
import type { Bounds, Point } from './island.ts';
import type { SceneryPlacement } from './scenery.ts';
import { FINISH } from './surface-finish.ts';

/**
 * F121: Portside Works, the industrial district on the grass block
 * between the north local road and the boulevard, south-west of the
 * harbor mouth (lot x 250.5-298.5, z -177.5..-139). The block was
 * empty apart from the dirt court off the north road; that court is
 * now the paved truck gate drive, and the court turning disc became
 * the warehouse forecourt. The Palm Cup Café and its golden palm stay
 * west of the fence, the north-front-8 house north of it, the x 301
 * junction crossing east of it and the town-edge breakdown verge
 * south of it on the boulevard. Axis-aligned like the town plots.
 *
 * Three original firms share the yard: Marlin Freight (walk-in
 * warehouse, open roller door, racked interior with an office
 * corner), Heron Bay Packing (closed factory hall, office annex,
 * two smoking chimneys) and Bayshore Tanks (bunded tank farm with
 * silos and a pipe rack). A fenced loading yard, container stacks,
 * a rail siding with two static wagons (no train simulation),
 * parked trucks and a worker cast fill the ground between them.
 * The warehouse roof rides the skyline-upper cutaway slot so the
 * interior reads from the game camera once the player steps inside.
 * Constants stay local so island.ts can import the solids without a
 * cycle; tests pin the placement against roads and neighbours.
 */
const rect = (l: number, r: number, n: number, s: number): readonly Point[] =>
  [{ x: l, z: n }, { x: r, z: n }, { x: r, z: s }, { x: l, z: s }];

export type PortsideSolid = Readonly<{ corners: readonly Point[]; height: number; base?: number }>;
const solid = (l: number, r: number, n: number, s: number, height: number, base = 0): PortsideSolid =>
  ({ corners: rect(l, r, n, s), height, ...(base ? { base } : {}) });

// Perimeter fence runs [l, r, n, s]; truck gate gap in the north run
// (x 260.8-266.2, the old court drive), pedestrian gate in the south
// run (x 256.4-258.6 west of the breakdown verge, path to boulevard).
// corner steps south so the fence clears the north-road sidewalk.
const fenceRuns: readonly (readonly [number, number, number, number])[] = [
  [251.1, 258, -173.75, -173.45], [257.85, 258.15, -176.4, -173.45],
  [258, 260.8, -176.55, -176.25], [266.2, 297.9, -176.55, -176.25],
  [297.75, 298.05, -176.4, -140.1],
  [251.1, 256.4, -140.25, -139.95], [258.6, 297.9, -140.25, -139.95],
  [250.95, 251.25, -173.6, -140.1],
];

export const PORTSIDE_WAREHOUSE_SHELL_SOLIDS: readonly PortsideSolid[] = [
  // Marlin Freight warehouse walls (walk-in; south roller door open,
  // pedestrian door in the east wall, lintels above both).
  solid(252.5, 272.5, -171.5, -171.15, 7.2),
  solid(252.5, 252.85, -171.5, -157.5, 7.2),
  solid(272.15, 272.5, -171.5, -160.2, 7.2), solid(272.15, 272.5, -158.8, -157.5, 7.2),
  solid(272.15, 272.5, -160.2, -158.8, 7.2, 2.35),
  solid(252.5, 259, -157.85, -157.5, 7.2), solid(265.5, 272.5, -157.85, -157.5, 7.2),
  solid(259, 265.5, -157.85, -157.5, 7.2, 4.3),
  solid(252.2, 272.8, -171.8, -157.2, 7.55, 7.2), // roof slab (cutaway)
  solid(266, 272.5, -157.5, -155.6, .95), // loading dock platform
];

const solids: readonly PortsideSolid[] = [
  ...fenceRuns.map(([l, r, n, s]) => solid(l, r, n, s, 2.2)),
  // Open truck-gate leaves, swung flat inside the fence.
  solid(260.65, 260.95, -176.4, -173.9, 2.1), solid(266.05, 266.35, -176.4, -173.9, 2.1),
  solid(258.3, 260.5, -175.9, -173.5, 2.7), // guard booth, west of the gate
  solid(266.9, 267.2, -174.6, -174.3, 1.05), // barrier post

  ...PORTSIDE_WAREHOUSE_SHELL_SOLIDS,
  // Warehouse interior: rack rows, office corner partitions and desk.
  solid(254, 262, -170.8, -169.6, 4.6), solid(262.8, 270, -170.8, -169.6, 4.6),
  solid(253.2, 254.4, -169, -163, 4.6), solid(253.2, 254.4, -162.2, -159.6, 4.6),
  solid(270.6, 271.8, -169, -164, 4.6), solid(270.6, 271.8, -163.2, -162.4, 4.6),
  solid(257, 265, -166.2, -165, 4.6),
  solid(267, 272.15, -162, -161.75, 3.1), solid(267, 267.25, -162, -159.8, 3.1),
  solid(268.2, 270.6, -160.6, -159.9, .78), // office desk
  solid(271.3, 271.95, -161.5, -158.6, 1.9), // filing cabinets
  solid(255.6, 257.4, -160.4, -158.8, 1.5), // crate stack by the door
  solid(266.4, 267.9, -164.6, -163.2, 1.3), // pallet stack in the aisle end

  // Heron Bay Packing factory block, office annex and chimneys.
  solid(280, 297, -174, -162, 8.6),
  solid(279.7, 297.3, -174.3, -161.7, 8.95, 8.6), // roof slab
  solid(280, 286.5, -162, -157.8, 3.7),
  solid(279.8, 286.7, -162.2, -157.6, 3.95, 3.7),
  solid(288.05, 289.95, -176.25, -174.35, 15), // chimney west
  solid(293.85, 296.15, -176.45, -174.15, 19), // chimney east

  // Bayshore Tanks: bund walls (gap on the west), tanks, silos, pump house.
  solid(281, 297.2, -156.15, -155.85, .55), solid(281, 297.2, -145.05, -144.75, .55),
  solid(296.9, 297.2, -156, -144.9, .55),
  solid(281, 281.3, -156, -152.4, .55), solid(281, 281.3, -149.6, -144.9, .55),
  solid(282.3, 287.3, -155.1, -150.1, 5.6), solid(288.1, 293.1, -155.1, -150.1, 5.6),
  solid(282.3, 287.3, -149.9, -144.9, 5.6), solid(288.1, 293.1, -149.9, -144.9, 5.6),
  // Tank footprints above are the bounding squares; the round art
  // sits inside them, so corners block a little early (arcade).
  solid(293.8, 296.8, -154.3, -151.3, 9.5), solid(293.8, 296.8, -150.1, -147.1, 9.5),
  solid(278.5, 281, -154, -151, 2.9), // pump house

  // Container stacks: west fence pair, one by the factory, one yard stack.
  solid(251.7, 254.1, -171, -165, 5.2), solid(251.7, 254.1, -164.6, -158.6, 2.6),
  solid(251.7, 254.1, -158.2, -155.2, 2.6),
  solid(293.9, 297.3, -161, -158.6, 2.6),
  solid(275, 281, -149.2, -146.8, 5.2),
  // Yard crate, pallet, barrel and cable-drum groups.
  solid(255, 258.4, -154.6, -152.8, 1.4), solid(259, 260.8, -154.4, -153, 1.1),
  solid(276.8, 278.4, -156.8, -155.4, 1.2), solid(287.5, 289.7, -160.6, -159.2, 1.25),
  solid(252, 253.6, -148.2, -146.8, 1.5), // cable drums by the parking bays
  solid(296.2, 297.6, -144.4, -143.2, 1.1), // barrels by the bund corner
  // Rail siding wagons and buffer stops.
  solid(270, 281.5, -143.5, -140.7, 3.7), solid(283, 293, -143.4, -140.8, 3.5),
  solid(252.8, 253.6, -143, -141.2, 1.1), solid(296.2, 297, -143, -141.2, 1.1),
  // Sign pylon by the truck gate, dumpsters, lamp posts.
  solid(259.05, 259.35, -177.6, -177.3, 5.2),
  solid(273, 275.5, -176.3, -175.1, 1.25), solid(279.9, 282.2, -157.2, -156, 1.25),
  ...([[254, -152], [270, -150], [286, -158.5], [295.5, -143.8], [254.5, -174.5],
    [276, -168]] as const).map(([x, z]) => solid(x - .09, x + .09, z - .09, z + .09, 5.4)),
  // Parked vehicle and forklift footprints (models below).
  solid(260.1, 263.9, -168.75, -167.05, 2.38), solid(254.6, 258.4, -152, -150.4, 2.38),
  solid(268.3, 270.1, -154.4, -149.2, 2.44), solid(252.2, 257, -151.2, -149.4, 1.6),
  solid(275.2, 277.8, -170.1, -161.9, 3.4),
];

const bounds: Bounds = { min: { x: 250.5, z: -177 }, max: { x: 298.5, z: -139 } };

export const PORTSIDE = {
  name: 'Portside Works',
  center: { x: 274.5, z: -158 },
  bounds,
  solids,
  fenceRuns,
  /** Truck gate in the north fence, on the old court drive. */
  gate: { x: 263.5, z: -176.4 },
  /** Pedestrian gate in the south fence, path to the boulevard. */
  footGate: { x: 257.5, z: -140.1 },
  /** Warehouse roller door (open, grade level) and interior centre. */
  warehouseDoor: { x: 262.25, z: -157.5 },
  warehouse: { min: { x: 252.5, z: -171.5 }, max: { x: 272.5, z: -157.5 } },
  /** F087 handover points on the loading dock apron and office front. */
  dock: { x: 266.8, z: -154.6 },
  office: { x: 283.2, z: -156.6 },
  /** Chimney mouths for the smoke layer. */
  chimneys: [
    { x: 289, z: -175.3, top: 15 },
    { x: 295, z: -175.3, top: 19 },
  ],
  preview: { x: 257.5, z: -136.2 },
  surfaces: [
    // Yard concrete in two convex pieces (stepped north-west corner).
    { polygon: rect(251.1, 297.9, -173.6, -140.1), shade: 'approach' as const, y: .020 },
    { polygon: rect(258, 297.9, -176.4, -173.6), shade: 'approach' as const, y: .020 },
    // Truck drive from the north road over the old dirt court.
    { polygon: rect(259, 268, -182.2, -171.5), shade: 'local' as const, y: .024 },
    { polygon: rect(254.5, 259, -182.2, -175), shade: 'local' as const, y: .023 },
    { polygon: rect(258, 280, -176.4, -172), shade: 'local' as const, y: .023 },
    // Yard driving lanes and turning apron.
    { polygon: rect(251.5, 297.5, -157.2, -147.8), shade: 'local' as const, y: .022 },
    { polygon: rect(272.5, 280, -176, -147.8), shade: 'local' as const, y: .022 },
    // Dock and office aprons, parking bays, foot path to the boulevard.
    { polygon: rect(258.5, 273, -157.5, -154.4), shade: 'approach' as const, y: .026 },
    { polygon: rect(279.5, 297.5, -162, -156.2), shade: 'approach' as const, y: .026 },
    { polygon: rect(251.6, 257.6, -155.2, -144.6), shade: 'approach' as const, y: .024 },
    { polygon: rect(256.4, 258.6, -140.1, -133.2), shade: 'approach' as const, y: .022 },
    // Rail siding ballast along the south fence.
    { polygon: rect(252, 297.5, -143.7, -140.5), shade: 'dirt' as const, y: .021 },
    // Warehouse interior floor over the yard lane.
    { polygon: rect(252.85, 272.15, -171.15, -157.85), shade: 'approach' as const, y: .027 },
    // Tank bund floor.
    { polygon: rect(281.3, 296.9, -155.85, -145.05), shade: 'approach' as const, y: .024 },
  ],
} as const;

export function insidePortsideSolid(p: Point, padding: number): boolean {
  const { min, max } = bounds;
  if (p.x < min.x - padding || p.x > max.x + padding
    || p.z < min.z - padding || p.z > max.z + padding) return false;
  return solids.some(({ corners, base }) => !base &&
    p.x >= corners[0]!.x - padding && p.x <= corners[2]!.x + padding &&
    p.z >= corners[0]!.z - padding && p.z <= corners[2]!.z + padding);
}

/**
 * Registered-model placements streamed with their tiles, like the
 * construction forklifts: two forklifts (warehouse interior + yard),
 * a delivery van at the dock, a pickup in the staff bays and a
 * garbage truck at the factory doors. Static and solid via the
 * authored solids above where they stand in the yard; the van and
 * truck footprints are solids of their own below.
 */
const placement = (id: string, model: SceneryPlacement['model'], x: number, z: number,
  y: number, halfX: number, halfZ: number, yaw = 0, scale = 1): SceneryPlacement => ({
  id: `portside:${id}`, model, yaw, position: [x, y, z],
  scale: [scale, scale, scale],
  bounds: { min: { x: x - halfX - .12, z: z - halfZ - .12 },
    max: { x: x + halfX + .12, z: z + halfZ + .12 } },
});
export const PORTSIDE_PLACEMENTS: readonly SceneryPlacement[] = [
  placement('forklift-warehouse', 'cargo-forklift-91f591', 262, -167.9, -.032, 1.81, .75, Math.PI / 2),
  placement('forklift-yard', 'cargo-forklift-91f591', 256.5, -151.2, -.032, .75, 1.81, Math.PI / 2),
  placement('dock-van', 'boxy-delivery-van-a3ceae', 269.2, -151.8, .027, .88, 2.52, Math.PI, .84),
  placement('staff-pickup', 'suburban-pickup-truck-d15ea2', 254.6, -150.3, .027, .84, 2.35,
    Math.PI / 2, .84),
  placement('factory-truck', 'garbage-truck-a7ffbf', 276.5, -166, .027, 1.3, 4, 0),
];

type Face = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number,
  upper?: true) => void;
const glyphs: Record<string, readonly string[]> = {
  A: ['01110', '10001', '11111', '10001', '10001'],
  B: ['11110', '10001', '11110', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '01111'],
  D: ['11100', '10010', '10001', '10010', '11100'],
  E: ['11111', '10000', '11110', '10000', '11111'],
  F: ['11111', '10000', '11110', '10000', '10000'],
  G: ['01111', '10000', '10111', '10001', '01110'],
  H: ['10001', '10001', '11111', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '01110'],
  K: ['10001', '10010', '11100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001'],
  O: ['01110', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '11110', '10000', '10000'],
  R: ['11110', '10001', '11110', '10100', '10010'],
  S: ['01111', '10000', '01110', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100'],
  W: ['10001', '10001', '10101', '11011', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100'],
  '1': ['00100', '01100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00110', '01000', '11111'],
};


/** Emit the full tile art, or one named source for offline prefab export. */
export function emitPortside(emitFace: Face): void {
  const emit: Face = emitFace;
  const steel = '#5d686e', steelDark = '#454f54', rust = '#9a5a3c', rustDark = '#7c452c',
    cream = '#f2ead2', mark = '#e8e2cc', amber = '#e8a83c', orange = '#d96f32',
    teal = '#2e7f86', tealDark = '#1f5a61', navy = '#2c4a63', glass = '#37505a',
    concrete = '#aaa49a', concreteDark = '#8b877e', wood = '#9a7648', woodDark = '#77572f',
    ply = '#c2a878', white = '#eef0ea', red = '#b23a30', green = '#3f6b4f';
  const quad = (a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: string,
    finish?: number, upper?: true) => {
    emit(a, b, c, color, finish, upper); emit(a, c, d, color, finish, upper);
  };
  const slab = (q: readonly Point[], lo: number, hi: number, c: string, top = c,
    finish?: number, upper?: true) => {
    const v = (p: Point, y: number): Vertex => [p.x, y, p.z];
    for (let i = 0; i < 4; i++) {
      const a = q[i]!, b = q[(i + 1) % 4]!;
      quad(v(a, lo), v(a, hi), v(b, hi), v(b, lo), c, finish, upper);
    }
    quad(v(q[0]!, hi), v(q[3]!, hi), v(q[2]!, hi), v(q[1]!, hi), top, finish, upper);
  };
  const box = (l: number, r: number, n: number, s: number, lo: number, hi: number,
    c: string, top = c, finish?: number) => slab(rect(l, r, n, s), lo, hi, c, top, finish);
  // Downward ceiling face for the warehouse interior (roof cutaway slot).
  // Vertical cylinder (tanks, silos, chimneys, barrels, drums).
  const cyl = (cx: number, cz: number, radius: number, lo: number, hi: number,
    c: string, top = c, segments = 14, taper = 1, upper?: true) => {
    for (let i = 0; i < segments; i++) {
      const a = i * 2 * Math.PI / segments, b = (i + 1) * 2 * Math.PI / segments;
      const va: Vertex = [cx + Math.cos(a) * radius, lo, cz + Math.sin(a) * radius];
      const vb: Vertex = [cx + Math.cos(b) * radius, lo, cz + Math.sin(b) * radius];
      const ta: Vertex = [cx + Math.cos(a) * radius * taper, hi, cz + Math.sin(a) * radius * taper];
      const tb: Vertex = [cx + Math.cos(b) * radius * taper, hi, cz + Math.sin(b) * radius * taper];
      quad(va, ta, tb, vb, i % 2 ? c : top, undefined, upper);
      emit([cx, hi, cz], tb, ta, top, undefined, upper);
    }
  };
  // Horizontal cylinder along X or Z (pipes, tank wagon).
  // Beam between two points (fence diagonals, barrier arm, crane-free yard).
  const beam = (a: Vertex, b: Vertex, r: number, c: string) => {
    const d = b.map((v, i) => v - a[i]!) as unknown as Vertex;
    const len = Math.hypot(...d), dir = d.map(v => v / len);
    const ref = Math.abs(dir[1]!) > .9 ? [1, 0, 0] : [0, 1, 0];
    const cross = (u: readonly number[], v: readonly number[]) => [
      u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!,
      u[0]! * v[1]! - u[1]! * v[0]!];
    const raw = cross(dir, ref), rl = Math.hypot(...raw);
    const up = raw.map(v => v / rl), right = cross(dir, up);
    const section = (p: Vertex) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) =>
      p.map((value, i) => value + r * (u! * up[i]! + v! * right[i]!)) as unknown as Vertex);
    const lo = section(a), hi = section(b);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(lo[i]!, lo[j]!, hi[j]!, hi[i]!, c); }
  };
  // Flat panel on a south/north face: lettering pixels, ribs, battens.
  const plate = (l: number, r: number, z: number, lo: number, hi: number,
    c: string, south = true) => {
    if (south) quad([l, lo, z], [l, hi, z], [r, hi, z], [r, lo, z], c);
    else quad([r, lo, z], [r, hi, z], [l, hi, z], [l, lo, z], c);
  };
  const plateSide = (x: number, n: number, s: number, lo: number, hi: number,
    c: string, east = true) => {
    if (east) quad([x, lo, s], [x, hi, s], [x, hi, n], [x, lo, n], c);
    else quad([x, lo, n], [x, hi, n], [x, hi, s], [x, lo, s], c);
  };
  // Lettering on a south-facing panel (fascias, signs) or north-facing.
  const lettering = (text: string, centerX: number, z: number, topY: number,
    scale: number, color: string, south = true) => {
    const width = (text.length * 6 - 1) * scale;
    [...text].forEach((glyph, i) => {
      (glyphs[glyph] ?? []).forEach((row, rz) => [...row].forEach((pixel, cx) => {
        if (pixel !== '1') return;
        const x = south
          ? centerX - width / 2 + (i * 6 + cx) * scale
          : centerX + width / 2 - (i * 6 + cx + 1) * scale;
        plate(x, x + scale * .92, z, topY - (rz + 1) * scale, topY - rz * scale,
          color, south);
      }));
    });
  };
  const crate = (x: number, z: number, w: number, d: number, lo: number, hi: number,
    c = wood) => {
    box(x, x + w, z, z + d, lo, hi, c, ply, FINISH.timber);
    for (const dx of [.1, w - .22]) { plate(x + dx, x + dx + .12, z + d + .02, lo, hi, ply); plate(x + dx, x + dx + .12, z - .02, lo, hi, ply, false); }
  };
  const pallet = (x: number, z: number, lo: number, load: string | null) => {
    for (let i = 0; i < 3; i++) box(x, x + 1.2, z + i * .42, z + i * .42 + .3, lo, lo + .12, wood, ply, FINISH.timber);
    if (load) crate(x + .08, z + .06, 1.04, .94, lo + .12, lo + 1.02, load);
  };
  const barrel = (x: number, z: number, c: string) => {
    cyl(x, z, .3, .03, .92, c, c, 10);
    cyl(x, z, .315, .3, .4, steelDark, steelDark, 10);
    cyl(x, z, .315, .62, .72, steelDark, steelDark, 10);
  };
  const windowStrip = (l: number, r: number, z: number, lo: number, hi: number,
    litEvery = 2) => {
    const count = Math.max(2, Math.round((r - l) / 1.9));
    for (let i = 0; i < count; i++) {
      const x = l + (r - l) * i / count;
      box(x + .18, x + (r - l) / count - .18, z, z + .1, lo, hi, glass, glass,
        i % litEvery ? FINISH.windowDark : FINISH.windowLit);
      box(x + .1, x + (r - l) / count - .1, z + .08, z + .14, lo - .09, lo, steelDark);
    }
  };

  // --- Perimeter chain-link fence: posts, rails, diagonal braces. ---
  for (const [l, r, n, s] of fenceRuns) {
    const alongX = (r - l) > (s - n), length = alongX ? r - l : s - n;
    const cx = (l + r) / 2, cz = (n + s) / 2;
    for (const y of [.35, 1.15, 2.05])
      box(l, r, n, s, y, y + .07, steel);
    const count = Math.max(1, Math.round(length / 3));
    for (let i = 0; i <= count; i++) {
      const x = alongX ? l + length * i / count : cx;
      const z = alongX ? cz : n + length * i / count;
      box(x - .06, x + .06, z - .06, z + .06, 0, 2.28, steelDark);
      if (i < count) {
        const x2 = alongX ? l + length * (i + 1) / count : cx;
        const z2 = alongX ? cz : n + length * (i + 1) / count;
        beam([x, .4, z], [x2, 2, z2], .022, steel);
        beam([x, 2, z], [x2, .4, z2], .022, steel);
      }
    }
    // Barbed top strand angled outward on the long runs.
    if (length > 12) beam(alongX ? [l, 2.42, cz] : [cx, 2.42, n],
      alongX ? [r, 2.42, cz] : [cx, 2.42, s], .018, steelDark);
  }
  // Open gate leaves with mesh frames, guard booth, raised barrier arm.
  for (const x of [260.8, 266.2]) {
    box(x - .05, x + .05, -176.4, -173.9, .3, 2.1, steel);
    for (const y of [.5, 1.25, 1.95]) box(x - .09, x + .09, -176.4, -173.9, y, y + .08, steelDark);
    beam([x, .45, -176.3], [x, 1.95, -174], .025, steelDark);
  }
  box(258.3, 260.5, -175.9, -173.5, .03, 2.7, cream, concrete);
  box(258.15, 260.65, -176.05, -173.35, 2.7, 2.92, tealDark, teal);
  box(258.45, 260.35, -173.52, -173.42, 1.25, 2.25, glass, glass, FINISH.windowLit);
  box(260.48, 260.58, -175.6, -173.8, 1.25, 2.25, glass, glass, FINISH.windowLit);
  box(258.6, 260.2, -173.5, -173.4, .35, 1.1, teal);
  lettering('GATE 1', 259.4, -173.4, 2.62, .07, cream);
  box(266.9, 267.2, -174.6, -174.3, 0, 1.05, red, red);
  beam([267.05, 1.05, -174.45], [263.75, 2.6, -174.45], .055, cream);
  beam([266.25, 1.42, -174.45], [265.45, 1.8, -174.45], .06, red);
  beam([264.85, 2.08, -174.45], [264.05, 2.46, -174.45], .06, red);

  // Sign pylon outside the gate, readable from the north road.

  // --- Marlin Freight warehouse: corrugated walls, open roller door. ---

  // Interior: rack frames with beams and stored crates, office corner.
  const rack = (l: number, r: number, n: number, s: number) => {
    const alongX = (r - l) > (s - n);
    for (const y of [.55, 2.05, 3.55]) {
      box(l, r, n, n + .12, y, y + .18, orange);
      box(l, r, s - .12, s, y, y + .18, orange);
      box(l, l + .12, n, s, y, y + .18, orange);
      box(r - .12, r, n, s, y, y + .18, orange);
    }
    const posts = alongX ? [l, (l + r) / 2, r] : [n, (n + s) / 2, s];
    for (const at of posts) for (const side of [0, 1]) {
      const x = alongX ? at : (side ? r - .14 : l);
      const z = alongX ? (side ? s - .14 : n) : at;
      box(x, x + .14, z, z + .14, .03, 4.6, navy);
    }
    const slots = Math.floor((alongX ? r - l : s - n) / 1.7);
    for (let i = 0; i < slots; i++) for (const level of [0, 1, 2]) {
      if ((i * 3 + level) % 4 === 3) continue; // gaps keep it lived-in
      const at = (alongX ? l : n) + .25 + i * 1.7;
      const y = .73 + level * 1.5;
      if (alongX) crate(at, n + .18, 1.35, s - n - .36, y, y + 1.05,
        [wood, '#7a8a6a', '#8a6a4a'][level % 3]);
      else crate(l + .18, at, r - l - .36, 1.35, y, y + 1.05,
        [wood, '#7a8a6a', '#8a6a4a'][(level + 1) % 3]);
    }
  };
  rack(254, 262, -170.8, -169.6); rack(262.8, 270, -170.8, -169.6);
  rack(253.2, 254.4, -169, -163); rack(253.2, 254.4, -162.2, -159.6);
  rack(270.6, 271.8, -169, -164); rack(270.6, 271.8, -163.2, -162.4);
  rack(257, 265, -166.2, -165);
  // Hanging high-bay lamps and a ceiling fan over the aisle.
  for (const x of [256, 261, 266, 270.5]) for (const z of [-168, -161]) {
    beam([x, 7.18, z], [x, 6.1, z], .03, steelDark);
    cyl(x, z, .42, 5.72, 6.12, steelDark, steel, 10, .45);
    cyl(x, z, .3, 5.6, 5.74, '#f4c578', '#f4c578', 10);
  }
  beam([262.25, 7.18, -164.5], [262.25, 6.5, -164.5], .05, steelDark);
  for (const [dx, dz] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]] as const)
    beam([262.25, 6.45, -164.5], [262.25 + dx, 6.45, -164.5 + dz], .09, steel);
  // Floor markings: aisle lines, pedestrian walkway, keep-clear hatch.
  for (const z of [-168.9, -163.9]) box(254.8, 270.2, z, z + .14, .045, .06, amber);
  box(266.6, 266.74, -163.9, -157.9, .045, .06, amber);
  for (let i = 0; i < 6; i++)
    box(259.4 + i * .95, 259.85 + i * .95, -158.6, -157.95, .045, .06, i % 2 ? mark : amber);
  pallet(255.7, -160.2, .03, wood); pallet(255.7, -159, .03, null);
  crate(266.5, -164.4, 1.3, 1.1, .03, .85); crate(266.7, -164.2, .95, .8, .85, 1.45, '#7a8a6a');
  // Office corner: partitions, desk, chairs, cabinets, notice board, plant.
  box(267, 272.15, -162, -161.75, .03, 3.1, cream, white);
  box(267, 267.25, -162, -159.8, .03, 3.1, cream, white);
  windowStrip(268, 271.6, -161.72, 1.5, 2.6, 1);
  box(268.2, 270.6, -160.6, -159.9, .68, .78, wood, ply, FINISH.timber);
  for (const x of [268.35, 270.3]) box(x, x + .14, -160.45, -160.05, .03, .68, woodDark);
  box(269.1, 269.75, -160.5, -160.05, .78, 1.18, steelDark); // monitor
  box(269.85, 270.35, -160.45, -160.1, .78, .92, cream); // papers
  for (const x of [268.7, 269.9]) {
    box(x, x + .55, -159.55, -159.05, .45, .55, tealDark);
    box(x, x + .55, -159.12, -159.02, .55, 1.05, tealDark);
    box(x + .08, x + .47, -159.48, -159.12, .03, .45, steelDark);
  }
  box(271.3, 271.95, -161.5, -158.6, .03, 1.9, '#8a9494', steel);
  for (let i = 0; i < 4; i++)
    box(271.28, 271.34, -161.2 + i * .68, -160.75 + i * .68, .25, 1.7, steelDark);
  box(267.3, 268.5, -161.72, -161.66, 1.35, 2.35, cream); // notice board
  box(267.45, 268.35, -161.66, -161.62, 1.95, 2.2, orange);
  box(267.45, 268.0, -161.66, -161.62, 1.5, 1.8, teal);
  cyl(271.5, -158.35, .26, .03, .5, rust, rustDark, 10);
  cyl(271.5, -158.35, .34, .5, 1.15, green, '#4a7a4a', 8, .55);
  lettering('OFFICE', 269.6, -161.72, 3.02, .075, tealDark);

  // --- Containers with corrugation, doors and roof ribs. ---
  const container = (l: number, r: number, n: number, s: number, lo: number, c: string,
    shade: string) => {
    box(l, r, n, s, lo, lo + 2.6, c, shade);
    const alongZ = (s - n) > (r - l);
    const length = alongZ ? s - n : r - l;
    for (let d = .45; d < length - .3; d += .62) {
      if (alongZ) {
        plateSide(l - .04, n + d, n + d + .16, lo + .15, lo + 2.45, shade, false);
        plateSide(r + .04, n + d, n + d + .16, lo + .15, lo + 2.45, shade, true);
      } else {
        plate(l + d, l + d + .16, n - .04, lo + .15, lo + 2.45, shade, false);
        plate(l + d, l + d + .16, s + .04, lo + .15, lo + 2.45, shade, true);
      }
    }
    // Door end with locking bars.
    if (alongZ) {
      box(l + .12, r - .12, s, s + .07, lo + .18, lo + 2.42, shade);
      for (const f of [.25, .5, .75]) {
        const x = l + (r - l) * f;
        box(x - .05, x + .05, s + .07, s + .13, lo + .25, lo + 2.35, steelDark);
      }
    } else {
      box(r, r + .07, n + .12, s - .12, lo + .18, lo + 2.42, shade);
      for (const f of [.25, .5, .75]) {
        const z = n + (s - n) * f;
        box(r + .07, r + .13, z - .05, z + .05, lo + .25, lo + 2.35, steelDark);
      }
    }
    for (let d = .5; d < length - .3; d += 1.1) {
      if (alongZ) box(l + .15, r - .15, n + d, n + d + .18, lo + 2.6, lo + 2.68, shade);
      else box(l + d, l + d + .18, n + .15, s - .15, lo + 2.6, lo + 2.68, shade);
    }
  };


  container(251.7, 254.1, -171, -165, 2.68, rust, rustDark);
  container(251.7, 254.1, -164.6, -158.6, .03, navy, '#21384c');
  container(251.7, 254.1, -158.2, -155.2, .03, orange, '#b85a28');
  container(293.9, 297.3, -161, -158.6, .03, green, '#33573f');
  container(275, 281, -149.2, -146.8, .03, '#7a4a63', '#5f3850');
  container(275, 281, -149.2, -146.8, 2.68, teal, tealDark);

  // --- Yard groups: crates, pallets, barrels, drums, dumpsters. ---


  crate(256.8, -154.4, 1.5, 1.5, .03, 1.35, '#7a8a6a');
  crate(255.4, -154.2, 1.2, 1.1, .95, 1.42);


  pallet(259.1, -153.1, .03, null);
  crate(276.9, -156.7, 1.4, 1.2, .03, 1.15, '#8a6a4a');
  crate(287.6, -160.5, 2, 1.2, .03, 1.2); crate(287.9, -160.3, 1.4, .9, 1.2, 1.95, '#7a8a6a');

  for (const [x, z, c] of [[296.5, -143.9, teal], [297.15, -143.85, rust],
    [296.55, -143.25, navy], [253.9, -144.2, green], [254.55, -144.15, rust]] as const)
    if (x !== 296.5) barrel(x, z, c); // catalog instance

  const dumpster = (l: number, r: number, n: number, s: number) => {
    box(l, r, n, s, .03, 1.25, green, '#33573f');
    box(l, r, n, (n + s) / 2, 1.25, 1.38, '#2e4f3a');
    box(l, r, (n + s) / 2 + .06, s, 1.25, 1.38, '#2e4f3a');
    for (const x of [l + .3, r - .55]) box(x, x + .25, s, s + .05, .35, .95, steelDark);
  };


  dumpster(279.9, 282.2, -157.2, -156);


  // Pallet stacks and a hand pallet jack by the dock.
  for (let i = 0; i < 5; i++) pallet(271.2, -154.9, .03 + i * .14, null);
  box(265.9, 266.15, -153.9, -152.6, .12, .24, red);
  box(266.35, 266.6, -153.9, -152.6, .12, .24, red);
  beam([266.25, .25, -152.7], [266.25, 1.05, -152.15], .045, red);

  // --- Ground markings: lanes, crossings, bays, arrows, hatching. ---
  for (const z of [-156.9, -148.1]) box(252, 297, z, z + .15, .04, .055, mark);
  for (let x = 254; x < 296; x += 4) box(x, x + 2, -152.55, -152.4, .04, .055, amber);
  for (let i = 0; i < 5; i++) // zebra at the pedestrian gate
    box(256.55 + i * .42, 256.85 + i * .42, -145.4, -143.9, .04, .055, mark);
  for (let i = 0; i < 4; i++) { // staff parking bays, west side
    const z = -154.9 + i * 2.8;
    box(251.9, 257.4, z, z + .13, .04, .055, mark);
    box(256.7, 257.3, z + .45, z + 2.35, .04, .17, concreteDark);
  }
  box(251.9, 257.4, -143.7, -143.57, .04, .055, mark);
  for (const [x, z] of [[263.5, -168], [263.5, -161], [276.5, -154.5]] as const) {
    box(x - .18, x + .18, z - 1.5, z + .6, .04, .055, mark);
    box(x - .65, x + .65, z + .6, z + 1.15, .04, .055, mark);
  }
  for (let i = 0; i < 8; i++) // keep-clear hatch in front of the factory doors
    box(287.4 + i * 1.05, 287.85 + i * 1.05, -161.5, -160.7, .04, .055, i % 2 ? mark : amber);
  lettering('LOADING', 269.2, -154.35, .09, .05, mark);

  // --- Rail siding: sleepers, rails, wagons, buffer stops, crossing. ---
  for (let x = 252.6; x < 297.2; x += .85)
    box(x, x + .34, -143.05, -141.15, .035, .09, woodDark, wood);
  for (const z of [-142.82, -141.38]) box(252.4, 297.4, z, z + .13, .09, .2, steel, steelDark);
  box(256.3, 258.7, -143.2, -141, .09, .16, ply, wood, FINISH.timber); // crossing planks

  const buffer = (x: number) => {
    box(x, x + .8, -143, -141.2, .2, .75, rustDark);
    box(x + .1, x + .7, -142.9, -141.3, .75, 1.12, rust);
    beam([x + .4, .2, -142.1], [x + .4, 1.05, -142.1], .09, steelDark);
  };
  buffer(252.8); buffer(296.2);
}
