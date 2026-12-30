import type { Vertex } from './building-art.ts';
import { ruralRoadCenter } from './east-island.ts';
import type { Bounds, Point } from './island.ts';
import type { SceneryPlacement } from './scenery.ts';
import { FINISH } from './surface-finish.ts';

/**
 * F127: Palm Ridge viewpoint hill on the open north pasture of the
 * second island, north of Heron Key Farm, east of the wind farm and
 * west of the prison. The parcel was plain grass; nothing accepted
 * was replaced, and the flat south-east plain stays free for the
 * F128 reservoir. Florida stays flat: a low wooded hill, 18 m over
 * grade, with an irregular polar contour (never a rectangle or a
 * raised terrace). One analytic height field drives the shell
 * geometry, collision, drive/exit support and surface
 * classification, so they agree like the F123 quarry field.
 *
 * A dirt switchback track spirals once around the hill: it leaves
 * the parking apron at the south foot, climbs the west (sunset)
 * face first, then north and east, and arrives at the summit
 * plateau from the south. The track bench is carved into the slope
 * by blending the profile height toward the track height near the
 * spiral centreline, so the grade stays drivable (max ~17%) and
 * the cross-slope on the bench is flat. The summit carries a
 * timber viewing deck with railing, benches facing west, a coin
 * telescope, an info board and a palm grove on the slopes.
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

export const PALM_RIDGE_CENTER = pt(812, -368);
const RX = 38, RZ = 46;
export const PALM_RIDGE_SUMMIT_Y = 18;
const PLATEAU_K = .28;

/** Irregular contour radius factor: lobes, never a rectangle. */
const rimWobble = (theta: number) => 1 + .08 * Math.sin(3 * theta + .7)
  + .05 * Math.sin(5 * theta + 2.9) + .035 * Math.sin(8 * theta + 5.1);
/** Point on the contour scaled by k (1 = foot, 0 = centre). */
export function palmRidgePolar(theta: number, k: number): Point {
  const wobble = rimWobble(theta);
  return pt(PALM_RIDGE_CENTER.x + Math.cos(theta) * RX * wobble * k,
    PALM_RIDGE_CENTER.z + Math.sin(theta) * RZ * wobble * k);
}
function polarOf(p: Point): { theta: number; k: number } {
  const dx = p.x - PALM_RIDGE_CENTER.x, dz = p.z - PALM_RIDGE_CENTER.z;
  const theta = Math.atan2(dz / RZ, dx / RX);
  const wobble = rimWobble(theta);
  const rx = Math.cos(theta) * RX * wobble, rz = Math.sin(theta) * RZ * wobble;
  const k = (dx * rx + dz * rz) / (rx * rx + rz * rz);
  return { theta, k };
}
const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
/** Uncarved hill profile: summit plateau, smooth flanks, foot at 0. */
const profileHeight = (k: number) => k <= PLATEAU_K ? PALM_RIDGE_SUMMIT_Y
  : PALM_RIDGE_SUMMIT_Y * smooth((1 - k) / (1 - PLATEAU_K));

/**
 * Spiral switchback: u runs 0 at the south foot (theta = pi/2)
 * through west, north and east back to the south summit approach.
 * The centreline contour scale falls 1 -> plateau over the turn,
 * and its height is the profile height there, so the bench is cut
 * and filled against the natural slope instead of floating.
 */
export function palmRidgeTrackAt(p: Point):
  { u: number; k: number; centreK: number; height: number } {
  const { theta, k } = polarOf(p);
  let u = (theta - Math.PI / 2) / (2 * Math.PI);
  u -= Math.floor(u);
  const centreK = 1 - (1 - PLATEAU_K) * u;
  return { u, k, centreK, height: profileHeight(centreK) };
}
/**
 * Nearest switchback bench candidate. The spiral seam on the south
 * ray stacks the foot bench (u=0) below the summit approach (u=1),
 * so the neighbouring turns count as candidates too.
 */
