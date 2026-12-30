import type { Vertex } from './building-art.ts';
import type { Bounds, Point } from './island.ts';
import { FINISH } from './surface-finish.ts';

/**
 * F117: the town hospital on the grass south of the outer-south road,
 * east of the workshop (lot x 236-272, z 9-38). Axis-aligned like the
 * town plots around it. The three-storey main block and the lower
 * emergency annex close the north side toward the road, with the
 * forecourt, driveway, visitor bays and the ambulance bay in front of
 * them; the marked entrance faces south onto the garden, where the
 * F092 oceanfront promenade begins and crosses the grounds. The
 * entrance desk is the treatment and respawn point; there is no
 * interior (roadmap scope), so the doors stay shut and the desk work
 * happens under the canopy. Constants stay local so island.ts can
 * import the solids without a cycle; tests pin the placement against
 * the roads, parking, promenade and surfaceAt.
 */
const rect = (l: number, r: number, n: number, s: number): readonly Point[] =>
  [{ x: l, z: n }, { x: r, z: n }, { x: r, z: s }, { x: l, z: s }];

export type HospitalSolid = Readonly<{ corners: readonly Point[]; height: number; base?: number }>;
const solid = (l: number, r: number, n: number, s: number, height: number, base = 0): HospitalSolid =>
  ({ corners: rect(l, r, n, s), height, ...(base ? { base } : {}) });

// Perimeter hedge: driveway + ambulance-bay gaps north, promenade gap east.
const hedgeRuns = [
  { a: [236.4, 9.6], b: [247.6, 9.6] }, { a: [260.4, 9.6], b: [263.6, 9.6] },
  { a: [236.4, 9.6], b: [236.4, 37.6] },
  { a: [271.6, 9.6], b: [271.6, 22.8] }, { a: [271.6, 26.8], b: [271.6, 37.6] },
  { a: [236.4, 37.6], b: [271.6, 37.6] },
] as const;

const solids: readonly HospitalSolid[] = [
  // Main block and the emergency annex.
  solid(241, 263, 13, 25, 10.8),
  solid(263, 271, 14, 24, 5.4),
  // Entrance canopy slab on four columns, ambulance bay canopy likewise.
  solid(249, 257.2, 25, 29, 3.55, 3.2), // east edge clears the promenade lamp at x 258
  solid(249.3, 249.65, 28.35, 28.7, 3.2), solid(256.55, 256.9, 28.35, 28.7, 3.2),
  solid(249.3, 249.65, 25.45, 25.8, 3.2), solid(256.55, 256.9, 25.45, 25.8, 3.2),
  solid(264.2, 270.8, 4.8, 12.6, 3.75, 3.4),
  solid(264.5, 264.85, 5.2, 5.55, 3.4), solid(270.15, 270.5, 5.2, 5.55, 3.4),
  solid(264.5, 264.85, 11.6, 11.95, 3.4), solid(270.15, 270.5, 11.6, 11.95, 3.4),
  // F118: ambulance bay stays empty here; the mission vehicle is dynamic.
  ...hedgeRuns.map(({ a, b }) => ({
    corners: rect(Math.min(a[0], b[0]) - .32, Math.max(a[0], b[0]) + .32,
      Math.min(a[1], b[1]) - .32, Math.max(a[1], b[1]) + .32),
    height: .95,
  })),
  solid(245.05, 245.35, 7.35, 7.65, 4.6), // sign pylon pole
  solid(237.2, 239.7, 10.2, 11.4, 1.25), // west dumpster
  solid(237.4, 241, 17, 19.6, .85), // loading dock platform
  solid(270.9, 271.7, 26, 29.2, 2.1), // oxygen tank cage
  solid(239.2, 240.4, 27.4, 28.6, .55), // garden bench blocks
  solid(239.2, 240.4, 31.4, 32.6, .55),
];

const bounds: Bounds = { min: { x: 236, z: 2.5 }, max: { x: 272, z: 38 } };

/** Sittable benches matching the emitHospital seat slabs (top y .52):
 * two garden benches facing east, one by the garden walk facing south. */
const benches = [
  { id: 'hospital:garden-bench-0', x: 239.8, z: 28, yaw: Math.PI / 2, halfLength: .6, seatHeight: .52 },
  { id: 'hospital:garden-bench-1', x: 239.8, z: 32, yaw: Math.PI / 2, halfLength: .6, seatHeight: .52 },
  { id: 'hospital:walk-bench', x: 260.5, z: 30.12, yaw: 0, halfLength: .9, seatHeight: .52 },
] as const;

