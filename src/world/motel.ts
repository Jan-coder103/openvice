import type { Vertex } from './building-art.ts';
import type { Bounds, Point } from './island.ts';
import { FINISH } from './surface-finish.ts';

/**
 * F116: the Palms Motel, a buyable safehouse on the grass wedge south of
 * the boulevard between the x 27 and x 123 junctions (center 75.7,5.1). The
 * lot is turned to the boulevard (about -20 degrees) so its 32 x 22 m
 * rectangle stays clear of the boulevard sidewalk, the south local road,
 * the junction crossing and the central-east breakdown verge at 75,-9.
 * Local coordinates: lx runs east along the boulevard, lz runs south
 * away from it. The main wing closes the south side, reception the west,
 * the garage the east; pool, parking and the driveway share the court.
 * Constants stay local so island.ts can import the solids without a
 * cycle; tests pin the placement against the roads and surfaceAt.
 */
const cx = 75.7, cz = 5.1;
const ux = .9397, uz = -.3420; // along the boulevard, east-southeast
const vx = .3420, vz = .9397; // south, away from the boulevard
export const motelPoint = (lx: number, lz: number): Point =>
  ({ x: cx + lx * ux + lz * vx, z: cz + lx * uz + lz * vz });
const rect = (l: number, r: number, n: number, s: number): readonly Point[] =>
  [motelPoint(l, n), motelPoint(r, n), motelPoint(r, s), motelPoint(l, s)];
const footprint = (a: Point, b: Point, w: number): readonly Point[] => {
  const scale = w / Math.hypot(b.x - a.x, b.z - a.z), dx = -(b.z - a.z) * scale, dz = (b.x - a.x) * scale;
  return [{ x: a.x + dx, z: a.z + dz }, { x: a.x - dx, z: a.z - dz },
    { x: b.x - dx, z: b.z - dz }, { x: b.x + dx, z: b.z + dz }];
};
const run = (l1: number, z1: number, l2: number, z2: number, w: number) =>
  footprint(motelPoint(l1, z1), motelPoint(l2, z2), w);

export type MotelSolid = Readonly<{ corners: readonly Point[]; height: number; base?: number }>;
const solid = (l: number, r: number, n: number, s: number, height: number, base = 0): MotelSolid =>
  ({ corners: rect(l, r, n, s), height, ...(base ? { base } : {}) });

// Perimeter hedge with a driveway gap on the north side.
const hedgeRuns = [
  { a: [-16, -11], b: [-.6, -11] }, { a: [6.6, -11], b: [16, -11] },
  { a: [16, -11], b: [16, 11] }, { a: [16, 11], b: [-16, 11] },
  { a: [-16, 11], b: [-16, -11] },
] as const;
// Pool fence with a gate gap on its east side.
const poolFence = [
  { a: [-8.4, -8.4], b: [-.6, -8.4] }, { a: [-.6, -8.4], b: [-.6, -3.4] },
  { a: [-.6, -2.2], b: [-.6, -1.6] }, { a: [-.6, -1.6], b: [-8.4, -1.6] },
  { a: [-8.4, -1.6], b: [-8.4, -8.4] },
] as const;
const roomCenters = [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5] as const;

const solids: readonly MotelSolid[] = [
  // Main wing, reception wing and the garage walls (front stays open).
  solid(-15, 15, 5, 10.5, 6.2),
  solid(-15, -9.5, -4, 5, 3.6),
  solid(9.5, 10.1, -6, 3.5, 3.8), solid(14.4, 15, -6, 3.5, 3.8),
  solid(9.5, 15, 2.9, 3.5, 3.8), solid(9.5, 15, -6.3, -5.7, 3.8, 2.65),
  // Balcony slab and railing above the room walkway.
  solid(-15, 15, 3.9, 5, 3.18, 2.92), solid(-15, 15, 3.86, 3.98, 4.12, 3.18),
  // Exterior stairs at the west end of the balcony.
  ...Array.from({ length: 9 }, (_, i) =>
    solid(-14.9, -13.3, .7 + i * .36, 1.06 + i * .36, .36 * (i + 1))),
  ...hedgeRuns.map(({ a, b }) => ({ corners: run(a[0], a[1], b[0], b[1], .32), height: .95 })),
  ...poolFence.map(({ a, b }) => ({ corners: run(a[0], a[1], b[0], b[1], .07), height: 1.15 })),
  solid(7.45, 7.75, -10.65, -10.35, 5.6), // sign pylon pole
  solid(-14.9, -12.7, -10.6, -8.9, 1.25), // dumpster
  solid(-9.45, -8.75, 3.4, 4.3, 1.7), // ice machine
  solid(-9.45, -8.85, 4.45, 5, 1.85), // vending machine
  solid(10.3, 11.6, 2.2, 2.85, .95), // garage workbench
  solid(13.7, 14.35, .4, 2.2, 1.9), // garage shelves
  ...roomCenters.map(lx => solid(lx + 1.15, lx + 2.05, 4.35, 4.95, .72)), // AC units
];

