import type { Vertex } from './building-art.ts';
import { ruralRoadCenter } from './east-island.ts';
import type { Bounds, Point } from './island.ts';
import { FINISH } from './surface-finish.ts';
import type { SceneryPlacement } from './scenery.ts';

/**
 * F124: Heron Coast Guard station on the second island's north
 * coast, east of the prison and west of downtown. A fenced apron
 * holds a hangar, an outdoor helicopter pad, a watchtower and the
 * station office; a timber pier runs north into the shelf water
 * where the patrol boat berths and the rescue ship moors west of
 * it. South of the gate a paved driveway apron takes a visitor
 * parking lot with car bays and a marked ambulance bay outside
 * the fence. The grounds are restricted:
 * entering them is the game's first trespass offense (main.ts
 * reports it), and the pad helicopter is flyable loot. Static art
 * and collision live here with the authored world; the night
 * beacon and pad edge lights are dynamic art
 * (rendering/coast-guard-art.ts).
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

// Fenced grounds; the south gate takes the dirt track from the
// rural north road, the north gap takes the pier.
const fence = { l: 982, r: 1054, n: -498, s: -450 };
const gate = { l: 997, r: 1003 };
const pierGap = { l: 1020, r: 1024 };
const fenceRuns = [
  { a: pt(fence.l, fence.n), b: pt(pierGap.l, fence.n) },
  { a: pt(pierGap.r, fence.n), b: pt(fence.r, fence.n) },
  { a: pt(fence.r, fence.n), b: pt(fence.r, fence.s) },
  { a: pt(fence.r, fence.s), b: pt(gate.r, fence.s) },
  { a: pt(gate.l, fence.s), b: pt(fence.l, fence.s) },
  { a: pt(fence.l, fence.s), b: pt(fence.l, fence.n) },
];

// Dirt track south to the rural north road (x=1000), clear of the
// rural house lot at x=981.
const roadZ = ruralRoadCenter(1000, -1);
const track = footprint(pt(1000, roadZ + 2), pt(1000, fence.s + 2), 1.9);

// Hangar west: open east door, walls solid, roof cutaway-free
// (the helicopter lives on the outdoor pad, not inside).
const hangar = { l: 988, r: 1012, n: -492, s: -474, h: 7 };
const hangarDoor = { n: -486, s: -480 };
// Station office south of the pier root.
const office = { l: 1014, r: 1029, n: -467, s: -457, h: 3.6 };
// Watchtower in the north-east corner; cab floor at 7.4 m.
const tower = { x: 1048, z: -490, cab: 7.4 };
// Helicopter pad east, clear of tower and office.
const pad = { x: 1037, z: -477 };
// Timber pier north into the water; patrol boat berths east of it,
// parallel to the Z axis so the dock check can pass.
const pier = { l: 1020.4, r: 1023.6, n: -542, s: -496 };
const berth = { x: 1025.6, y: -.32, z: -521 };
const boarding = pt(1022.6, -521);
// Rescue ship moored west of the pier, bow north; static authored
// hull (the patrol boat east of the pier stays the driveable one),
// reached from the pier over a gangway plank. Centre z=-531.5 keeps
// the whole hull afloat: the stern (-522.9) clears the north shore
// (about -517.5 here) by over 5 m, so nothing rests on the beach.
const ship = { x: 1016.6, z: -531.5, halfW: 2.3, halfL: 8.6, deck: 1.55 };
// Visitor parking south of the gate, outside the fence: paved
// driveway apron off the dirt track, four car bays along the fence
// and a wider marked ambulance bay east of them. The lot's north
// edge meets the fence line and the driveway paving overlaps the
// station apron through the gate, so lot, driveway and main apron
// read as one connected paved ground with no grass strip between.
const parking = { l: 1004.5, r: 1032.5, n: fence.s, s: -435.4 };
const carBays = [1008.2, 1011.4, 1014.6, 1017.8].map(x =>
  ({ x, z: -445.4, w: 3, len: 6.2 }));
const ambulanceBay = { x: 1026.6, z: -445, w: 4.6, len: 7.2 };
const parkedCars = [
  { id: 'staff-minivan', model: 'family-minivan-924de0', bay: 0, halfW: 1.02, halfL: 2.1 },
  { id: 'staff-pickup', model: 'suburban-pickup-truck-d15ea2', bay: 2, halfW: .84, halfL: 2.35 },
  { id: 'staff-van', model: 'boxy-delivery-van-a3ceae', bay: 3, halfW: .88, halfL: 2.52 },
] as const;

const crates = [
  { l: 1013.5, r: 1015.5, n: -492, s: -490, h: 1.2 },
  { l: 1013.8, r: 1015.2, n: -489.6, s: -488.4, h: 2.1 },
  { l: 1044, r: 1046.4, n: -462, s: -459.8, h: 1.4 },
  { l: 990, r: 992.2, n: -470, s: -468, h: 1.1 },
];
const drums = [1031.5, 1032.6, 1031.5].map((x, i) =>
  ({ x, z: -461 + (i === 2 ? 1.1 : 0) }));
const floodlights = [pt(986, -494), pt(1050, -454), pt(1016, -452.5)];
const sign = { x: 993.5, z: fence.s + 2.5 };

const wall = (l: number, r: number, n: number, s: number, h: number) =>
  ({ corners: rect(l, r, n, s), height: h });
const solids = [
  ...fenceRuns.map(({ a, b }) => ({ corners: footprint(a, b, .09), height: 2.2 })),
  // Hangar walls; east wall leaves the door gap open.
  wall(hangar.l, hangar.l + .4, hangar.n, hangar.s, hangar.h),
  wall(hangar.l, hangar.r, hangar.n, hangar.n + .4, hangar.h),
  wall(hangar.l, hangar.r, hangar.s - .4, hangar.s, hangar.h),
  wall(hangar.r - .4, hangar.r, hangar.n, hangarDoor.n, hangar.h),
  wall(hangar.r - .4, hangar.r, hangarDoor.s, hangar.s, hangar.h),
  wall(office.l, office.r, office.n, office.s, office.h),
  // Tower legs and cab.
  ...[-1.5, 1.5].flatMap(dx => [-1.5, 1.5].map(dz =>
    wall(tower.x + dx - .22, tower.x + dx + .22,
      tower.z + dz - .22, tower.z + dz + .22, tower.cab))),
  wall(tower.x - 2.1, tower.x + 2.1, tower.z - 2.1, tower.z + 2.1, tower.cab + 2.6),
  ...crates.map(c => wall(c.l, c.r, c.n, c.s, c.h)),
  ...drums.map(d => ({ corners: octagon(d.x, d.z, .42), height: .95 })),
  ...floodlights.map(p => wall(p.x - .14, p.x + .14, p.z - .14, p.z + .14, 5.6)),
  wall(sign.x - .12, sign.x + .12, sign.z - .12, sign.z + .12, 2.4),
  // Parked staff cars and the standby ambulance are static solids.
  ...parkedCars.map(car => { const bay = carBays[car.bay]!;
    return wall(bay.x - car.halfW, bay.x + car.halfW,
      bay.z - car.halfL, bay.z + car.halfL, 1.9); }),
  wall(ambulanceBay.x - .93, ambulanceBay.x + .93,
    ambulanceBay.z - 2.52, ambulanceBay.z + 2.52, 2.5),
  // Rescue ship hull alongside the pier.
  wall(ship.x - ship.halfW, ship.x + ship.halfW,
    ship.z - ship.halfL, ship.z + ship.halfL, ship.deck + 1.1),
  // Pier piles at the water end; the deck itself is walkable wood.
  ...[pier.l + .3, pier.r - .3].flatMap(x => [-538, -530, -522, -514, -506].map(z =>
    wall(x - .18, x + .18, z - .18, z + .18, .8))),
];

export const COAST_GUARD = {
  name: 'Heron Coast Guard Station',
  center: pt(1018, -474),
  fence,
  gate: pt(1000, fence.s),
  hangar, office, tower, pad, pier, berth, boarding, sign, ship,
  parking, carBays, ambulanceBay,
  /** Restricted grounds incl. pier and berth water (trespass zone). */
  zone: { min: pt(fence.l, pier.n), max: pt(fence.r, fence.s) } as Bounds,
  bounds: { min: pt(978, pier.n - 2), max: pt(1058, roadZ - 2) } as Bounds,
  trackBounds: { min: pt(995, fence.s), max: pt(1005, roadZ) } as Bounds,
  surfaces: [
    { polygon: track, shade: 'dirt' as const, y: .014 },
    { polygon: rect(fence.l, fence.r, fence.n, fence.s),
      shade: 'approach' as const, y: .02 },
    { polygon: octagon(pad.x, pad.z, 7.4), shade: 'approach' as const, y: .026 },
    // Pad H marking, painted strips above the pad concrete.
    { polygon: rect(pad.x - 1.6, pad.x - .9, pad.z - 2.2, pad.z + 2.2),
      shade: 'line' as const, y: .054 },
    { polygon: rect(pad.x + .9, pad.x + 1.6, pad.z - 2.2, pad.z + 2.2),
      shade: 'line' as const, y: .054 },
    { polygon: rect(pad.x - 1.6, pad.x + 1.6, pad.z - .35, pad.z + .35),
      shade: 'line' as const, y: .054 },
    // Paved driveway apron from the gate to the visitor lot, the
    // lot itself, and painted bay lines (ambulance bay outlined).
    { polygon: rect(995.8, parking.l, fence.s - 2, -434),
      shade: 'approach' as const, y: .018 },
    { polygon: rect(parking.l, parking.r, parking.n, parking.s),
      shade: 'approach' as const, y: .02 },
    // Bay paint sits at road-paint height (.054), above the .032
    // pavement render height, or the lines sink under the apron.
    // Car bays get both side lines plus a closed south end; the
    // ambulance bay is outlined on all four sides.
    ...carBays.flatMap(bay => [
      ...[-bay.w / 2, bay.w / 2].map(dx => ({
        polygon: rect(bay.x + dx - .09, bay.x + dx + .09,
          bay.z - bay.len / 2, bay.z + bay.len / 2),
        shade: 'line' as const, y: .054 })),
      { polygon: rect(bay.x - bay.w / 2, bay.x + bay.w / 2,
          bay.z + bay.len / 2 - .18, bay.z + bay.len / 2),
        shade: 'line' as const, y: .054 },
    ]),
    ...[-ambulanceBay.w / 2, ambulanceBay.w / 2].map(dx => ({
      polygon: rect(ambulanceBay.x + dx - .11, ambulanceBay.x + dx + .11,
        ambulanceBay.z - ambulanceBay.len / 2,
        ambulanceBay.z + ambulanceBay.len / 2),
      shade: 'line' as const, y: .054 })),
    { polygon: rect(ambulanceBay.x - ambulanceBay.w / 2,
        ambulanceBay.x + ambulanceBay.w / 2,
        ambulanceBay.z + ambulanceBay.len / 2 - .22,
        ambulanceBay.z + ambulanceBay.len / 2),
      shade: 'line' as const, y: .054 },
    { polygon: rect(ambulanceBay.x - ambulanceBay.w / 2,
        ambulanceBay.x + ambulanceBay.w / 2,
        ambulanceBay.z - ambulanceBay.len / 2,
        ambulanceBay.z - ambulanceBay.len / 2 + .22),
      shade: 'line' as const, y: .054 },
    // Deck at charter-pier height with a ground collider, so the
    // boarding point is walkable over the water.
    { polygon: rect(pier.l, pier.r, pier.n, pier.s),
      shade: 'timber' as const, y: .058, ground: true as const },
  ],
  solids,
  /** Character rails along the pier; west gap at the ship gangway,
   * east gap at the patrol boarding point. */
  rails: [
    [pt(pier.l, pier.s), pt(pier.l, ship.z + 2.5)],
    [pt(pier.l, ship.z - 2.5), pt(pier.l, pier.n)],
    [pt(pier.l, pier.n), pt(pier.r, pier.n)],
    [pt(pier.r, pier.n), pt(pier.r, -524)],
    [pt(pier.r, -518), pt(pier.r, pier.s)],
  ] as readonly (readonly [Point, Point])[],
  /** Inspect spawn outside the south gate, clear of the zone. */
  preview: pt(1000, fence.s + 7),
} as const;

