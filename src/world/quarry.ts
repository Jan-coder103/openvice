import type { Vertex } from './building-art.ts';
import { ruralRoadCenter } from './east-island.ts';
import type { Bounds, Point } from './island.ts';
import { FINISH } from './surface-finish.ts';

/**
 * F123: Heron Pit Quarry on the open south plain of the second
 * island, south of the country road and clear of the rural houses.
 * Owner feedback 2026-12-25: the pit must be a real hole in the
 * ground with an organic, irregular outline, not a rectangle of
 * benches stacked above grade. The rim is a jittered polar contour;
 * island.ts cuts that contour out of the land visual and collider
 * (fan triangles, each convex), and this module emits the pit shell
 * below grade: three terraced benches at -2.4/-4.8 m and a pit
 * floor at -7.2 m, joined by a spiral haul road that descends one
 * bench per quadrant (west gate -> south -> east -> north floor).
 * One analytic height field drives the shell geometry, the vehicle
 * drive/exit support and surface classification, so they agree.
 * The groundwater lake sits on the pit floor (surface y=-7.0);
 * swimming there uses the lake's own surface height, not sea level.
 */
const pt = (x: number, z: number): Point => ({ x, z });
const rect = (l: number, r: number, n: number, s: number) =>
  [pt(l, n), pt(r, n), pt(r, s), pt(l, s)];
const blob = (cx: number, cz: number, rx: number, rz: number,
  phase: number): readonly Point[] =>
  Array.from({ length: 14 }, (_, i) => {
    const angle = i * Math.PI / 7;
    const wobble = 1 + .07 * Math.sin(3 * angle + phase)
      + .045 * Math.sin(5 * angle + phase * 2.7);
    return pt(cx + Math.cos(angle) * rx * wobble,
      cz + Math.sin(angle) * rz * wobble);
  });
const footprint = (a: Point, b: Point, w: number): readonly Point[] => {
  const scale = w / Math.hypot(b.x - a.x, b.z - a.z);
  const dx = -(b.z - a.z) * scale, dz = (b.x - a.x) * scale;
  return [pt(a.x + dx, a.z + dz), pt(a.x - dx, a.z - dz),
    pt(b.x - dx, b.z - dz), pt(b.x + dx, b.z + dz)];
};

export const QUARRY_CENTER = pt(888, -29);
const RX = 47, RZ = 36;
export const QUARRY_FLOOR_Y = -7.2;
const QUARRY_BED_Y = -8.15; // lake bed depression below the floor
export const QUARRY_LAKE_Y = -7.0;
/** Swim capsule centre in the pit lake (sea level uses +0.35). */
export const QUARRY_SWIM_CENTER_Y = QUARRY_LAKE_Y + .48;
const BENCH_DROP = 2.4;

/** Irregular rim radius factor: lobes, never a rectangle or ellipse. */
const rimWobble = (theta: number) => 1 + .09 * Math.sin(3 * theta + 1.3)
  + .06 * Math.sin(5 * theta + 4.0) + .04 * Math.sin(8 * theta + 2.1);
/** Point on the contour scaled by k (1 = rim, 0 = centre). */
export function quarryPolar(theta: number, k: number): Point {
  const wobble = rimWobble(theta);
  return pt(QUARRY_CENTER.x + Math.cos(theta) * RX * wobble * k,
    QUARRY_CENTER.z + Math.sin(theta) * RZ * wobble * k);
}
/** Inverse of quarryPolar: contour scale and angle of a point. */
function polarOf(p: Point): { theta: number; k: number } {
  const dx = p.x - QUARRY_CENTER.x, dz = p.z - QUARRY_CENTER.z;
  const theta = Math.atan2(dz / RZ, dx / RX);
  const wobble = rimWobble(theta);
  const rx = Math.cos(theta) * RX * wobble, rz = Math.sin(theta) * RZ * wobble;
  const k = (dx * rx + dz * rz) / (rx * rx + rz * rz);
  return { theta, k };
}

