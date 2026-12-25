import type { Vertex } from './building-art.ts';
import { ruralRoadCenter } from './east-island.ts';
import type { Bounds, Point } from './island.ts';
import { FINISH } from './surface-finish.ts';

/**
 * F123: Heron Pit Quarry on the open south plain of the second
 * island, south of the country road and clear of the rural houses.
 * The world datum is flat (y=0), so the pit is built as terraced
 * benches above grade around a groundwater lake at sea level:
 * three rock benches (+1.8/+3.6/+5.4 m) step up the north face,
 * a switchback haul road climbs west/east/west between them, and
 * the pit floor, stockpile yard and lake sit at grade. The lake
 * polygon is cut out of the land in island.ts so the water shader
 * and swimming see real water; benches and ramps carry analytic
 * drive support like the parking deck.
 */
const pt = (x: number, z: number): Point => ({ x, z });
const rect = (l: number, r: number, n: number, s: number) =>
  [pt(l, n), pt(r, n), pt(r, s), pt(l, s)];
const octagon = (cx: number, cz: number, rx: number, rz: number): readonly Point[] =>
  Array.from({ length: 8 }, (_, i) => {
    const angle = Math.PI / 8 + i * Math.PI / 4;
    return pt(cx + Math.cos(angle) * rx, cz + Math.sin(angle) * rz);
  });
const footprint = (a: Point, b: Point, w: number): readonly Point[] => {
  const scale = w / Math.hypot(b.x - a.x, b.z - a.z);
  const dx = -(b.z - a.z) * scale, dz = (b.x - a.x) * scale;
  return [pt(a.x + dx, a.z + dz), pt(a.x - dx, a.z - dz),
    pt(b.x - dx, b.z - dz), pt(b.x + dx, b.z + dz)];
};
const within = (p: Point, l: number, r: number, n: number, s: number) =>
  p.x >= l && p.x <= r && p.z >= n && p.z <= s;

// Benches step up the north face; each is a solid strip whose top
// is the haul bench. Heights rise 1.8 m per bench.
export interface QuarryBench {
  readonly id: string;
  readonly l: number; readonly r: number;
  readonly n: number; readonly s: number;
  readonly height: number;
}
const benches: readonly QuarryBench[] = [
  { id: 'bench-1', l: 852, r: 928, n: -53, s: -45, height: 1.8 },
  { id: 'bench-2', l: 852, r: 928, n: -61, s: -53, height: 3.6 },
  { id: 'bench-3', l: 852, r: 928, n: -69, s: -61, height: 5.4 },
];
// Switchback haul ramps: west spine grade->bench1, east spine
// bench1->bench2, west spine bench2->bench3. 12 m run per 1.8 m
// rise = 15% grade, under the parking-deck precedent (17%).
export interface QuarryRamp {
  readonly id: string;
  readonly l: number; readonly r: number;
  readonly zFoot: number; readonly zTop: number;
  readonly yFoot: number; readonly yTop: number;
}
const ramps: readonly QuarryRamp[] = [
  { id: 'ramp-1', l: 844, r: 852, zFoot: -36, zTop: -48, yFoot: 0, yTop: 1.8 },
  { id: 'ramp-2', l: 928, r: 936, zFoot: -45, zTop: -57, yFoot: 1.8, yTop: 3.6 },
  { id: 'ramp-3', l: 844, r: 852, zFoot: -53, zTop: -65, yFoot: 3.6, yTop: 5.4 },
];
// Flat landings at ramp tops, level with the bench they serve.
const landings = [
  { l: 844, r: 852, n: -51, s: -48, height: 1.8 },
  { l: 928, r: 936, n: -60, s: -57, height: 3.6 },
  { l: 844, r: 852, n: -68, s: -65, height: 5.4 },
] as const;