const lotCorners = rect(-16, 16, -11, 11);
const bounds: Bounds = {
  min: { x: Math.min(...lotCorners.map(p => p.x), motelPoint(0, -18).x),
    z: Math.min(...lotCorners.map(p => p.z), motelPoint(6, -18).z) },
  max: { x: Math.max(...lotCorners.map(p => p.x)), z: Math.max(...lotCorners.map(p => p.z)) },
};

export const MOTEL = {
  name: 'Palms Motel',
  center: motelPoint(0, 0),
  bounds,
  solids,
  roomCenters,
  /** Buy counter in front of the reception east door. */
  reception: motelPoint(-8.55, .5),
  /** The owner's suite is the east ground-floor unit. */
  suiteDoor: motelPoint(12.5, 4.1),
  /** On-foot garage access in front of the open bay. */
  garageFront: motelPoint(12.25, -7.1),
  /** Stored-car bay pose; the nose points north out of the garage. */
  garageBay: { ...motelPoint(12.25, -1.2), yaw: Math.atan2(-vx, -vz) },
  /** Restart spawn in the courtyard once the motel is owned. */
  spawn: motelPoint(11, 4.3),
  preview: motelPoint(3, -14.5),
  surfaces: [
    { polygon: rect(-16, 16, -11, 11), shade: 'approach' as const, y: .020 },
    { polygon: rect(0, 6, -18, -8), shade: 'local' as const, y: .024 },
    { polygon: rect(-.5, 9.3, -10, 3.9), shade: 'local' as const, y: .026 },
    { polygon: rect(-15, 15, 3.55, 5.05), shade: 'approach' as const, y: .028 },
    { polygon: rect(-15, -9.4, -4.6, 5), shade: 'approach' as const, y: .028 },
  ],
} as const;

export function insideMotelSolid(p: Point, padding: number): boolean {
  const { min, max } = bounds;
  if (p.x < min.x - padding || p.x > max.x + padding
    || p.z < min.z - padding || p.z > max.z + padding) return false;
  return solids.some(({ corners, base }) => !base && corners.every((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    return (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)
      >= -padding * Math.hypot(b.x - a.x, b.z - a.z);
  }));
}

type Face = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number) => void;