/** Static parked vehicles on the visitor lot, streamed with their
 * tiles like the Portside yard vehicles; solids above keep them
 * solid. Staff cars nose-in to the fence, the standby ambulance
 * nose-out so it can leave south down the driveway at once. */
export const COAST_GUARD_PLACEMENTS: readonly SceneryPlacement[] = [
  ...parkedCars.map(car => { const bay = carBays[car.bay]!; return {
    id: `coast-guard:${car.id}`, model: car.model, yaw: Math.PI,
    position: [bay.x, .027, bay.z] as const, scale: [.84, .84, .84] as const,
    bounds: { min: { x: bay.x - car.halfW - .12, z: bay.z - car.halfL - .12 },
      max: { x: bay.x + car.halfW + .12, z: bay.z + car.halfL + .12 } },
  }; }),
  { id: 'coast-guard:ambulance', model: 'ambulance-van-29919a', yaw: 0,
    position: [ambulanceBay.x, .027, ambulanceBay.z],
    scale: [.84, .84, .84],
    bounds: { min: { x: ambulanceBay.x - 1.05, z: ambulanceBay.z - 2.64 },
      max: { x: ambulanceBay.x + 1.05, z: ambulanceBay.z + 2.64 } } },
];

/** True inside the restricted grounds (fence rectangle + pier). */
export function insideCoastGuardGrounds(p: Point): boolean {
  const inFence = p.x >= fence.l && p.x <= fence.r
    && p.z >= fence.n && p.z <= fence.s;
  const onPier = p.x >= ship.x - ship.halfW - 1 && p.x <= berth.x + 2
    && p.z >= pier.n && p.z <= fence.n;
  return inFence || onPier;
}