function trackBench(p: Point): { offset: number; height: number } {
  const track = palmRidgeTrackAt(p);
  let best = { offset: Math.abs(track.k - track.centreK), height: track.height };
  for (const centreK of [track.centreK - (1 - PLATEAU_K),
      track.centreK + (1 - PLATEAU_K)]) {
    if (centreK < PLATEAU_K - .01 || centreK > 1.01) continue;
    const offset = Math.abs(track.k - centreK);
    if (offset < best.offset)
      best = { offset, height: profileHeight(Math.min(1, centreK)) };
  }
  return best;
}
/** Analytic hill height at a point; 0 outside the foot contour. */
export function palmRidgeHeightAt(p: Point): number {
  const { k } = polarOf(p);
  if (k >= 1.08) return 0;
  const bench = trackBench(p);
  // Flat bench within .055 of the centreline, blending back to the
  // natural slope by .16 (about 6 m of cut/fill shoulder).
  const weight = 1 - smooth((bench.offset - .055) / .105);
  const height = profileHeight(k)
    + (bench.height - profileHeight(k)) * weight;
  // Bench fill at the foot tapers out past the contour instead of
  // ending in a small cliff where the shell meets flat ground.
  return k <= 1 ? height : height * smooth((1.08 - k) / .08);
}
export const insidePalmRidge = (p: Point): boolean => polarOf(p).k < 1.08;
/** True on the drivable dirt bench of the switchback track. */
export function onPalmRidgeTrack(p: Point): boolean {
  return polarOf(p).k < 1.02 && trackBench(p).offset < .075;
}
/** Centreline point at spiral parameter u (0 foot, 1 summit). */
export function palmRidgeTrackPoint(u: number): Point {
  return palmRidgePolar(Math.PI / 2 + u * 2 * Math.PI,
    1 - (1 - PLATEAU_K) * u);
}

// Access: dirt track north from the rural north road at x=841,
// east of the farm and the x=828 house, into the parking apron at
// the south foot. Apron, lot and track entrance share one gravel
// ground with no grass gap; the apron west end meets the spiral.
const roadZ = ruralRoadCenter(841, -1);
const accessTrack = footprint(pt(841, roadZ + 2), pt(841, -312), 2.4);
const parking = { l: 804, r: 854, n: -321, s: -305 };
const bays = [832, 835.6, 839.2, 842.8, 846.4, 850].map((x, i) =>
  ({ x, z: -317.6, w: 3.2, len: 6, accessible: i === 0 }));
const parkedCars = [
  { id: 'visitor-hatch', model: 'boxy-delivery-van-a3ceae', bay: 2, halfW: .88, halfL: 2.52 },
  { id: 'visitor-pickup', model: 'suburban-pickup-truck-d15ea2', bay: 4, halfW: .84, halfL: 2.35 },
] as const;
const sign = { x: 845.5, z: -300 };
// Picnic shelter on the west apron, clear of the track entrance.
const shelter = { x: 810, z: -311 };
const picnicTables = [pt(806.5, -308.5), pt(813.5, -308.5)] as const;

// Summit deck: timber octagon on the plateau, railing with a south
// gap where the track arrives, benches facing the west sunset.
const deck = { x: PALM_RIDGE_CENTER.x, z: PALM_RIDGE_CENTER.z, r: 8, y: PALM_RIDGE_SUMMIT_Y + .25 };
const deckPolygon = octagon(deck.x, deck.z, deck.r);
const railRuns: readonly { a: Point; b: Point }[] = deckPolygon
  .map((a, i) => ({ a, b: deckPolygon[(i + 1) % deckPolygon.length]! }))
  .filter(({ a, b }) => {
    // Drop the two south runs: the track arrives from the south.
    const midZ = (a.z + b.z) / 2;
    return midZ < deck.z + deck.r * .62;
  });