const lake = octagon(888, -16, 21, 13);
const sandRing = octagon(888, -16, 24.5, 18);
const roadZ = ruralRoadCenter(838, 1);
// Access track down the west side, clear of the rural
// construction yard east of the pit (x 923-953, z -130..-96).
const trackPoints: readonly Point[] = [
  pt(838, roadZ + 2), pt(838, -30), pt(848, -30),
];
const piles = [
  { x: 938, z: -14, r: 5, h: 3.1 },
  { x: 941, z: 1, r: 4, h: 2.4 },
  { x: 864, z: -34, r: 4.4, h: 2.6 },
  { x: 918, z: -38, r: 3.6, h: 2.1 },
] as const;
// Spoil berm along the south rim, segmented so it reads as dumped
// overburden rather than a wall.
const berm = [862, 876, 890, 904, 918].map(x => ({ x, z: 9.5, r: 7.5, h: 1.25 }));
const office = { l: 932, r: 940, n: -43, s: -39.5, h: 2.6 };
const crusher = { x: 878, z: -49.5, base: 1.8 };
// Conveyor from the crusher on bench 1 eastward over the yard to
// the main stockpile; the moving rock load is dynamic art.
export const CONVEYOR = {
  from: { x: 882, y: 4.6, z: -49.5 },
  to: { x: 936, y: 6.4, z: -16 },
} as const;
const fenceRuns = [
  { a: pt(842, -71), b: pt(932.5, -71) },
  { a: pt(939.5, -71), b: pt(946, -71) },
  { a: pt(946, -71), b: pt(946, 13) },
  { a: pt(946, 13), b: pt(842, 13) },
  { a: pt(842, 13), b: pt(842, -27) },
  { a: pt(842, -33), b: pt(842, -71) },
];
const sign = { x: 833.5, z: roadZ + 6 };
const loader = { x: 930, z: -30 };

const solids = [
  ...benches.map(b => ({ corners: rect(b.l, b.r, b.n, b.s), height: b.height })),
  ...landings.map(b => ({ corners: rect(b.l, b.r, b.n, b.s), height: b.height })),
  // Safety berms along bench south edges, gaps at ramp mouths.
  { corners: rect(854, 926, -45.45, -45.05), height: 2.15 },
  { corners: rect(854, 926, -53.45, -53.05), height: 3.95 },
  { corners: rect(854, 926, -61.45, -61.05), height: 5.75 },
  // Landing north edges and bench side edges above open drops,
  // gaps where the next ramp or landing joins.
  { corners: rect(844, 852, -51.4, -51), height: 2.15 },
  { corners: rect(928, 936, -60.4, -60), height: 3.95 },
  { corners: rect(844, 852, -68.4, -68), height: 5.75 },
  { corners: rect(852, 852.45, -61, -53), height: 3.95 },
  { corners: rect(852, 852.45, -65, -61), height: 5.75 },
  { corners: rect(927.55, 928, -53, -46), height: 2.15 },
  { corners: rect(927.55, 928, -61, -60), height: 3.95 },
  { corners: rect(927.55, 928, -57, -53), height: 3.95 },
  ...piles.map(pile => ({ corners: octagon(pile.x, pile.z, pile.r * .82, pile.r * .82), height: pile.h })),
  ...berm.map(mound => ({ corners: octagon(mound.x, mound.z, mound.r, 3.4), height: mound.h })),
  { corners: rect(office.l, office.r, office.n, office.s), height: office.h },
  { corners: rect(crusher.x - 2.2, crusher.x + 2.2, crusher.z - 1.8, crusher.z + 1.8), height: crusher.base + 2.6 },
  ...fenceRuns.map(({ a, b }) => ({ corners: footprint(a, b, .07), height: 1.5 })),
  { corners: rect(sign.x - .12, sign.x + .12, sign.z - .12, sign.z + .12), height: 2.2 },
  { corners: rect(loader.x - 1.6, loader.x + 1.6, loader.z - 2.6, loader.z + 2.6), height: 2.9 },
];

