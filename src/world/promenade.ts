import type { Vertex } from './building-art.ts';
import type { Bounds, Point } from './island.ts';

/** F092: a proper seafront promenade in two linked segments.
 *
 * The oceanfront segment runs along the inland edge of the beach from the
 * south beach pocket (F090) and fishing beach (F088) to the east cove,
 * with paved spurs up to the outer-south road. The harbor segment widens
 * the quay (F084) into a railed walk past the public pier and charter
 * landing, merging into the outer-north sidewalk. Existing sidewalks join
 * the two segments through town; residents walk both bands (the bands are
 * authored concrete in the pedestrian-walk list), lamps reuse the F078
 * knockdown street-light pool, and bollards plus the quay railing mark the
 * walking/driving boundary. No new render pass, light or shadow. */

export interface PromenadeBand {
  readonly id: 'oceanfront' | 'harbor';
  readonly lo: number;
  readonly hi: number;
  readonly halfWidth: number;
  readonly center: (x: number) => number;
  /** Water side sign in Z: +1 ocean (south), -1 harbor (north). */
  readonly waterSide: 1 | -1;
}
export interface PromenadeFurniture {
  readonly id: string;
  readonly kind: 'bench' | 'sign' | 'lamp';
  readonly position: Point;
  readonly yaw: number;
}
export interface PromenadeSolid {
  readonly corners: readonly Point[];
  readonly height: number;
}
interface Samplers {
  sampleIsland(x: number): { bay: number; ocean: number; beach: number };
  sampleLocalRoads(x: number): readonly number[];
}

const p = (x: number, z: number): Point => ({ x, z });
const boundsOf = (points: readonly Point[]): Bounds => ({
  min: p(Math.min(...points.map(q => q.x)), Math.min(...points.map(q => q.z))),
  max: p(Math.max(...points.map(q => q.x)), Math.max(...points.map(q => q.z))),
});
/** Oriented rectangle corners around a center, length along the tangent. */
function oriented(center: Point, tangent: Point, length: number, width: number): Point[] {
  const len = Math.hypot(tangent.x, tangent.z) || 1;
  const tx = tangent.x / len, tz = tangent.z / len;
  const nx = -tz, nz = tx;
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) =>
    p(center.x + tx * a! * length / 2 + nx * b! * width / 2,
      center.z + tz * a! * length / 2 + nz * b! * width / 2));
}