// Contour rings rim -> centre. Face bands drop one bench over a
// short inset; tread bands are the flat haul benches between them.
const RINGS = [
  { k: 1.0, y: 0 }, { k: .93, y: -BENCH_DROP }, { k: .80, y: -BENCH_DROP },
  { k: .73, y: -2 * BENCH_DROP }, { k: .60, y: -2 * BENCH_DROP },
  { k: .53, y: QUARRY_FLOOR_Y }, { k: .47, y: QUARRY_FLOOR_Y },
  { k: .40, y: QUARRY_FLOOR_Y }, { k: .28, y: QUARRY_BED_Y },
] as const;
const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
/**
 * Spiral haul road: each tread band descends one bench across its
 * quadrant, starting level with the band above it, so a car spirals
 * west gate (grade) -> south (bench 1) -> east (bench 2) -> north
 * floor without ever climbing a face. Angles decrease west -> south
 * -> east -> north; the north-west quadrant keeps flat benches and
 * the entry cut wall beside the gate.
 */
function ringHeight(ring: number, theta: number): number {
  const base = RINGS[ring]!.y;
  // Normalise to [-pi, pi]; quadrants measured from the west gate.
  let t = theta;
  while (t > Math.PI) t -= 2 * Math.PI;
  while (t < -Math.PI) t += 2 * Math.PI;
  const fromGate = Math.PI - t; // 0 at west, pi/2 south, pi east
  const quadrant = Math.PI / 2;
  if (ring === 1 || ring === 2) // bench 1 tread: grade -> -2.4
    return -BENCH_DROP * smooth(fromGate / quadrant);
  if (ring === 3 || ring === 4) // bench 2 tread: -2.4 -> -4.8
    return -BENCH_DROP - BENCH_DROP * smooth((fromGate - quadrant) / quadrant);
  if (ring >= 5) { // floor edge: -4.8 -> -7.2, centre is lake bed
    if (ring === 5 || ring === 6)
      return -2 * BENCH_DROP - BENCH_DROP * smooth((fromGate - 2 * quadrant) / quadrant);
    return ring === 7 ? QUARRY_FLOOR_Y : QUARRY_BED_Y;
  }
  return base;
}
/** Analytic pit height at a point; 0 at/above the rim. */
export function quarryHeightAt(p: Point): number {
  const { theta, k } = polarOf(p);
  if (k >= 1) return 0;
  for (let i = 0; i < RINGS.length - 1; i++) {
    const outer = RINGS[i]!, inner = RINGS[i + 1]!;
    if (k <= outer.k && k >= inner.k) {
      const f = (outer.k - k) / (outer.k - inner.k);
      return ringHeight(i, theta)
        + (ringHeight(i + 1, theta) - ringHeight(i, theta)) * f;
    }
  }
  return QUARRY_FLOOR_Y;
}
export const insideQuarryPit = (p: Point): boolean => polarOf(p).k < 1;

const SAMPLES = 48;
const rim: readonly Point[] = Array.from({ length: SAMPLES },
  (_, i) => quarryPolar(i * 2 * Math.PI / SAMPLES, 1));
/** Convex fan triangles partitioning the rim; island.ts cuts the
 * land visual/collider by these so the pit is a real hole. */
const cutTriangles: readonly (readonly Point[])[] = rim.map((a, i) =>
  [QUARRY_CENTER, a, rim[(i + 1) % SAMPLES]!]);

const lakeCenter = pt(890, -27);
const lake = blob(lakeCenter.x, lakeCenter.z, 11.5, 7.5, 1.1);
const sandRing = blob(lakeCenter.x, lakeCenter.z, 14.5, 10, 1.1);
const roadZ = ruralRoadCenter(838, 1);
// Curved access track from the country road to the west gate.
const gate = quarryPolar(Math.PI, 1.02);
const trackPoints: readonly Point[] = [
  pt(838, roadZ + 2), pt(839, -52), pt(843, -40), gate,
];
// Yard on the east apron outside the rim: office, loader, piles.
const officeAt = quarryPolar(.42, 1.2);
const office = { l: officeAt.x - 4, r: officeAt.x + 4,
  n: officeAt.z - 1.8, s: officeAt.z + 1.8, h: 2.6 };