export const QUARRY = {
  name: 'Heron Pit Quarry',
  center: pt(895, -38),
  lake,
  lakeCenter: pt(888, -16),
  benches,
  ramps,
  landings,
  piles,
  crusher,
  office: pt(936, -41),
  yard: pt(938, -28),
  gate: pt(840, -30),
  sign,
  bounds: { min: pt(840, -73), max: pt(948, 15) } as Bounds,
  trackBounds: { min: pt(830, roadZ), max: pt(852, -24) } as Bounds,
  surfaces: [
    // Access track from the south country road to the yard gate.
    { polygon: footprint(trackPoints[0]!, trackPoints[1]!, 2.2), shade: 'dirt' as const, y: .014 },
    { polygon: footprint(trackPoints[1]!, trackPoints[2]!, 2.2), shade: 'dirt' as const, y: .014 },
    // Pit floor and stockpile yard at grade, split around the
    // sand ring so the dirt layer never spans the lake.
    { polygon: rect(844, 946, -45, -34), shade: 'dirt' as const, y: .013 },
    { polygon: rect(844, 946, 2, 12), shade: 'dirt' as const, y: .013 },
    { polygon: rect(844, 863, -34, 2), shade: 'dirt' as const, y: .013 },
    { polygon: rect(913, 946, -34, 2), shade: 'dirt' as const, y: .013 },
    { polygon: rect(844, 852, -36, 6), shade: 'dirt' as const, y: .014 },
    // Bench tops and landings classify as gravel/dirt at height.
    ...benches.map(b => ({
      polygon: rect(b.l, b.r, b.n, b.s), shade: 'gravel' as const, y: b.height + .01,
    })),
    ...landings.map(b => ({
      polygon: rect(b.l, b.r, b.n, b.s), shade: 'gravel' as const, y: b.height + .01,
    })),
    // Ramp lanes classify as dirt; the deck visual is emitted.
    ...ramps.map(ramp => ({
      polygon: rect(ramp.l, ramp.r, Math.min(ramp.zFoot, ramp.zTop),
        Math.max(ramp.zFoot, ramp.zTop)),
      shade: 'gravel' as const, y: ramp.yTop + .02,
    })),
    // Sand shore ring (swim exit) over the pit floor, then the
    // groundwater lake itself below grade for the water shader.
    // Gravel underlay in the sand-ring corners, split around the
    // lake bounding box so it never spans the water.
    { polygon: rect(863, 913, -34, -29), shade: 'gravel' as const, y: .008 },
    { polygon: rect(863, 913, -3, 2), shade: 'gravel' as const, y: .008 },
    { polygon: rect(863, 867, -29, -3), shade: 'gravel' as const, y: .008 },
    { polygon: rect(909, 913, -29, -3), shade: 'gravel' as const, y: .008 },
    // Sand ring as eight trapezoid strips around the lake disc.
    ...sandRing.map((outer, i) => ({
      polygon: [outer, sandRing[(i + 1) % sandRing.length]!,
        lake[(i + 1) % lake.length]!, lake[i]!],
      shade: 'beach' as const, y: .016,
    })),
    { polygon: lake, shade: 'shallows' as const, y: -.13 },
  ],
  solids,
  preview: pt(938, -34),
} as const;

export function insideQuarrySolid(p: Point, padding: number): boolean {
  const { min, max } = QUARRY.bounds;
  if (p.x < min.x - padding || p.x > max.x + padding
    || p.z < min.z - padding || p.z > max.z + padding) return false;
  return solids.some(({ corners }) => corners.every((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    return (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)
      >= -padding * Math.hypot(b.x - a.x, b.z - a.z);
  }));
}

/** Analytic bench/ramp support, parking-deck pattern: a body only
 * gains bench height from the level it already occupies, so grade
 * traffic under a bench face never teleports onto it. */
