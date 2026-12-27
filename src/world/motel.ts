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
const glyphs: Record<string, readonly string[]> = {
  A: ['01110', '10001', '11111', '10001', '10001'],
  C: ['01111', '10000', '10000', '10000', '01111'],
  E: ['11111', '10000', '11110', '10000', '11111'],
  F: ['11111', '10000', '11110', '10000', '10000'],
  I: ['01110', '00100', '00100', '00100', '01110'],
  L: ['10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001'],
  O: ['01110', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '11110', '10000', '10000'],
  S: ['01111', '10000', '01110', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100'],
  V: ['10001', '10001', '10001', '01010', '00100'],
  Y: ['10001', '10001', '01010', '00100', '00100'],
};

type MotelPrefabPart = 'motel-main-wing' | 'motel-reception' | 'motel-garage' | 'motel-pool' | 'motel-sign';

/** Low-poly original shapes baked into the corresponding terrain tiles. */
export function emitMotel(emitFace: Face, select?: MotelPrefabPart): void {
  let part: MotelPrefabPart | undefined;
  const emit: Face = select === undefined ? emitFace : (...face) => {
    if (part === select) emitFace(...face);
  };
  const stucco = '#f0dfc2', stuccoShade = '#e2cda6', teal = '#2e7f86', tealDark = '#1f5a61',
    coral = '#d96a57', cream = '#f7efdb', roof = '#8e5a4a', roofDark = '#74463a',
    wood = '#8a6844', woodDark = '#6d4f31', glass = '#37505a', hedge = '#4a7a4a',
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
  const lettering = (text: string, centerLx: number, lz: number, topY: number, scale: number, color: string) => {
    const width = (text.length * 6 - 1) * scale;
    [...text].forEach((glyph, i) => {
      (glyphs[glyph] ?? []).forEach((row, rz) => [...row].forEach((pixel, cx) => {
        if (pixel !== '1') return;
        const lx = centerLx - width / 2 + (i * 6 + cx) * scale;
        box(lx, lx + scale * .92, lz - .045, lz, topY - (rz + 1) * scale, topY - rz * scale, color);
      }));
    });
  };

  part = 'motel-main-wing';
  // --- Main wing: two floors of rooms over a shaded walkway. ---
  box(-15, 15, 5, 10.5, .02, 6.2, stucco, stuccoShade);
  box(-15.35, 15.35, 4.7, 10.85, 6.2, 6.55, roof, roofDark); // roof slab
  for (let i = 0; i < 12; i++) // shingle strips
    box(-15.3, 15.3, 5 + i * .5, 5.28 + i * .5, 6.55, 6.6, i % 2 ? roofDark : roof);
  box(-15, 15, 4.94, 5.02, 3.02, 3.34, teal); // teal band between floors
  box(-15, 15, 4.94, 5.02, 5.86, 6.2, tealDark); // fascia band
  lettering('PALMS MOTEL', 0, 4.94, 6.14, .052, cream);
  for (const [i, lx] of roomCenters.entries()) {
    const door = i % 2 ? teal : coral;
    for (const floor of [0, 1]) {
      const base = floor * 3.1;
      box(lx - .5, lx + .5, 4.9, 5.0, base + .04, base + 2.18, door, door); // door
      box(lx + .34, lx + .44, 4.84, 4.9, base + 1.0, base + 1.12, '#c9a86a'); // handle
      box(lx - .24, lx + .24, 4.88, 4.93, base + 2.3, base + 2.58, cream); // number plaque
      // Window with shutters, flower box and a lit porch lamp.
      box(lx + 1.15, lx + 2.45, 4.9, 5.0, base + .85, base + 2.3, glass, glass,
        (i + floor) % 3 ? FINISH.windowLit : FINISH.windowDark);
      box(lx + 1.02, lx + 1.15, 4.9, 5.0, base + .85, base + 2.3, tealDark);
      box(lx + 2.45, lx + 2.58, 4.9, 5.0, base + .85, base + 2.3, tealDark);
      box(lx + 1.1, lx + 2.5, 4.72, 4.92, base + .68, base + .85, woodDark);
      for (let f = 0; f < 4; f++)
        box(lx + 1.24 + f * .34, lx + 1.48 + f * .34, 4.74, 4.9, base + .85, base + 1.0,
          ['#d96a57', '#e4aa59', '#c5604d', '#e8b4c8'][f]!);
      box(lx - .95, lx - .72, 4.82, 4.94, base + 2.28, base + 2.52, '#f4c578', '#f4c578', FINISH.windowLit);
    }
    box(lx - .55, lx + .55, 4.15, 4.9, .03, .07, tealDark); // welcome mat
    box(lx + 1.15, lx + 2.05, 4.35, 4.95, .05, .72, '#9aa5a3', '#7d8a8c'); // AC unit
    box(lx + 1.3, lx + 1.9, 4.42, 4.88, .72, .78, '#6b7a78');
  }
  // Balcony slab, railing posts and the west exterior stairs.
  box(-15, 15, 3.9, 5, 2.92, 3.18, '#cbb894', '#dcc7a0');
  rail(-15, 3.92, 15, 3.92, 4.02, 4.14, tealDark, .09);
  rail(-15, 3.92, 15, 3.92, 3.55, 3.63, tealDark, .06);
  for (let lx = -14.8; lx <= 14.81; lx += 1.85) box(lx - .04, lx + .04, 3.88, 3.96, 3.18, 4.05, tealDark);
  for (let i = 0; i < 9; i++)
    box(-14.9, -13.3, .7 + i * .36, 1.06 + i * .36, 0, .36 * (i + 1), '#cbb894', '#dcc7a0');
  rail(-13.35, .6, -13.35, 3.95, 1.0, 1.1, tealDark, .07);
  // Roof furniture: vents, solar panels, antenna.
  for (const lx of [-11, -3, 5, 12]) box(lx, lx + .7, 8.6, 9.3, 6.6, 7.15, '#9aa5a3', '#7d8a8c');
  for (const lx of [-8.5, -5.5, 8]) box(lx, lx + 2.6, 6.2, 8.2, 6.72, 6.86, '#2c4a63', '#37597a');
  box(14.2, 14.32, 9.8, 9.92, 6.6, 8.6, '#5a6468');
  box(13.7, 14.82, 9.82, 9.9, 8.25, 8.33, '#5a6468');

  part = 'motel-reception';
  // --- Reception wing with porch, office windows and striped awning. ---
  box(-15, -9.5, -4, 5, .02, 3.6, stucco, stuccoShade);
  box(-15.3, -9.2, -4.3, 5.3, 3.6, 3.92, roof, roofDark);
  box(-9.56, -9.48, -3.4, 2.6, 2.78, 3.42, tealDark); // office fascia
  for (let i = 0; i < 6; i++) { // awning stripes over the office front
    const z = -3.3 + i * .98;
    box(-9.5, -8.7, z, z + .98, 2.52, 2.62, i % 2 ? cream : coral);
  }
  box(-9.54, -9.46, -3.2, -.6, .8, 2.45, glass, glass, FINISH.windowLit); // office window
  box(-9.54, -9.46, 1.3, 3.4, .8, 2.45, glass, glass, FINISH.windowLit);
  box(-9.56, -9.44, -.05, 1.05, .04, 2.3, teal); // office door
  box(-9.62, -9.54, .78, .9, 1.0, 1.12, '#c9a86a');
  box(-8.95, -8.6, -2.6, -.9, .05, .95, wood, woodDark); // check-in counter ledge
  box(-8.9, -8.65, -2.2, -1.9, .95, 1.12, '#37505a'); // desk bell / register block
  box(-8.9, -8.7, -1.55, -1.25, .95, 1.03, cream); // guest book
  // Laundry door, ice and vending machines on the south wall.
  box(-13.6, -12.6, 4.92, 5.0, .04, 2.15, tealDark);
  box(-9.45, -8.75, 3.4, 4.3, .04, 1.7, '#dfe7e4', '#c3d2cc');
  box(-9.4, -8.8, 3.55, 4.15, 1.25, 1.62, '#7fb6c9');
  box(-9.45, -8.85, 4.45, 5, .04, 1.85, coral, '#c25644');
  box(-9.4, -8.9, 4.55, 4.9, .7, 1.6, glass);
  // Bench, planters and brochure rack by the porch.
  box(-8.85, -8.45, -4.1, -2.9, .42, .52, wood);
  box(-8.85, -8.45, -4.1, -3.95, 0, .42, woodDark);
  box(-8.85, -8.45, -3.05, -2.9, 0, .42, woodDark);
  for (const z of [-4.35, 3.75]) {
    box(-8.95, -8.35, z, z + .6, .03, .5, '#a9714f');
    box(-8.9, -8.4, z + .05, z + .55, .5, .78, hedge);
  }

  part = 'motel-garage';
  // --- Garage: open bay, workbench, shelves, tires, opener rail. ---
  box(9.5, 10.1, -6, 3.5, .02, 3.8, stuccoShade, stucco);
  box(14.4, 15, -6, 3.5, .02, 3.8, stuccoShade, stucco);
  box(9.5, 15, 2.9, 3.5, .02, 3.8, stucco, stuccoShade);
  box(9.5, 15, -6.3, -5.7, 2.65, 3.8, tealDark); // lintel with fascia
  lettering('GARAGE', 12.25, -6.3, 3.62, .09, cream);
  box(9.2, 15.3, -6.6, 3.8, 3.8, 4.08, roof, roofDark);
  for (let i = 0; i < 4; i++) box(9.3, 15.2, -5.6 + i * 2.2, -5.3 + i * 2.2, 4.08, 4.13, roofDark);
  box(10.05, 14.45, -5.9, 2.9, .03, .07, '#7d8a8c'); // bay floor paint
  box(10.3, 11.6, 2.2, 2.85, .05, .95, wood, woodDark); // workbench
  box(10.45, 11.0, 2.35, 2.7, .95, 1.18, coral); // toolbox
  box(13.7, 14.35, .4, 2.2, .05, 1.9, '#5a6468'); // shelves
  for (let i = 0; i < 3; i++) box(13.62, 14.42, .5 + i * .55, .95 + i * .55, .55 + i * .45, .95 + i * .45,
    ['#d9b45c', '#7fb6c9', '#a8c686'][i]!);
  for (let i = 0; i < 3; i++) box(13.75, 14.4, -1.6, -.95, .05 + i * .34, .39 + i * .34, '#2e3438', '#454e54'); // tires
  box(12.05, 12.45, -5.6, 2.4, 3.05, 3.18, '#5a6468'); // opener rail
  box(11.9, 12.6, -.4, .3, 2.72, 3.05, '#8a9494'); // opener motor
  box(11.6, 12.9, 2.82, 2.9, 2.5, 2.85, '#f4c578', '#f4c578', FINISH.windowLit); // bay light

  part = 'motel-pool';
  // --- Pool court: water, coping, ladder, loungers, umbrellas. ---
  box(-8.2, -.8, -8.2, -1.8, .02, .1, '#e6ddc4'); // deck
  box(-7.7, -1.3, -7.7, -2.3, .1, .16, '#3fa8b8', '#57bcc9'); // water
  box(-7.7, -1.3, -7.7, -7.35, .16, .2, '#8fd4de');
  box(-7.7, -1.3, -2.65, -2.3, .16, .2, '#8fd4de');
  for (const lx of [-7.55, -1.45]) box(lx, lx + .12, -4.4, -3.6, .16, .62, '#c3d2cc'); // ladder rails
  for (let i = 0; i < 3; i++) box(-7.55, -1.33, -4.35 + i * .3, -4.22 + i * .3, .2 + i * .14, .26 + i * .14, '#c3d2cc');
  for (const [lx, lz] of [[-7.9, -1.15], [-5.9, -1.15], [-3.9, -1.15]] as const) {
    box(lx, lx + .62, lz, lz + 1.5, .12, .3, white); // lounger
    box(lx, lx + .62, lz + 1.05, lz + 1.5, .3, .72, teal);
    box(lx + .08, lx + .54, lz + .15, lz + .75, .3, .38, coral); // towel
  }
  for (const [lx, lz] of [[-6.6, -.55], [-2.6, -.55]] as const) {
    box(lx - .05, lx + .05, lz - .05, lz + .05, .05, 2.1, woodDark); // umbrella pole
    box(lx - 1.05, lx + 1.05, lz - 1.05, lz + 1.05, 2.1, 2.24, coral, '#e07a63');
    box(lx - .62, lx + .62, lz - .62, lz + .62, 2.24, 2.4, cream);
  }
  for (const { a, b } of poolFence) {
    rail(a[0], a[1], b[0], b[1], 1.05, 1.15, tealDark, .07);
    rail(a[0], a[1], b[0], b[1], .45, .53, tealDark, .05);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.max(1, Math.round(length / 1.9));
    for (let i = 0; i <= count; i++) {
      const lx = a[0] + (b[0] - a[0]) * i / count, lz = a[1] + (b[1] - a[1]) * i / count;
      box(lx - .045, lx + .045, lz - .045, lz + .045, 0, 1.15, tealDark);
    }
  }
  box(-.68, -.52, -3.4, -2.2, .1, 1.05, teal); // pool gate leaf, ajar look
  box(-7.9, -6.9, -8.05, -7.55, .1, .55, coral); // life ring box
  box(-7.75, -7.05, -7.95, -7.65, .55, .68, white);

  part = undefined;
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

  part = 'motel-sign';
  // --- Sign pylon, vacancy board, flag and driveway planters. ---
  box(7.45, 7.75, -10.65, -10.35, 0, 5.6, tealDark);
  box(4.8, 10.4, -10.72, -10.42, 3.55, 5.85, teal, tealDark);
  box(4.95, 10.25, -10.76, -10.72, 3.7, 5.7, cream);
  lettering('PALMS', 7.6, -10.76, 5.55, .17, tealDark);
  lettering('MOTEL', 7.6, -10.76, 4.62, .17, coral);
  box(6.2, 9.0, -10.7, -10.45, 2.55, 3.35, '#26363c');
  lettering('VACANCY', 7.6, -10.7, 3.22, .085, '#f4c578');
  box(-1.85, -1.72, -10.6, -10.47, 0, 6.4, '#8a9494'); // flag pole
  box(-1.72, -.45, -10.58, -10.5, 5.35, 6.25, coral, '#e07a63');
  box(-1.72, -.45, -10.58, -10.5, 5.8, 6.02, cream);
  for (const lx of [-1.3, 7.1]) {
    box(lx - .55, lx + .55, -11.3, -10.2, .03, .55, '#a9714f');
    box(lx - .45, lx + .45, -11.2, -10.3, .55, .95, hedge);
    for (let f = 0; f < 3; f++)
      box(lx - .36 + f * .3, lx - .14 + f * .3, -11.05, -10.45, .95, 1.12, ['#d96a57', '#e4aa59', '#e8b4c8'][f]!);
  }

  part = undefined;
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