const loaderAt = quarryPolar(.05, 1.13);
const loader = { x: loaderAt.x, z: loaderAt.z };
const piles = [
  { ...quarryPolar(-.28, 1.18), r: 5, h: 3.1 },
  { ...quarryPolar(.72, 1.18), r: 4, h: 2.4 },
  { ...quarryPolar(2.2, 1.18), r: 4.4, h: 2.6 },
  { ...quarryPolar(2.4, .5), r: 3.6, h: 2.1, base: -2 * BENCH_DROP },
] as const;
// Spoil mounds dumped along the south rim, irregular spacing.
const berm = [1.05, 1.35, 1.62, 1.9].map(theta => {
  const at = quarryPolar(theta, 1.13);
  return { x: at.x, z: at.z, r: 6.5, h: 1.25 };
});
// Crusher on bench 1 in the flat north-west quadrant.
const crusherAt = quarryPolar(-2.2, .865);
const crusher = { x: crusherAt.x, z: crusherAt.z, base: -BENCH_DROP };
// Conveyor climbs from the crusher over the north rim to the
// east stockpile; the moving rock load is dynamic art.
const pileTop = piles[0]!;
export const CONVEYOR = {
  from: { x: crusher.x + 2, y: crusher.base + 3.4, z: crusher.z },
  to: { x: pileTop.x, y: pileTop.h + 2.6, z: pileTop.z },
} as const;
// Fence follows an irregular contour outside the apron, with a
// gate gap where the track crosses at the west.
const fenceRing: readonly Point[] = Array.from({ length: SAMPLES },
  (_, i) => quarryPolar(i * 2 * Math.PI / SAMPLES, 1.26));
const fenceRuns = fenceRing.map((a, i) => ({ a, b: fenceRing[(i + 1) % SAMPLES]! }))
  .filter((_, i) => {
    const theta = i * 2 * Math.PI / SAMPLES;
    const fromWest = Math.abs(theta - Math.PI);
    return fromWest > .16;
  });
const sign = { x: 833.5, z: roadZ + 6 };

interface QuarrySolid {
  readonly corners: readonly Point[];
  readonly height: number;
  readonly base?: number;
}
const solids: readonly QuarrySolid[] = [
  ...piles.map(pile => ({
    corners: blob(pile.x, pile.z, pile.r * .82, pile.r * .82, pile.x),
    height: ('base' in pile ? pile.base : 0) + pile.h,
    ...('base' in pile ? { base: pile.base } : {}),
  })),
  ...berm.map(mound => ({
    corners: blob(mound.x, mound.z, mound.r, 3.4, mound.x), height: mound.h,
  })),
  { corners: rect(office.l, office.r, office.n, office.s), height: office.h },
  { corners: rect(crusher.x - 2.2, crusher.x + 2.2, crusher.z - 1.8, crusher.z + 1.8),
    height: crusher.base + 2.6, base: crusher.base },
  ...fenceRuns.map(({ a, b }) => ({ corners: footprint(a, b, .07), height: 1.5 })),
  { corners: rect(sign.x - .12, sign.x + .12, sign.z - .12, sign.z + .12), height: 2.2 },
  { corners: rect(loader.x - 1.6, loader.x + 1.6, loader.z - 2.6, loader.z + 2.6), height: 2.9 },
];

const boundsOf = (points: readonly Point[]): Bounds => ({
  min: pt(Math.min(...points.map(p => p.x)), Math.min(...points.map(p => p.z))),
  max: pt(Math.max(...points.map(p => p.x)), Math.max(...points.map(p => p.z))),
});