const benches = [
  { x: deck.x - 5.6, z: deck.z - 2.6, yaw: -Math.PI / 2 },
  { x: deck.x - 5.6, z: deck.z + 1.4, yaw: -Math.PI / 2 },
  { x: deck.x + 1.5, z: deck.z - 5.8, yaw: Math.PI },
] as const;
const telescope = pt(deck.x - 6.4, deck.z - .6);
const infoBoard = pt(deck.x + 4.6, deck.z + 4.4);
// Lamp posts: summit pair, three along the track, one at parking.
const lamps: readonly { at: Point; base: number }[] = [
  { at: pt(deck.x - 6.8, deck.z - 4.6), base: deck.y },
  { at: pt(deck.x + 6.8, deck.z + 3.4), base: deck.y },
  ...[.22, .5, .78].map(u => {
    const centre = palmRidgeTrackPoint(u);
    const theta = Math.PI / 2 + u * 2 * Math.PI;
    const at = palmRidgePolar(theta,
      1 - (1 - PLATEAU_K) * u + .11);
    void centre;
    return { at, base: palmRidgeHeightAt(at) };
  }),
  { at: pt(828, -307), base: 0 },
];
// Rocks scattered on the flanks, clear of the track bench.
const rocks = [
  { theta: 2.6, k: .62, r: 1.6, h: 1.1 }, { theta: 3.4, k: .8, r: 2.1, h: 1.4 },
  { theta: 4.4, k: .55, r: 1.4, h: .9 }, { theta: 5.6, k: .72, r: 1.9, h: 1.2 },
  { theta: .4, k: .66, r: 1.5, h: 1.0 }, { theta: 1.1, k: .85, r: 2.3, h: 1.5 },
].map(rock => ({ ...rock, at: palmRidgePolar(rock.theta, rock.k) }));

interface PalmRidgeSolid {
  readonly corners: readonly Point[];
  readonly height: number;
  readonly base?: number;
}
const wall = (l: number, r: number, n: number, s: number,
  height: number, base?: number): PalmRidgeSolid =>
  ({ corners: rect(l, r, n, s), height, ...(base === undefined ? {} : { base }) });
const solids: readonly PalmRidgeSolid[] = [
  // Summit deck top is walkable; railing segments are solid.
  { corners: deckPolygon, height: deck.y, base: PALM_RIDGE_SUMMIT_Y },
  ...railRuns.map(({ a, b }) =>
    ({ corners: footprint(a, b, .09), height: deck.y + 1.05, base: deck.y })),
  ...benches.map(bench => {
    const dx = Math.cos(bench.yaw), dz = -Math.sin(bench.yaw);
    return { corners: footprint(
      pt(bench.x - dx * .88, bench.z - dz * .88),
      pt(bench.x + dx * .88, bench.z + dz * .88), .34),
      height: deck.y + .92, base: deck.y };
  }),
  wall(telescope.x - .3, telescope.x + .3, telescope.z - .3, telescope.z + .3,
    deck.y + 1.35, deck.y),
  wall(infoBoard.x - .9, infoBoard.x + .9, infoBoard.z - .12, infoBoard.z + .12,
    deck.y + 1.5, deck.y),
  ...lamps.map(lamp => wall(lamp.at.x - .11, lamp.at.x + .11,
    lamp.at.z - .11, lamp.at.z + .11, lamp.base + 4.2, lamp.base)),
  // Picnic shelter posts and tables on the apron.
  ...[-2.6, 2.6].flatMap(dx => [-1.8, 1.8].map(dz =>
    wall(shelter.x + dx - .11, shelter.x + dx + .11,
      shelter.z + dz - .11, shelter.z + dz + .11, 2.6))),
  ...picnicTables.map(table =>
    wall(table.x - 1, table.x + 1, table.z - .55, table.z + .55, .78)),
  wall(sign.x - .14, sign.x + .14, sign.z - .14, sign.z + .14, 2.6),
  ...parkedCars.map(car => { const bay = bays[car.bay]!; return wall(
    bay.x - car.halfW, bay.x + car.halfW,
    bay.z - car.halfL, bay.z + car.halfL, 1.9); }),
  ...rocks.map(rock => ({
    corners: octagon(rock.at.x, rock.at.z, rock.r * .8),
    height: palmRidgeHeightAt(rock.at) + rock.h,
    base: palmRidgeHeightAt(rock.at) - .3,
  })),
];