export const HOSPITAL = {
  name: 'Town Hospital',
  center: { x: 254, z: 19 },
  bounds,
  solids,
  benches,
  /** Treatment desk under the entrance canopy. */
  entrance: { x: 254, z: 27.6 },
  /** Where the player wakes up after death, south of the canopy. */
  respawn: { x: 254, z: 30.4 },
  /** Ambulance bay pose; the nose points north out of the bay. */
  ambulance: { x: 267.5, z: 8.7, yaw: Math.PI },
  preview: { x: 254, z: 33.5 },
  surfaces: [
    { polygon: rect(236, 270.8, 9, 37.5), shade: 'approach' as const, y: .020 },
    { polygon: rect(248, 260, 2.5, 13), shade: 'local' as const, y: .024 },
    { polygon: rect(238, 271, 9.8, 13), shade: 'local' as const, y: .026 },
    { polygon: rect(249.4, 258.6, 25, 34), shade: 'approach' as const, y: .028 },
    { polygon: rect(264, 271, 4.4, 14), shade: 'approach' as const, y: .028 },
    { polygon: rect(237.4, 240.6, 25, 37), shade: 'approach' as const, y: .024 },
  ],
} as const;

export function insideHospitalSolid(p: Point, padding: number): boolean {
  const { min, max } = bounds;
  if (p.x < min.x - padding || p.x > max.x + padding
    || p.z < min.z - padding || p.z > max.z + padding) return false;
  return solids.some(({ corners, base }) => !base &&
    p.x >= corners[0]!.x - padding && p.x <= corners[2]!.x + padding &&
    p.z >= corners[0]!.z - padding && p.z <= corners[2]!.z + padding);
}

type Face = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number) => void;