export const QUARRY = {
  name: 'Heron Pit Quarry',
  center: QUARRY_CENTER,
  rim,
  cutTriangles,
  lake,
  lakeCenter,
  lakeY: QUARRY_LAKE_Y,
  floorY: QUARRY_FLOOR_Y,
  benchDepths: [-BENCH_DROP, -2 * BENCH_DROP, QUARRY_FLOOR_Y] as const,
  piles,
  crusher,
  office: pt(officeAt.x, officeAt.z),
  yard: quarryPolar(.25, 1.15),
  gate,
  sign,
  bounds: boundsOf(fenceRing),
  trackBounds: { min: pt(830, roadZ), max: pt(852, -24) } as Bounds,
  surfaces: [
    // Curved access track from the country road to the west gate.
    ...trackPoints.slice(1).map((b, i) => ({
      polygon: footprint(trackPoints[i]!, b, 2.2),
      shade: 'dirt' as const, y: .014,
    })),
    // Organic gravel apron ring outside the rim (yard, piles, berm).
    ...rim.map((a, i) => ({
      polygon: [a, rim[(i + 1) % SAMPLES]!,
        quarryPolar((i + 1) * 2 * Math.PI / SAMPLES, 1.22),
        quarryPolar(i * 2 * Math.PI / SAMPLES, 1.22)],
      shade: 'gravel' as const, y: .013,
    })),
    // Sand shore ring on the pit floor (swim exit), then the lake.
    ...sandRing.map((outer, i) => ({
      polygon: [outer, sandRing[(i + 1) % sandRing.length]!,
        lake[(i + 1) % lake.length]!, lake[i]!],
      shade: 'beach' as const, y: QUARRY_FLOOR_Y - .15,
    })),
    { polygon: lake, shade: 'shallows' as const, y: QUARRY_LAKE_Y },
  ],
  solids,
  preview: quarryPolar(.25, 1.18),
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

/** Analytic drive support from the pit height field. Falls to a
 * lower bench/floor are allowed; climbing a face is not, so a car
 * at the floor never teleports onto a bench. */
export function quarryDriveSupport(p: Point, previous: number): number | null {
  if (!insideQuarryPit(p)) return null;
  const height = quarryHeightAt(p);
  return height <= previous + 1.35 ? height : null;
}

/** Exit probes use the bench/floor the car occupies, never grade. */
export function quarryUpperSupport(p: Point, current: number): number | null {
  if (!insideQuarryPit(p)) return null;
  const height = quarryHeightAt(p);
  return Math.abs(height - current) < .95 ? height : null;
}

type Face = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number) => void;
type Collide = (a: Vertex, b: Vertex, c: Vertex) => void;
type QuarryPrefabPart = 'quarry-crusher' | 'quarry-site-office' | 'quarry-wheel-loader' | 'quarry-sign';

/** Pit shell below grade plus crusher, conveyor, piles and yard
 * detail baked into the tile mesh; the shell also emits collision. */