export const PALM_RIDGE = {
  name: 'Palm Ridge',
  center: PALM_RIDGE_CENTER,
  summitY: PALM_RIDGE_SUMMIT_Y,
  deck, benches, telescope, infoBoard, lamps, rocks,
  parking, bays, sign, shelter,
  entrance: palmRidgeTrackPoint(0),
  summit: pt(deck.x, deck.z + 3),
  bounds: { min: pt(768, -418), max: pt(856, roadZ) } as Bounds,
  viewBounds: { min: pt(742, -448), max: pt(882, -238) } as Bounds,
  surfaces: [
    { polygon: accessTrack, shade: 'dirt' as const, y: .014 },
    // One gravel apron: parking lot, picnic ground and the spiral
    // track entrance at its west end, joined without a grass gap.
    { polygon: rect(parking.l, parking.r, parking.n, parking.s),
      shade: 'gravel' as const, y: .013 },
    // Apron tongue north to the spiral entrance at the south foot,
    // so lot and track meet on gravel/dirt with no grass strip.
    { polygon: rect(804, 826, -330, parking.n),
      shade: 'gravel' as const, y: .012 },
    // Bay paint at road-paint height (.054), above the gravel
    // render height, or the lines sink under the apron (F124).
    ...bays.flatMap(bay => [
      ...[-bay.w / 2, bay.w / 2].map(dx => ({
        polygon: rect(bay.x + dx - .09, bay.x + dx + .09,
          bay.z - bay.len / 2, bay.z + bay.len / 2),
        shade: 'line' as const, y: .054 })),
      { polygon: rect(bay.x - bay.w / 2, bay.x + bay.w / 2,
          bay.z - bay.len / 2, bay.z - bay.len / 2 + .18),
        shade: 'line' as const, y: .054 },
    ]),
    // Accessible bay: blue field, empty, nearest the west path to
    // the track entrance.
    { polygon: rect(bays[0]!.x - 1.5, bays[0]!.x + 1.5,
        bays[0]!.z - 2.9, bays[0]!.z + 2.9),
      shade: 'promenadeEdge' as const, y: .03 },
  ],
  solids,
  /** Inspect spawn on the apron, hill and track entrance ahead. */
  preview: pt(830, -307),
  previewSummit: pt(deck.x + 2, deck.z + 5),
} as const;

export const PALM_RIDGE_PLACEMENTS: readonly SceneryPlacement[] = [
  ...benches.map((bench, i) => ({
    id: `palm-ridge:bench-${i}`, model: 'park-bench-dc8b62' as const,
    yaw: bench.yaw, position: [bench.x, deck.y, bench.z] as const,
    scale: [1, 1, 1] as const,
    bounds: { min: { x: bench.x - 1, z: bench.z - 1 },
      max: { x: bench.x + 1, z: bench.z + 1 } },
  })),
  ...parkedCars.map(car => { const bay = bays[car.bay]!; return {
    id: `palm-ridge:${car.id}`, model: car.model,
    yaw: Math.PI, position: [bay.x, .027, bay.z] as const,
    scale: [.84, .84, .84] as const,
    bounds: { min: { x: bay.x - car.halfW - .12, z: bay.z - car.halfL - .12 },
      max: { x: bay.x + car.halfW + .12, z: bay.z + car.halfL + .12 } },
  }; }),
];

/**
 * Authored palm grove on the slopes and summit edge. Positions are
 * polar (theta, k) and stay clear of the track bench; vegetation.ts
 * turns them into plantings at the analytic ground height.
 */
export const PALM_RIDGE_PLANTINGS: readonly {
  readonly id: string;
  readonly model: 'palm-tree-a307da' | 'bush-8bb596' | 'tropical-fern-bush-c70147';
  readonly origin: Point;
  readonly height: number;
  readonly scale: number;
  readonly yaw: number;
}[] = [
  ...[
  // Summit edge palms frame the deck without blocking the west view.
  [5.9, .24, .8], [0.6, .22, .72], [4.9, .26, .66],
  // Slope grove, staggered heights down the flanks.
  [2.2, .5, .95], [2.9, .68, .85], [3.6, .45, .9], [4.1, .45, .8],
  [4.8, .9, .92], [5.5, .82, .78], [6.0, .78, .88], [.3, .78, .82],
  [.9, .52, .94], [1.5, .7, .8], [1.9, .62, .74], [3.1, .55, .7],
].map(([theta, k, scale], i) => {
  const origin = palmRidgePolar(theta!, k!);
  return { id: `palm-ridge:palm-${i}`, model: 'palm-tree-a307da' as const,
    origin, height: palmRidgeHeightAt(origin), scale: scale!,
    yaw: i * 2.399 };
}),
  ...[
  [2.5, .6], [3.9, .45], [5.2, .36], [.6, .9], [1.7, .6], [4.5, .88],
].map(([theta, k], i) => {
  const origin = palmRidgePolar(theta!, k!);
  return { id: `palm-ridge:bush-${i}`,
    model: (i % 2 ? 'tropical-fern-bush-c70147' : 'bush-8bb596') as
      'bush-8bb596' | 'tropical-fern-bush-c70147',
    origin, height: palmRidgeHeightAt(origin), scale: 1.3,
    yaw: i * 1.7 };
  }),
];