/** Low-poly original shapes baked into the corresponding terrain tiles. */
export function emitMotel(emitFace: Face): void {
  const emit: Face = emitFace;
  const tealDark = '#1f5a61',
    coral = '#d96a57', 
    wood = '#8a6844', woodDark = '#6d4f31', hedge = '#4a7a4a',
    hedgeDark = '#3a633c', white = '#f4f1e6', asphaltMark = '#e8e2cc';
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
  const rail = (l1: number, z1: number, l2: number, z2: number, lo: number, hi: number, c: string, w = .07) =>
    slab(run(l1, z1, l2, z2, w), lo, hi, c);
  // Lettering on a north-facing panel (sign pylon, fascia boards).

  // --- Main wing: two floors of rooms over a shaded walkway. ---
// roof slab
// teal band between floors
// fascia band
  // Balcony slab, railing posts and the west exterior stairs.
  // Roof furniture: vents, solar panels, antenna.

  // --- Reception wing with porch, office windows and striped awning. ---
// office fascia
// office window
// office door
// check-in counter ledge
// desk bell / register block
// guest book
  // Laundry door, ice and vending machines on the south wall.
  // Bench, planters and brochure rack by the porch.

  // --- Garage: open bay, workbench, shelves, tires, opener rail. ---
// lintel with fascia
// bay floor paint
// workbench
// toolbox
// shelves
// tires
// opener rail
// opener motor
// bay light

  // --- Pool court: water, coping, ladder, loungers, umbrellas. ---
// deck
// water
// ladder rails
// pool gate leaf, ajar look
// life ring box

  // --- Parking court markings, wheel stops and courtyard lamps. ---
  for (let i = 0; i < 4; i++) {
    const lz = -8.6 + i * 3.1;
    box(5.6, 8.9, lz, lz + .14, .03, .05, asphaltMark);
    box(8.55, 8.85, lz + .35, lz + 2.4, .03, .16, '#9aa5a3'); // wheel stop
  }
  box(5.6, 8.9, 3.8, 3.94, .03, .05, asphaltMark);
  box(.4, 5.6, -9.7, -9.55, .03, .05, asphaltMark); // driveway stop line
  for (const [lx, lz] of [[-8.9, -9.2], [8.9, -9.2], [-8.9, 3.2], [8.9, 3.2]] as const) {
    box(lx - .06, lx + .06, lz - .06, lz + .06, 0, 3.4, tealDark);
    box(lx - .24, lx + .24, lz - .24, lz + .24, 3.4, 3.72, '#f4c578', '#f4c578', FINISH.windowLit);
  }

  // --- Sign pylon, vacancy board, flag and driveway planters. ---
// flag pole

  // --- Perimeter hedge, palms, shuffleboard, picnic corner, dumpster. ---
  for (const { a, b } of hedgeRuns) {
    rail(a[0], a[1], b[0], b[1], 0, .95, hedge, .64);
    rail(a[0], a[1], b[0], b[1], .95, 1.08, hedgeDark, .5);
  }
  const palm = (lx: number, lz: number, lean: number) => {
    for (let i = 0; i < 5; i++)
      box(lx + lean * i * .16 - .13, lx + lean * i * .16 + .13, lz - .13, lz + .13,
        i * .85, i * .85 + .9, '#9a7a56');
    const tx = lx + lean * .8;
    box(tx - 1.35, tx + 1.35, lz - .16, lz + .16, 4.35, 4.52, '#4a8a5a');
    box(tx - .16, tx + .16, lz - 1.35, lz + 1.35, 4.42, 4.59, '#579c68');
    box(tx - .95, tx + .95, lz - .95, lz + .95, 4.55, 4.68, '#4a8a5a');
    box(tx - .22, tx + .22, lz - .22, lz + .22, 4.05, 4.4, '#7a5c3e');
  };
  palm(-14.6, -9.6, .7); palm(14.7, -9.4, -.8); palm(-14.7, 3.4, .5);
  palm(8.9, 4.6, -.6); palm(-1.6, -9.8, .4);
  // Shuffleboard court west of the pool.
  box(-14.7, -11.3, -10.2, -5.4, .03, .09, '#7fae9d');
  box(-14.5, -11.5, -9.9, -9.72, .09, .12, white);
  box(-14.5, -11.5, -6.1, -5.92, .09, .12, white);
  box(-13.15, -12.85, -8.6, -7.0, .09, .12, white);
  for (const [lx, lz, c] of [[-13.6, -6.6, coral], [-12.4, -7.4, '#37505a'], [-13.1, -8.9, coral]] as const)
    box(lx, lx + .3, lz, lz + .3, .09, .17, c);
  // Picnic table, grill and bike rack in the west court.
  box(-13.9, -11.7, -3.6, -2.5, .68, .8, wood);
  box(-13.9, -11.7, -4.15, -3.75, .4, .5, wood);
  box(-13.9, -11.7, -2.35, -1.95, .4, .5, wood);
  box(-13.55, -13.35, -3.5, -2.6, 0, .68, woodDark);
  box(-12.25, -12.05, -3.5, -2.6, 0, .68, woodDark);
  box(-10.6, -9.9, -3.4, -2.7, .45, .95, '#2e3438', '#454e54'); // grill
  box(-10.5, -10.0, -3.3, -2.8, .95, 1.05, '#5a6468');
  for (let i = 0; i < 3; i++) rail(-14.6 + i * .8, -.9, -14.6 + i * .8, .1, .55, .65, '#8a9494', .07);
  box(-14.9, -12.7, -10.6, -8.9, .04, 1.25, '#3f6b4f', '#355c43'); // dumpster
  box(-14.9, -12.7, -10.6, -9.75, 1.25, 1.38, '#2e4f3a');
  box(-14.9, -12.7, -9.7, -8.9, 1.25, 1.38, '#2e4f3a');
  box(15.05, 15.75, 6.2, 7.6, .04, 1.5, '#c3d2cc'); // propane tank beside the wing
  box(15.2, 15.6, 6.5, 7.3, 1.5, 1.72, '#9aa5a3');
}