export function emitQuarry(emitFace: Face, collide?: Collide, select?: QuarryPrefabPart): void {
  let part: QuarryPrefabPart | undefined;
  const emit: Face = select === undefined ? emitFace : (...face) => {
    if (part === select) emitFace(...face);
  };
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
    base: number, c: string, top: string) => {
    const ring = blob(x, z, radius, radius, x + z);
    const apex: Vertex = [x, base + height, z];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!, b = ring[(i + 1) % ring.length]!;
      emit([a.x, base, a.z], [b.x, base, b.z], apex,
        i % 2 ? c : top, FINISH.dirt);
    }
  };

  // Pit shell: contour rings rim -> floor, vertex heights from the
  // same field as drive support. Face bands get strata striping by
  // depth and angle; treads and floor read as worked gravel/dirt.
  const vertexAt = (ring: number, i: number): Vertex => {
    const theta = i * 2 * Math.PI / SAMPLES;
    const p = quarryPolar(theta, RINGS[ring]!.k);
    return [p.x, ringHeight(ring, theta), p.z];
  };
  const strata = [rockPale, rock, rockDark, '#6f6152'];
  for (let ring = 0; ring < RINGS.length - 1; ring++) {
    const faceBand = ring % 2 === 0;
    for (let i = 0; i < SAMPLES; i++) {
      const j = (i + 1) % SAMPLES;
      const a = vertexAt(ring, i), b = vertexAt(ring, j);
      const c = vertexAt(ring + 1, j), d = vertexAt(ring + 1, i);
      const depth = Math.floor(-(a[1] + c[1]) / 2 / 1.2);
      const hash = Math.abs(Math.sin(i * 12.9898 + ring * 78.233)) % 1;
      const color = faceBand
        ? strata[Math.min(strata.length - 1, Math.max(0, depth + (hash > .72 ? 1 : 0)))]!
        : hash > .5 ? gravel : gravelDark;
      // Winding: normal up/out of the pit (theta increases CCW in xz
      // with z south, so outer->inner->next reads upward).
      quad(a, d, c, b, color, FINISH.dirt, true);
      quad(a, b, c, d, color, FINISH.dirt, true);
    }
  }
  // Pit floor centre fan under/around the lake.
  const centre: Vertex = [QUARRY_CENTER.x, QUARRY_BED_Y, QUARRY_CENTER.z];
  const lastRing = RINGS.length - 1;
  for (let i = 0; i < SAMPLES; i++) {
    const a = vertexAt(lastRing, i), b = vertexAt(lastRing, (i + 1) % SAMPLES);
    const hash = Math.abs(Math.sin(i * 26.7)) % 1;
    const color = hash > .5 ? gravelDark : gravel;
    emit(centre, b, a, color, FINISH.dirt);
    emit(centre, a, b, color, FINISH.dirt);
    collide?.(centre, b, a); collide?.(centre, a, b);
  }
  // Safety berm ridges along bench outer edges, gaps on the spiral
  // road quadrants where the tread itself descends.
  for (const [ring, thetaLo, thetaHi] of [[1, -Math.PI, -Math.PI / 2],
    [3, Math.PI / 2, Math.PI], [5, 0, Math.PI / 2]] as const) {
    for (let i = 0; i < SAMPLES; i++) {
      const theta = i * 2 * Math.PI / SAMPLES;
      const t = theta > Math.PI ? theta - 2 * Math.PI : theta;
      if (t < thetaLo || t > thetaHi) continue;
      const a = quarryPolar(theta, RINGS[ring]!.k - .012);
      const b = quarryPolar(theta + 2 * Math.PI / SAMPLES, RINGS[ring]!.k - .012);
      const y = ringHeight(ring, theta);
      box(Math.min(a.x, b.x), Math.max(a.x, b.x),
        Math.min(a.z, b.z), Math.max(a.z, b.z), y, y + .32,
        gravelDark, gravel, FINISH.dirt);
    }
  }

  // Stockpiles and spoil mounds.
  for (const pile of piles)
    cone(pile.x, pile.z, pile.r, pile.h, 'base' in pile ? pile.base : 0,
      gravelDark, gravel);
  for (const mound of berm) {
    slab(blob(mound.x, mound.z, mound.r, 3.4, mound.x),
      0, mound.h * .55, rockDark, rock, FINISH.dirt);
    slab(blob(mound.x, mound.z, mound.r * .62, 2.2, mound.x),
      mound.h * .55, mound.h, rock, rockPale, FINISH.dirt);
  }

  part = 'quarry-crusher';
  // Crusher house on bench 1 with hopper and warning stripe.
  box(crusher.x - 2.2, crusher.x + 2.2, crusher.z - 1.8, crusher.z + 1.8,
    crusher.base, crusher.base + 2.6, steel, steelDark);
  box(crusher.x - 1.4, crusher.x + 1.4, crusher.z - 1.1, crusher.z + 1.1,
    crusher.base + 2.6, crusher.base + 3.5, rust, '#bc7648');
  box(crusher.x - 2.2, crusher.x + 2.2, crusher.z + 1.8, crusher.z + 1.88,
    crusher.base + .5, crusher.base + .75, warning, warning);

  part = undefined;
  // Conveyor truss from crusher over the rim to the stockpile:
  // belt deck, side rails and legs down to pit/apron ground.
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
  for (let t = .12; t < 1; t += .14) {
    const x = from.x + dirX * t, z = from.z + dirZ * t;
    const y = from.y + (to.y - from.y) * t;
    const ground = quarryHeightAt(pt(x, z));
    for (const side of [-1, 1])
      box(x + px * .8 * side - .09, x + px * .8 * side + .09,
        z + pz * .8 * side - .09, z + pz * .8 * side + .09,
        ground, y - .18, steelDark, steel);
    box(x - .7, x + .7, z - .12, z + .12, y - .3, y - .18, steelDark, steel);
  }
  box(to.x - .8, to.x + .8, to.z - .8, to.z + .8, to.y - .7, to.y + .25, rust, '#bc7648');

  part = 'quarry-site-office';
  // Site office container, weighbridge plate and fuel tank in yard.
  box(office.l, office.r, office.n, office.s, .02, office.h, container, '#8b978f');
  box(office.l - .2, office.r + .2, office.n - .2, office.s + .2,
    office.h, office.h + .18, steelDark, steel);
  box(office.l + .8, office.l + 2.6, office.s, office.s + .08, 1.35, 2.15,
    '#37505a', '#46626e', FINISH.windowLit);
  box(office.r - 1.4, office.r - .4, office.s, office.s + .08, .05, 2.05, steelDark, steel);
  part = undefined;
  const weigh = quarryPolar(.3, 1.14);
  box(weigh.x - 4, weigh.x + 4, weigh.z - 1.2, weigh.z + 1.2, .02, .14, steel, '#7d8a90');
  const tank = quarryPolar(.58, 1.18);
  slab(blob(tank.x, tank.z, 1.3, 1.3, 3), .1, 1.6, rust, '#bc7648');

  part = 'quarry-wheel-loader';
  // Wheel loader parked in the yard: body, cab, arms, bucket, wheels.
  box(loader.x - 1.3, loader.x + 1.3, loader.z - 2.2, loader.z + 1.2, .7, 1.9, warning, '#e4c04e');
  box(loader.x - 1, loader.x + 1, loader.z - 1.6, loader.z - .2, 1.9, 2.9, steelDark, steel);
  box(loader.x - .9, loader.x + .9, loader.z - 1.5, loader.z - .3, 2.05, 2.75,
    '#37505a', '#46626e', FINISH.windowDark);
  for (const side of [-1, 1]) {
    box(loader.x + side * 1.05 - .18, loader.x + side * 1.05 + .18,
      loader.z + 1.2, loader.z + 2.7, 1.1, 1.55, warning, '#e4c04e');
    for (const dz of [-1.7, 1.5])
      slab(blob(loader.x + side * 1.35, loader.z + dz, .62, .62, dz), 0, 1.24, tire, tire);
  }
  box(loader.x - 1.7, loader.x + 1.7, loader.z + 2.55, loader.z + 3.3, .12, .95, steelDark, steel);

  part = undefined;
  // Floodlight poles: east yard and pit floor, lit heads at night.
  for (const [at, base] of [[quarryPolar(-.05, 1.14), 0],
    [quarryPolar(2.6, .48), QUARRY_FLOOR_Y]] as const) {
    box(at.x - .09, at.x + .09, at.z - .09, at.z + .09, base, base + 6.2, steelDark, steel);
    box(at.x - .55, at.x + .55, at.z - .16, at.z + .16, base + 6.2, base + 6.55,
      '#f2e3b3', '#f7ecc4', FINISH.windowLit);
  }

  // Perimeter fence following the apron contour, gate gap west.
  for (const { a, b } of fenceRuns) {
    const runLength = Math.hypot(b.x - a.x, b.z - a.z);
    const count = Math.max(1, Math.round(runLength / 3.2));
    for (let i = 0; i <= count; i++) {
      const x = a.x + (b.x - a.x) * i / count, z = a.z + (b.z - a.z) * i / count;
      box(x - .05, x + .05, z - .05, z + .05, 0, 1.55, steelDark, steel);
    }
    for (const y of [.55, 1.32]) slab(footprint(a, b, .035), y, y + .07, steel, steelDark);
  }
  part = 'quarry-sign';
  // Entrance sign beside the track at the country road.
  for (const dx of [-1.1, 1.1])
    box(sign.x + dx - .07, sign.x + dx + .07, sign.z - .07, sign.z + .07,
      0, 2.2, steelDark, steel);
  box(sign.x - 1.6, sign.x + 1.6, sign.z - .09, sign.z + .09,
    1.25, 2.25, '#eef0e8', '#f7f8f2');
  box(sign.x - 1.6, sign.x + 1.6, sign.z + .09, sign.z + .14,
    1.92, 2.25, rust, '#bc7648');
}