export function insidePalmRidgeSolid(p: Point, padding: number): boolean {
  const { min, max } = PALM_RIDGE.bounds;
  if (p.x < min.x - padding || p.x > max.x + padding
    || p.z < min.z - padding || p.z > max.z + padding) return false;
  // Summit deck and railing bases sit at deck height: standing on
  // the deck is not inside a building solid.
  return solids.some(s => (s.base ?? 0) < PALM_RIDGE_SUMMIT_Y
    && s.corners.every((a, i) => {
      const b = s.corners[(i + 1) % s.corners.length]!;
      return (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)
        >= -padding * Math.hypot(b.x - a.x, b.z - a.z);
    }));
}

/** Analytic drive support from the hill height field. Falls down
 * the flank are allowed; climbing a face is not, so a car at the
 * foot never teleports onto the summit. */
export function palmRidgeDriveSupport(p: Point, previous: number): number | null {
  if (!insidePalmRidge(p)) return null;
  const height = palmRidgeHeightAt(p);
  return height <= previous + 1.35 ? height : null;
}

/** Exit probes use the slope/track height the car occupies. */
export function palmRidgeUpperSupport(p: Point, current: number): number | null {
  if (!insidePalmRidge(p)) return null;
  const height = palmRidgeHeightAt(p);
  return Math.abs(height - current) < 1.6 ? height : null;
}

type Face = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number) => void;
type Collide = (a: Vertex, b: Vertex, c: Vertex) => void;

// 3x5 pixel glyphs for the entrance sign.
const GLYPHS: Record<string, readonly string[]> = {
  P: ['110', '101', '110', '100', '100'], A: ['111', '101', '111', '101', '101'],
  L: ['100', '100', '100', '100', '111'], M: ['101', '111', '111', '101', '101'],
  R: ['110', '101', '110', '101', '101'], I: ['111', '010', '010', '010', '111'],
  D: ['110', '101', '101', '101', '110'], G: ['111', '100', '101', '101', '111'],
  E: ['111', '100', '110', '100', '111'],
};

/** Hill shell, summit deck and site detail baked into the tile
 * mesh; the shell also emits collision. */