export function createPromenade({ sampleIsland, sampleLocalRoads }: Samplers) {
  const oceanCenter = (x: number) => {
    const s = sampleIsland(x);
    return s.ocean - s.beach - 2.2;
  };
  const harborCenter = (x: number) => sampleIsland(x).bay + 4.4;
  const bands: readonly PromenadeBand[] = [
    { id: 'oceanfront', lo: 254, hi: 342, halfWidth: 2.3, center: oceanCenter, waterSide: 1 },
    { id: 'harbor', lo: 292, hi: 328, halfWidth: 1.5, center: harborCenter, waterSide: -1 },
  ];
  const tangentAt = (band: PromenadeBand, x: number): Point =>
    p(2, band.center(x + 1) - band.center(x - 1));
  const at = (band: PromenadeBand, x: number, offset: number): Point =>
    p(x, band.center(x) + offset);
  /** Yaw facing the water from a band position. */
  const facingWater = (band: PromenadeBand, x: number): number => {
    const t = tangentAt(band, x);
    // Rotate the tangent toward the water side.
    const nx = -t.z * band.waterSide, nz = t.x * band.waterSide;
    return Math.atan2(nx, nz);
  };

  // Paved spurs from the oceanfront band up to the outer-south road,
  // threaded between the ocean-back and ocean-front plots.
  const spurs: readonly (readonly Point[])[] = [284, 310, 338].map(x => {
    const road = sampleLocalRoads(x)[3]!;
    const from = at(bands[0]!, x, -1.6);
    const to = p(x, road + 3.4);
    const mid = p(x + 1.2, (from.z + to.z) / 2);
    return [from, mid, to];
  });

  const furniture: PromenadeFurniture[] = [];
  const solids: PromenadeSolid[] = [];
  const planters: { center: Point; tangent: Point }[] = [];
  const bollards: Point[] = [];

  for (const band of bands) {
    const benchStep = band.id === 'oceanfront' ? 18 : 12;
    // Oceanfront benches sit on the inland edge facing the beach; on the
    // narrower quay they sit at the railing facing the harbor instead,
    // with planters on the opposite edge either way.
    const benchSide = band.id === 'harbor' ? band.waterSide : -band.waterSide;
    for (let x = band.lo + (band.id === 'oceanfront' ? 11 : 9); x < band.hi - 4; x += benchStep) {
      furniture.push({
        id: `promenade:${band.id}-bench-${Math.round(x)}`, kind: 'bench',
        position: at(band, x, benchSide * (band.halfWidth - .75)),
        yaw: facingWater(band, x),
      });
      const planterX = x + benchStep / 2;
      if (planterX < band.hi - 4) {
        const center = at(band, planterX, -benchSide * (band.halfWidth - .62));
        planters.push({ center, tangent: tangentAt(band, planterX) });
        solids.push({ corners: oriented(center, tangentAt(band, planterX), 2.3, .85), height: .62 });
      }
    }
    const lampStep = band.id === 'oceanfront' ? 20 : 18;
    for (let x = band.lo + 4; x < band.hi - 2; x += lampStep) {
      furniture.push({
        id: `promenade:${band.id}-lamp-${Math.round(x)}`, kind: 'lamp',
        position: at(band, x, benchSide * (band.halfWidth - .45)),
        yaw: facingWater(band, x),
      });
    }
    // Bollards close both band ends to vehicles while walkers pass freely.
    for (const x of [band.lo + .6, band.hi - .6]) {
      for (const offset of [-1.2, 0, 1.2]) bollards.push(at(band, x, offset));
    }
  }
  // Bollard pairs where the spurs meet the band and the road.
  for (const spur of spurs) {
    for (const end of [spur[0]!, spur.at(-1)!]) {
      bollards.push(p(end.x - 1.7, end.z), p(end.x + 1.7, end.z));
    }
  }
  for (const bollard of bollards) {
    solids.push({ corners: oriented(bollard, p(1, 0), .26, .26), height: .78 });
  }
  furniture.push(
    { id: 'promenade:sign-west', kind: 'sign', position: at(bands[0]!, 256, -1.6), yaw: facingWater(bands[0]!, 256) },
    { id: 'promenade:sign-east', kind: 'sign', position: at(bands[0]!, 340, -1.6), yaw: facingWater(bands[0]!, 340) },
    { id: 'promenade:sign-harbor', kind: 'sign', position: at(bands[1]!, 297, 1.0), yaw: facingWater(bands[1]!, 297) },
  );

  // Quay railing along the harbor water edge, with the public-pier gap
  // (dock x 310.5..316.5) left open; the dock keeps its own rails.
  const rails: (readonly [Point, Point])[] = [];
  for (let x = 292; x < 328; x += 2) {
    if (x + 2 > 310.5 && x < 316.5) continue;
    rails.push([p(x, sampleIsland(x).bay + .28), p(x + 2, sampleIsland(x + 2).bay + .28)]);
  }

  const bounds: Bounds[] = bands.map(band => boundsOf(
    Array.from({ length: Math.ceil((band.hi - band.lo) / 4) + 1 }, (_, i) => {
      const x = Math.min(band.hi, band.lo + i * 4);
      return [at(band, x, -band.halfWidth - 1), at(band, x, band.halfWidth + 1)];
    }).flat()));
  bounds.push(boundsOf(spurs.flat()));

  /** Planters, bollards and the quay railing as clipped island geometry. */
  function emitDetails(emit: (a: Vertex, b: Vertex, c: Vertex, color: string) => void): void {
    const box = (corners: readonly Point[], y1: number, y2: number, side: string, top: string) => {
      const lower = corners.map(q => [q.x, y1, q.z] as Vertex);
      const upper = corners.map(q => [q.x, y2, q.z] as Vertex);
      for (let i = 0; i < corners.length; i++) {
        const j = (i + 1) % corners.length;
        emit(lower[i]!, lower[j]!, upper[j]!, side);
        emit(lower[i]!, upper[j]!, upper[i]!, side);
      }
      for (let i = 2; i < corners.length; i++) emit(upper[0]!, upper[i]!, upper[i - 1]!, top);
    };
    for (const { center, tangent } of planters) {
      box(oriented(center, tangent, 2.3, .85), 0, .5, '#9a6a4e', '#7d5540');
      box(oriented(center, tangent, 2.05, .62), .5, .66, '#397456', '#5c9a5e');
    }
    for (const bollard of bollards) {
      box(oriented(bollard, p(1, 0), .26, .26), 0, .68, '#2e6f73', '#2e6f73');
      box(oriented(bollard, p(1, 0), .3, .3), .68, .78, '#f5ead1', '#f5ead1');
    }
    for (const [a, b] of rails) {
      const tangent = p(b.x - a.x, b.z - a.z);
      const mid = p((a.x + b.x) / 2, (a.z + b.z) / 2);
      const length = Math.hypot(tangent.x, tangent.z);
      box(oriented(mid, tangent, length, .09), .74, .86, '#653f2d', '#a46c45');
      box(oriented(mid, tangent, length, .07), .38, .46, '#653f2d', '#653f2d');
      box(oriented(a, tangent, .2, .2), -.1, .92, '#653f2d', '#a46c45');
    }
  }

  return { bands, spurs, furniture, solids, rails, bounds, emitDetails };
}
export type Promenade = ReturnType<typeof createPromenade>;