/** Low-poly original shapes baked into the corresponding terrain tiles. */
export function emitHospital(emitFace: Face): void {
  const emit: Face = emitFace;
  const tealDark = '#1f5a61',
    red = '#c63a32', redDark = '#a52e28', 
    hedge = '#4a7a4a', hedgeDark = '#3a633c',
    white = '#f4f1e6', mark = '#e8e2cc', wood = '#8a6844', woodDark = '#6d4f31';
  const quad = (a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: string, finish?: number) => {
    emit(a, b, c, color, finish); emit(a, c, d, color, finish);
  };
  const slab = (q: readonly Point[], lo: number, hi: number, c: string, top = c, finish?: number) => {
    const v = (p: Point, y: number): Vertex => [p.x, y, p.z];
    for (let i = 0; i < 4; i++) { const a = q[i]!, b = q[(i + 1) % 4]!; quad(v(a, lo), v(a, hi), v(b, hi), v(b, lo), c, finish); }
    quad(v(q[0]!, hi), v(q[3]!, hi), v(q[2]!, hi), v(q[1]!, hi), top, finish);
  };
  const box = (l: number, r: number, n: number, s: number, lo: number, hi: number,
    c: string, top = c, finish?: number) => slab(rect(l, r, n, s), lo, hi, c, top, finish);
  // Lettering on a north-facing panel (sign pylon, fascia boards).
  const cross = (cx: number, z: number, cy: number, arm: number, thick: number, color: string) => {
    box(cx - thick / 2, cx + thick / 2, z - .06, z, cy - arm, cy + arm, color);
    box(cx - arm, cx + arm, z - .06, z, cy - thick / 2, cy + thick / 2, color);
  };

  // --- Main block: three ward floors, road front north, entrance south. ---
// parapet slab
  // Roof furniture: HVAC boxes, vents, solar row, antenna, water tank.

  // --- Entrance front south: glass doors, canopy, desk, ramps, planters. ---
// cross over the doors
// canopy slab
// canopy edge board
// treatment desk
// desk bell / forms block
// entrance step pad
// wheelchair ramps
  // Wheelchair waiting by the desk and a notice board.

  // --- Emergency annex east, ambulance bay in front of it to the road. ---
// annex fascia
// bay doors
// bay canopy

  // Bay floor markings: red border and a keep-clear cross hatch.
  box(265.2, 269.8, 5.6, 5.82, .03, .055, red);
  box(265.2, 265.42, 5.6, 12.2, .03, .055, red);
  box(269.58, 269.8, 5.6, 12.2, .03, .055, red);
  for (let i = 0; i < 5; i++) box(265.6 + i * .8, 266.1 + i * .8, 11.75, 12.2, .03, .055, red);

  // --- Forecourt north: visitor bays, driveway arrows, lamps, flag. ---
  for (let i = 0; i < 3; i++) {
    const x = 238.6 + i * 3.1;
    box(x, x + .14, 9.9, 12.9, .03, .05, mark);
    box(x + .5, x + 2.4, 12.55, 12.85, .03, .16, '#9aa5a3'); // wheel stop
  }
  box(247.9, 248.04, 9.9, 12.9, .03, .05, mark);
  for (const z of [4.2, 7.2]) { // driveway direction arrows, pointing in
    box(253.8, 254.2, z, z + 1.6, .03, .05, mark);
    box(253.3, 254.7, z + 1.6, z + 1.95, .03, .05, mark);
  }
  box(248.4, 259.6, 9.7, 9.92, .03, .055, red); // keep-clear line at the mouth
  for (const [x, z] of [[240.5, 11], [262.5, 11], [240.5, 30], [262.5, 30]] as const) {
    box(x - .06, x + .06, z - .06, z + .06, 0, 3.6, tealDark);
    box(x - .24, x + .24, z - .24, z + .24, 3.6, 3.92, '#f4c578', '#f4c578', FINISH.windowLit);
  }
  box(261.9, 262.03, 10.6, 10.73, 0, 6.6, '#8a9494'); // flag pole
  box(262.03, 263.35, 10.64, 10.72, 5.55, 6.45, white);
  cross(262.69, 10.64, 6.0, .3, .18, red);
  // Bike rack and bench by the garden walk.
  for (let i = 0; i < 3; i++) box(246.4 + i * .8, 246.52 + i * .8, 29.6, 30.5, .5, .6, '#8a9494');
  box(259.6, 261.4, 29.9, 30.35, .42, .52, wood);
  box(259.6, 261.4, 29.77, 29.9, .52, .92, wood);
  box(259.75, 259.9, 29.95, 30.3, 0, .42, woodDark);
  box(261.1, 261.25, 29.95, 30.3, 0, .42, woodDark);

  // --- Sign pylon by the driveway mouth. ---

  // --- Garden south and west: benches, palms, flower beds. ---
  for (const z of [27.4, 31.4]) {
    box(239.2, 240.4, z, z + 1.2, .42, .52, wood);
    box(239.2, 239.36, z, z + 1.2, .52, .92, wood);
    box(239.35, 239.5, z + .1, z + .35, 0, .42, woodDark);
    box(239.35, 239.5, z + .85, z + 1.1, 0, .42, woodDark);
  }
  const palm = (x: number, z: number, lean: number) => {
    for (let i = 0; i < 5; i++)
      box(x + lean * i * .16 - .13, x + lean * i * .16 + .13, z - .13, z + .13,
        i * .85, i * .85 + .9, '#9a7a56');
    const tx = x + lean * .8;
    box(tx - 1.35, tx + 1.35, z - .16, z + .16, 4.35, 4.52, '#4a8a5a');
    box(tx - .16, tx + .16, z - 1.35, z + 1.35, 4.42, 4.59, '#579c68');
    box(tx - .95, tx + .95, z - .95, z + .95, 4.55, 4.68, '#4a8a5a');
    box(tx - .22, tx + .22, z - .22, z + .22, 4.05, 4.4, '#7a5c3e');
  };
  palm(238.6, 35.5, .7); palm(246, 35.8, -.6); palm(268.5, 35.5, -.7);
  for (const z of [26, 30, 34]) {
    box(237.2, 238.4, z, z + 1.8, .03, .3, '#a9714f');
    box(237.28, 238.32, z + .08, z + 1.72, .3, .52, hedge);
    for (let f = 0; f < 3; f++)
      box(237.42 + f * .34, 237.66 + f * .34, z + .3, z + 1.5, .52, .68,
        ['#d96a57', '#e4aa59', '#e8b4c8'][f]!);
  }

  // --- Service yard west and east: dock, dumpster, oxygen, generator. ---
  box(237.4, 241, 17, 19.6, .04, .85, '#9aa5a3', '#7d8a8c');
  box(240.92, 241, 17.6, 19, .9, 2.9, tealDark); // dock door
  for (let i = 0; i < 4; i++) box(240.86, 240.92, 17.6, 19, 1.2 + i * .45, 1.32 + i * .45, '#5a6468');
  box(237.2, 239.7, 10.2, 11.4, .04, 1.25, '#3f6b4f', '#355c43');
  box(237.2, 239.7, 10.2, 10.8, 1.25, 1.38, '#2e4f3a');
  box(237.2, 239.7, 10.85, 11.4, 1.25, 1.38, '#2e4f3a');
  for (let i = 0; i < 4; i++) // oxygen bottles in their cage
    box(271.02 + (i % 2) * .36, 271.3 + (i % 2) * .36, 26.3 + Math.floor(i / 2) * 1.4,
      26.85 + Math.floor(i / 2) * 1.4, .04, 1.7, i % 2 ? '#7fb6c9' : '#a8c686');
  box(270.9, 271.7, 26, 29.2, 1.95, 2.1, '#5a6468');
  box(264.5, 267.5, 33.2, 34.8, .04, 1.35, '#8a9494', '#6b7a78'); // generator
  box(264.8, 267.2, 33.45, 34.55, 1.35, 1.5, '#5a6468');
  box(267.9, 268.6, 33.6, 34.3, .04, .8, redDark); // fuel drum

  // --- Perimeter hedge. ---
  for (const { a, b } of hedgeRuns) {
    const l = Math.min(a[0], b[0]), r = Math.max(a[0], b[0]);
    const n = Math.min(a[1], b[1]), s = Math.max(a[1], b[1]);
    box(l - .32, r + .32, n - .32, s + .32, 0, .95, hedge);
    box(l - .25, r + .25, n - .25, s + .25, .95, 1.08, hedgeDark);
  }
}