export function emitPalmRidge(emitFace: Face, collide?: Collide): void {
  const emit: Face = emitFace;
  const grass = '#86aa68', grassDark = '#73965a', grassPale = '#93b177',
    dirt = '#b99568', dirtDark = '#a37f52', gravel = '#b8ab90',
    timber = '#b98653', timberDark = '#8a6238', steel = '#6d7a80',
    steelDark = '#4c565a', rockGrey = '#9a958a', rockDark = '#7c766b';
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
    if (lo > .05)
      for (let i = 2; i < q.length; i++)
        emit(v(q[0]!, lo), v(q[i - 1]!, lo), v(q[i]!, lo), c);
  };
  const box = (l: number, r: number, n: number, s: number,
    lo: number, hi: number, c: string, top = c, finish?: number) =>
    slab(rect(l, r, n, s), lo, hi, c, top, finish);

  // Hill shell: polar grid over the height field. Track bench
  // faces read as dirt, the summit ring as worn gravel, flanks as
  // varied grass. Both windings emit like the quarry shell so the
  // slope reads from every camera side; collision matches.
  const SEGMENTS = 72, RINGS = 26;
  const vertexAt = (ring: number, i: number): Vertex => {
    const theta = i * 2 * Math.PI / SEGMENTS;
    const k = ring / RINGS * 1.08;
    const p = palmRidgePolar(theta, k);
    return [p.x, palmRidgeHeightAt(p), p.z];
  };
  for (let ring = 0; ring < RINGS; ring++) {
    for (let i = 0; i < SEGMENTS; i++) {
      const j = (i + 1) % SEGMENTS;
      const a = vertexAt(ring, i), b = vertexAt(ring, j);
      const c = vertexAt(ring + 1, j), d = vertexAt(ring + 1, i);
      const midK = (ring + .5) / RINGS * 1.08;
      const midTheta = (i + .5) * 2 * Math.PI / SEGMENTS;
      const mid = palmRidgePolar(midTheta, midK);
      const hash = Math.abs(Math.sin(i * 12.9898 + ring * 78.233)) % 1;
      let color = hash > .66 ? grassPale : hash > .33 ? grass : grassDark;
      let finish: number = FINISH.plain;
      if (onPalmRidgeTrack(mid)) {
        color = hash > .5 ? dirt : dirtDark;
        finish = FINISH.dirt;
      } else if (midK < .31) {
        color = hash > .82 ? gravel : grass;
        finish = hash > .82 ? FINISH.dirt : FINISH.plain;
      }
      quad(a, d, c, b, color, finish, true);
      quad(a, b, c, d, color, finish, true);
    }
  }

  // Summit deck: timber octagon, plank seams, railing posts/rails.
  slab(deckPolygon, PALM_RIDGE_SUMMIT_Y, deck.y, timberDark, timber, FINISH.timber);
  for (let x = deck.x - deck.r + 1.2; x < deck.x + deck.r - .6; x += 1.2) {
    const half = Math.sqrt(Math.max(0, deck.r * deck.r - (x - deck.x) ** 2)) * .92;
    box(x - .035, x + .035, deck.z - half, deck.z + half,
      deck.y, deck.y + .012, timberDark, timberDark, FINISH.timber);
  }
  for (const { a, b } of railRuns) {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const count = Math.max(1, Math.round(length / 1.6));
    for (let i = 0; i <= count; i++) {
      const x = a.x + (b.x - a.x) * i / count, z = a.z + (b.z - a.z) * i / count;
      box(x - .055, x + .055, z - .055, z + .055,
        deck.y, deck.y + 1.05, timberDark, timber, FINISH.timber);
    }
    for (const y of [.55, 1.0])
      slab(footprint(a, b, .045), deck.y + y, deck.y + y + .07,
        timber, timberDark, FINISH.timber);
  }
  // Compass rose inlay at the deck centre, north arrow included.
  slab(octagon(deck.x, deck.z, 2.3), deck.y, deck.y + .03, timberDark, timberDark, FINISH.timber);
  slab(octagon(deck.x, deck.z, 1.75), deck.y + .03, deck.y + .055, '#2e7f86', '#3b98a0');
  box(deck.x - .16, deck.x + .16, deck.z - 1.65, deck.z - .2,
    deck.y + .055, deck.y + .09, '#f4ecd8', '#f4ecd8');
  box(deck.x - 1.65, deck.x - .2, deck.z - .16, deck.z + .16,
    deck.y + .055, deck.y + .09, '#c23b2e', '#d04a3a');
  // Coin telescope on a pedestal, aimed west over the sunset.
  box(telescope.x - .22, telescope.x + .22, telescope.z - .22, telescope.z + .22,
    deck.y, deck.y + 1.05, steelDark, steel);
  box(telescope.x - .75, telescope.x + .25, telescope.z - .14, telescope.z + .14,
    deck.y + 1.08, deck.y + 1.34, steel, '#93a5ab');
  box(telescope.x - .85, telescope.x - .72, telescope.z - .17, telescope.z + .17,
    deck.y + 1.05, deck.y + 1.37, '#2e7f86', '#3b98a0');
  // Info board with a pale map panel.
  box(infoBoard.x - .95, infoBoard.x + .95, infoBoard.z - .09, infoBoard.z + .09,
    deck.y + .55, deck.y + 1.5, timberDark, timber, FINISH.timber);
  box(infoBoard.x - .8, infoBoard.x + .8, infoBoard.z + .09, infoBoard.z + .14,
    deck.y + .68, deck.y + 1.38, '#e8dfc8', '#f4ecd8');
  box(infoBoard.x - .6, infoBoard.x + .1, infoBoard.z + .14, infoBoard.z + .17,
    deck.y + .95, deck.y + 1.2, '#7fae62', '#93ba72');

  // Lamp posts with lit heads (summit, track, parking).
  for (const lamp of lamps) {
    box(lamp.at.x - .07, lamp.at.x + .07, lamp.at.z - .07, lamp.at.z + .07,
      lamp.base, lamp.base + 4.2, steelDark, steel);
    box(lamp.at.x - .42, lamp.at.x + .42, lamp.at.z - .13, lamp.at.z + .13,
      lamp.base + 4.2, lamp.base + 4.48, '#f2e3b3', '#f7ecc4', FINISH.windowLit);
  }
  // Rocks on the flanks.
  for (const rock of rocks) {
    const base = palmRidgeHeightAt(rock.at) - .3;
    slab(octagon(rock.at.x, rock.at.z, rock.r), base, base + rock.h * .6,
      rockDark, rockGrey, FINISH.dirt);
    slab(octagon(rock.at.x, rock.at.z, rock.r * .62), base + rock.h * .6,
      base + rock.h, rockGrey, '#aaa498', FINISH.dirt);
  }
  // Picnic shelter: posts, pitched roof, tables with benches.
  for (const dx of [-2.6, 2.6]) for (const dz of [-1.8, 1.8])
    box(shelter.x + dx - .09, shelter.x + dx + .09,
      shelter.z + dz - .09, shelter.z + dz + .09, 0, 2.6, timberDark, timber);
  for (const side of [-1, 1]) {
    const eave: Vertex[] = [
      [shelter.x - 3.3, 2.6, shelter.z + side * 2.5],
      [shelter.x + 3.3, 2.6, shelter.z + side * 2.5]];
    const ridge: Vertex[] = [
      [shelter.x - 3.3, 3.45, shelter.z], [shelter.x + 3.3, 3.45, shelter.z]];
    quad(eave[0]!, eave[1]!, ridge[1]!, ridge[0]!, '#7a5a44', FINISH.timber);
    quad(eave[1]!, eave[0]!, ridge[0]!, ridge[1]!, '#8a6a48', FINISH.timber);
  }
  for (const table of picnicTables) {
    box(table.x - 1, table.x + 1, table.z - .5, table.z + .5,
      .68, .78, timber, timber, FINISH.timber);
    for (const dz of [-.85, .85])
      box(table.x - 1, table.x + 1, table.z + dz - .16, table.z + dz + .16,
        .4, .48, timberDark, timber, FINISH.timber);
    for (const dx of [-.8, .8])
      box(table.x + dx - .08, table.x + dx + .08, table.z - .45, table.z + .45,
        0, .68, timberDark, timber);
  }
  // Entrance sign beside the access track, facing the road (south):
  // two posts and a board with PALM RIDGE pixel letters.
  for (const dx of [-1.7, 1.7])
    box(sign.x + dx - .09, sign.x + dx + .09, sign.z - .09, sign.z + .09,
      0, 2.6, timberDark, timber);
  box(sign.x - 2.2, sign.x + 2.2, sign.z - .1, sign.z + .1,
    1.55, 2.75, '#2e5d4f', '#39705e');
  const text = 'PALM RIDGE', cell = .1;
  const width = text.length * 4 * cell - cell;
  [...text].forEach((ch, i) => {
    const glyph = GLYPHS[ch]; if (!glyph) return;
    glyph.forEach((row, ry) => [...row].forEach((bit, rx) => {
      if (bit !== '1') return;
      const x = sign.x - width / 2 + (i * 4 + rx) * cell;
      box(x, x + cell * .92, sign.z + .1, sign.z + .17,
        2.62 - (ry + 1) * cell, 2.62 - ry * cell, '#f4ecd8', '#f4ecd8');
    }));
  });
}