export function quarryDriveSupport(p: Point, previous: number): number | null {
  for (const ramp of ramps) {
    if (!within(p, ramp.l, ramp.r, Math.min(ramp.zFoot, ramp.zTop),
      Math.max(ramp.zFoot, ramp.zTop))) continue;
    const y = ramp.yFoot + (ramp.yTop - ramp.yFoot)
      * (p.z - ramp.zFoot) / (ramp.zTop - ramp.zFoot);
    if (Math.abs(previous - y) < 1.35) return y;
  }
  for (const zone of [...benches, ...landings]) {
    if (within(p, zone.l, zone.r, zone.n, zone.s)
      && Math.abs(previous - zone.height) < .95) return zone.height;
  }
  return null;
}

/** Exit probes use the storey the car occupies, never grade below. */
export function quarryUpperSupport(p: Point, current: number): number | null {
  if (current < .35) return null;
  const support = quarryDriveSupport(p, current);
  return support !== null && Math.abs(support - current) < .95 ? support : null;
}

type Face = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number) => void;
type Collide = (a: Vertex, b: Vertex, c: Vertex) => void;
/** Static benches, rock faces, conveyor, piles and yard detail
 * baked into the tile mesh; ramp decks also emit collision. */
export function emitQuarry(emit: Face, collide?: Collide): void {
  const rock = '#9a8a76', rockDark = '#7d6f5c', rockPale = '#b3a58c',
    gravel = '#b8ab90', gravelDark = '#a2947a', steel = '#6d7a80',
    steelDark = '#4c565a', belt = '#3a3f42', rust = '#a8643c',
    container = '#7e8b84', warning = '#d8b13c', tire = '#2c2f31';
  const quad = (a: Vertex, b: Vertex, c: Vertex, d: Vertex,
    color: string, finish?: number, solid = false) => {
    emit(a, b, c, color, finish); emit(a, c, d, color, finish);
    if (solid && collide) { collide(a, b, c); collide(a, c, d); }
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
  const cone = (x: number, z: number, radius: number, height: number,
    c: string, top: string) => {
    const ring = octagon(x, z, radius, radius);
    const apex: Vertex = [x, height, z];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!, b = ring[(i + 1) % ring.length]!;
      emit([a.x, 0, a.z], [b.x, 0, b.z], apex, i % 2 ? c : top, FINISH.dirt);
    }
  };

  // Bench bodies with strata-striped south rock faces: three
  // horizontal bands per face plus darker vertical crack strips.
  for (const bench of benches) {
    box(bench.l, bench.r, bench.n, bench.s, 0, bench.height,
      rock, gravel, FINISH.dirt);
    const bands = 3;
    for (let i = 0; i < bands; i++) {
      const lo = bench.height * i / bands, hi = bench.height * (i + 1) / bands;
      box(bench.l, bench.r, bench.s, bench.s + .06, lo, hi,
        i % 2 ? rockDark : rockPale, rockPale, FINISH.dirt);
    }
    for (let x = bench.l + 6; x < bench.r - 3; x += 9.5)
      box(x, x + .5, bench.s + .06, bench.s + .12, .1, bench.height - .15,
        rockDark, rockDark, FINISH.dirt);
    // Safety berm ridge along the south edge.
    box(bench.l + 2, bench.r - 2, bench.s - .45, bench.s - .05,
      bench.height, bench.height + .35, gravelDark, gravel, FINISH.dirt);
  }
  for (const landing of landings)
    box(landing.l, landing.r, landing.n, landing.s, 0, landing.height,
      rock, gravel, FINISH.dirt);
  for (const [l, r, n, s2, h] of [
    [844, 852, -51.4, -51, 1.8], [928, 936, -60.4, -60, 3.6],
    [844, 852, -68.4, -68, 5.4], [852, 852.45, -61, -53, 3.6],
    [852, 852.45, -65, -61, 5.4], [927.55, 928, -53, -46, 1.8],
    [927.55, 928, -61, -60, 3.6], [927.55, 928, -57, -53, 3.6],
  ] as const)
    box(l, r, n, s2, h, h + .35, gravelDark, gravel, FINISH.dirt);

  // Haul ramps: solid deck quad plus closed flanks, parking-deck
  // pattern, with darker wheel tracks painted on the deck.
  for (const ramp of ramps) {
    const a: Vertex = [ramp.l, ramp.yFoot, ramp.zFoot];
    const b: Vertex = [ramp.r, ramp.yFoot, ramp.zFoot];
    const c: Vertex = [ramp.r, ramp.yTop, ramp.zTop];
    const d: Vertex = [ramp.l, ramp.yTop, ramp.zTop];
    quad(a, b, c, d, gravel, FINISH.dirt, true);
    for (const x of [ramp.l, ramp.r]) {
      const foot: Vertex = [x, 0, ramp.zFoot];
      const top: Vertex = [x, ramp.yTop, ramp.zTop];
      const base: Vertex = [x, 0, ramp.zTop];
      emit(foot, base, top, rock, FINISH.dirt);
      emit(foot, top, base, rock, FINISH.dirt);
      collide?.(foot, base, top); collide?.(foot, top, base);
    }
    for (const inset of [1.6, 5.6]) {
      const x = ramp.l + inset;
      const lift = .03;
      quad([x, ramp.yFoot + lift, ramp.zFoot], [x + .8, ramp.yFoot + lift, ramp.zFoot],
        [x + .8, ramp.yTop + lift, ramp.zTop], [x, ramp.yTop + lift, ramp.zTop],
        gravelDark, FINISH.dirt);
    }
  }

  // Stockpiles and spoil berm.
  for (const pile of piles) cone(pile.x, pile.z, pile.r, pile.h, gravelDark, gravel);
  for (const mound of berm) {
    const ring = octagon(mound.x, mound.z, mound.r, 3.4);
    slab(ring, 0, mound.h * .55, rockDark, rock, FINISH.dirt);
    slab(octagon(mound.x, mound.z, mound.r * .62, 2.2),
      mound.h * .55, mound.h, rock, rockPale, FINISH.dirt);
  }

  // Crusher house on bench 1 with hopper and warning stripe.
  box(crusher.x - 2.2, crusher.x + 2.2, crusher.z - 1.8, crusher.z + 1.8,
    crusher.base, crusher.base + 2.6, steel, steelDark);
  box(crusher.x - 1.4, crusher.x + 1.4, crusher.z - 1.1, crusher.z + 1.1,
    crusher.base + 2.6, crusher.base + 3.5, rust, '#bc7648');
  box(crusher.x - 2.2, crusher.x + 2.2, crusher.z + 1.8, crusher.z + 1.88,
    crusher.base + .5, crusher.base + .75, warning, warning);

  // Conveyor truss from crusher to the main stockpile: belt deck,
  // side rails and support legs down to yard/floor.
  const { from, to } = CONVEYOR;
  const dirX = to.x - from.x, dirZ = to.z - from.z;
  const length = Math.hypot(dirX, dirZ);
  const px = -dirZ / length, pz = dirX / length;
  const beltQuad = (half: number, lift: number, color: string) => quad(
    [from.x + px * half, from.y + lift, from.z + pz * half],
    [from.x - px * half, from.y + lift, from.z - pz * half],
    [to.x - px * half, to.y + lift, to.z - pz * half],
    [to.x + px * half, to.y + lift, to.z + pz * half], color);
  beltQuad(.55, 0, belt);
  beltQuad(.62, -.18, steelDark);
  for (const side of [-1, 1])
    quad([from.x + px * .62 * side, from.y - .18, from.z + pz * .62 * side],
      [from.x + px * .62 * side, from.y + .32, from.z + pz * .62 * side],
      [to.x + px * .62 * side, to.y + .32, to.z + pz * .62 * side],
      [to.x + px * .62 * side, to.y - .18, to.z + pz * .62 * side], steel);
  for (let t = .12; t < 1; t += .16) {
    const x = from.x + dirX * t, z = from.z + dirZ * t;
    const y = from.y + (to.y - from.y) * t;
    for (const side of [-1, 1])
      box(x + px * .8 * side - .09, x + px * .8 * side + .09,
        z + pz * .8 * side - .09, z + pz * .8 * side + .09, 0, y - .18, steelDark, steel);
    box(x - .7, x + .7, z - .12, z + .12, y - .3, y - .18, steelDark, steel);
  }
  // Discharge chute over the stockpile.
  box(to.x - .8, to.x + .8, to.z - .8, to.z + .8, to.y - .7, to.y + .25, rust, '#bc7648');

  // Site office container, weighbridge plate and fuel tank in yard.
  box(office.l, office.r, office.n, office.s, .02, office.h, container, '#8b978f');
  box(office.l - .2, office.r + .2, office.n - .2, office.s + .2,
    office.h, office.h + .18, steelDark, steel);
  box(office.l + .8, office.l + 2.6, office.s, office.s + .08, 1.35, 2.15,
    '#37505a', '#46626e', FINISH.windowLit);
  box(office.r - 1.4, office.r - .4, office.s, office.s + .08, .05, 2.05, steelDark, steel);
  box(933, 941, -37.5, -35, .02, .14, steel, '#7d8a90');
  slab(octagon(944, -41, 1.3, 1.3), .1, 1.6, rust, '#bc7648');

  // Wheel loader parked in the yard: body, cab, arms, bucket, wheels.
  box(loader.x - 1.3, loader.x + 1.3, loader.z - 2.2, loader.z + 1.2, .7, 1.9, warning, '#e4c04e');
  box(loader.x - 1, loader.x + 1, loader.z - 1.6, loader.z - .2, 1.9, 2.9, steelDark, steel);
  box(loader.x - .9, loader.x + .9, loader.z - 1.5, loader.z - .3, 2.05, 2.75,
    '#37505a', '#46626e', FINISH.windowDark);
  for (const side of [-1, 1]) {
    box(loader.x + side * 1.05 - .18, loader.x + side * 1.05 + .18,
      loader.z + 1.2, loader.z + 2.7, 1.1, 1.55, warning, '#e4c04e');
    for (const dz of [-1.7, 1.5])
      slab(octagon(loader.x + side * 1.35, loader.z + dz, .62, .62), 0, 1.24, tire, tire);
  }
  box(loader.x - 1.7, loader.x + 1.7, loader.z + 2.55, loader.z + 3.3, .12, .95, steelDark, steel);

  // Floodlight poles: yard and pit floor, lit heads at night.
  for (const [x, z] of [[943, -34], [856, -40]] as const) {
    box(x - .09, x + .09, z - .09, z + .09, 0, 6.2, steelDark, steel);
    box(x - .55, x + .55, z - .16, z + .16, 6.2, 6.55,
      '#f2e3b3', '#f7ecc4', FINISH.windowLit);
  }

  // Perimeter fence with a gate gap on the west side at the track.
  const gateRuns = fenceRuns;
  for (const { a, b } of gateRuns) {
    const runLength = Math.hypot(b.x - a.x, b.z - a.z);
    const count = Math.max(1, Math.round(runLength / 3.2));
    for (let i = 0; i <= count; i++) {
      const x = a.x + (b.x - a.x) * i / count, z = a.z + (b.z - a.z) * i / count;
      box(x - .05, x + .05, z - .05, z + .05, 0, 1.55, steelDark, steel);
    }
    for (const y of [.55, 1.32]) slab(footprint(a, b, .035), y, y + .07, steel, steelDark);
  }
  // Entrance sign beside the track at the country road.
  for (const dx of [-1.1, 1.1])
    box(sign.x + dx - .07, sign.x + dx + .07, sign.z - .07, sign.z + .07,
      0, 2.2, steelDark, steel);
  box(sign.x - 1.6, sign.x + 1.6, sign.z - .09, sign.z + .09,
    1.25, 2.25, '#eef0e8', '#f7f8f2');
  box(sign.x - 1.6, sign.x + 1.6, sign.z + .09, sign.z + .14,
    1.92, 2.25, rust, '#bc7648');
}