export function insideCoastGuardSolid(p: Point, padding: number): boolean {
  const { min, max } = COAST_GUARD.bounds;
  if (p.x < min.x - padding || p.x > max.x + padding
    || p.z < min.z - padding || p.z > max.z + padding) return false;
  return solids.some(({ corners }) => corners.every((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    return (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)
      >= -padding * Math.hypot(b.x - a.x, b.z - a.z);
  }));
}

type Face = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number) => void;

/** Static station art baked into the tile mesh. */
export function emitCoastGuard(emitFace: Face): void {
  const emit: Face = emitFace;
  const steel = '#8d979c', steelDark = '#4c565a', white = '#eef0e8',
    orange = '#d96c2c', 
    timber = '#9a7a52',
    timberDark = '#7a5f3e', concrete = '#c8cbc2', crate = '#a98f63',
    drumBlue = '#3c5a72';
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

  // Perimeter fence: posts, two rails and a top strand per run;
  // south gate leaf swung open inside, pier gap left open.
  for (const { a, b } of fenceRuns) {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const count = Math.max(1, Math.round(length / 3));
    for (let i = 0; i <= count; i++) {
      const x = a.x + (b.x - a.x) * i / count, z = a.z + (b.z - a.z) * i / count;
      box(x - .06, x + .06, z - .06, z + .06, 0, 2.25, steelDark, steel);
    }
    for (const y of [.7, 1.5, 2.12])
      slab(footprint(a, b, .04), y, y + .07, steel, steelDark);
  }
  for (const y of [.7, 1.5, 2.12])
    slab(footprint(pt(gate.r, fence.s), pt(gate.r + 4.6, fence.s - 3.4), .04),
      y, y + .07, orange, steelDark);

  // Hangar: walls, shallow gable roof, orange stripe, lit windows,
  // open east door with a dark interior and stored crates inside.

  // Office: flat roof, orange band, lit windows, door, antenna.

  // Watchtower: splayed legs, cross braces, cab with glass band
  // and a pyramid cap; the beacon head is dynamic art.

  // Pad edge ring and tie-down blocks.
  slab(octagon(pad.x, pad.z, 7.7), .01, .07, concrete, '#d6d9d0');
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    const x = pad.x + Math.cos(angle) * 6.6, z = pad.z + Math.sin(angle) * 6.6;
    box(x - .3, x + .3, z - .3, z + .3, .03, .22, steelDark, steel);
  }

  // Pier: deck planks, piles, rails on the west side, bollards.
  box(pier.l, pier.r, pier.n, pier.s, -.1, .058, timber, '#a98a5f');
  for (let z = pier.s - 2; z > pier.n; z -= 2.4)
    box(pier.l, pier.r, z - .07, z + .07, .058, .085, timberDark, timber);
  for (const x of [pier.l + .3, pier.r - .3])
    for (let z = -500; z >= -540; z -= 4.4)
      box(x - .18, x + .18, z - .18, z + .18, -1.2, .04, timberDark, timber);
  for (let z = -498; z >= -540; z -= 4)
    if (Math.abs(z - ship.z) > 2.5)
      box(pier.l + .05, pier.l + .17, z - .06, z + .06, .06, 1.0, steelDark, steel);
  box(pier.l + .05, pier.l + .17, pier.n + .4, ship.z - 2.5, .88, 1.0, steel, steelDark);
  box(pier.l + .05, pier.l + .17, ship.z + 2.5, -497.6, .88, 1.0, steel, steelDark);
  for (const z of [-512, -518, -524, -536])
    box(pier.r - .45, pier.r - .15, z - .15, z + .15, .06, .55, steelDark, steel);

  // Visitor lot: wheel stops at the fence end of each bay, a
  // parking sign and two lot lamps; red cross painted by the
  // ambulance bay mouth.
  for (const bay of carBays)
    box(bay.x - .8, bay.x + .8, bay.z - bay.len / 2 + .25,
      bay.z - bay.len / 2 + .5, .02, .2, concrete, '#d6d9d0');
  box(ambulanceBay.x - 1, ambulanceBay.x + 1,
    ambulanceBay.z - ambulanceBay.len / 2 + .25,
    ambulanceBay.z - ambulanceBay.len / 2 + .5, .02, .2, concrete, '#d6d9d0');
  box(1031.2, 1031.36, -437.2, -437.04, 0, 2.6, steelDark, steel);
  box(1030.5, 1032.06, -437.2, -437.04, 1.7, 2.6, '#2c5f8a', '#3a74a8');
  for (const x of [1006, 1030]) {
    box(x - .12, x + .12, -436.2, -435.96, 0, 5.2, steelDark, steel);
    box(x - .55, x + .55, -436.24, -435.92, 5.2, 5.55,
      '#2e383c', '#f5ead1', FINISH.windowLit);
  }
  box(ambulanceBay.x - .18, ambulanceBay.x + .18, -439.6, -438.2,
    .03, .06, '#c23b2e', '#d04a3a');
  box(ambulanceBay.x - .7, ambulanceBay.x + .7, -439.08, -438.72,
    .03, .06, '#c23b2e', '#d04a3a');

  // Rescue ship west of the pier: white hull with orange sheer
  // stripe and raked bow, deck, wheelhouse with lit glass, mast
  // with radar bar, funnel, life rings and a gangway to the pier.

  // Gangway plank from the pier rail gap onto the ship deck edge.
  box(ship.x + ship.halfW - .3, pier.l + .2, ship.z - .7, ship.z + .7,
    .5, .62, timber, '#a98a5f');

  // Crates, fuel drums, floodlight poles, entrance sign, flag pole.
  for (const c of crates) box(c.l, c.r, c.n, c.s, 0, c.h, crate, '#b89f72');
  for (const d of drums) slab(octagon(d.x, d.z, .42), 0, .95, drumBlue, '#4c6c84');
  for (const p of floodlights) {
    box(p.x - .12, p.x + .12, p.z - .12, p.z + .12, 0, 5.6, steelDark, steel);
    box(p.x - .55, p.x + .55, p.z - .16, p.z + .16, 5.6, 5.95,
      '#2e383c', '#f5ead1', FINISH.windowLit);
  }
  for (const dx of [-1.2, 1.2])
    box(sign.x + dx - .07, sign.x + dx + .07, sign.z - .07, sign.z + .07,
      0, 2.4, steelDark, steel);
  box(sign.x - 1.8, sign.x + 1.8, sign.z - .09, sign.z + .09,
    1.3, 2.4, white, '#f7f8f2');
  box(sign.x - 1.8, sign.x + 1.8, sign.z + .09, sign.z + .15,
    1.95, 2.4, orange, '#e07f3a');
  box(1033.9, 1034.06, -453.9, -453.74, 0, 7.5, steel, steelDark);
  box(1034.06, 1035.9, -453.86, -453.78, 6.4, 7.4, orange, '#e07f3a');
}
