import { getTrafficLanePaths, ISLAND_PLACEMENT_GRID_SIZE } from '../world/island.ts';
import type { Point } from '../world/island.ts';

export interface LaneEdge {
  readonly id: string;
  readonly from: Point;
  readonly to: Point;
  readonly start: number;
  readonly end: number;
  readonly tile: string;
  readonly next: string | null;
}

type LanePath = ReturnType<typeof getTrafficLanePaths>[number];
export type TrafficLane = Readonly<Pick<LanePath, 'id' | 'kind'> & {
  length: number;
  edges: readonly LaneEdge[];
}>;
const cell = (value: number) => Math.floor(value / ISLAND_PLACEMENT_GRID_SIZE);
const pointAt = (a: Point, b: Point, t: number): Point =>
  t === 0 ? a : t === 1 ? b : { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };

function seams(a: Point, b: Point): number[] {
  const cuts = [0, 1];
  for (const axis of ['x', 'z'] as const) {
    const lo = Math.min(a[axis], b[axis]), hi = Math.max(a[axis], b[axis]);
    for (let k = cell(lo) + 1; k * ISLAND_PLACEMENT_GRID_SIZE < hi; k++) {
      const t = (k * ISLAND_PLACEMENT_GRID_SIZE - a[axis]) / (b[axis] - a[axis]);
      if (t > 1e-10 && t < 1 - 1e-10) cuts.push(t);
    }
  }
  return cuts.sort((u,v) => u - v).filter((value,i,all) => i === 0 || value - all[i-1]! > 1e-10);
}

export interface LaneCrossing {
  readonly position: Point;
  readonly a: Readonly<{ lane: string; edge: string; distance: number }>;
  readonly b: Readonly<{ lane: string; edge: string; distance: number }>;
}

function findCrossings(lanes: readonly TrafficLane[]): readonly LaneCrossing[] {
  type Segment = { lane: TrafficLane; edge: LaneEdge };
  const bins = new Map<string, Segment[]>();
  const result = new Map<string, LaneCrossing>();
  for (const lane of lanes) for (const edge of lane.edges) {
    const {from,to} = edge, rx = to.x-from.x, rz = to.z-from.z;
    // Index both sides of an endpoint that lies exactly on a tile seam.
    for (let z=cell(Math.min(from.z,to.z)-1e-8);z<=cell(Math.max(from.z,to.z)+1e-8);z++) {
      for (let x=cell(Math.min(from.x,to.x)-1e-8);x<=cell(Math.max(from.x,to.x)+1e-8);x++) {
        const key = `${x},${z}`, previous = bins.get(key) ?? [];
        for (const other of previous) {
          if (other.lane === lane || (lane.kind !== 'connector' && other.lane.kind !== 'connector')) continue;
          const part = other.edge, sx = part.to.x-part.from.x, sz = part.to.z-part.from.z;
          const den = rx*sz-rz*sx;
          if (Math.abs(den) < 1e-8) continue;
          const qx = part.from.x-from.x, qz = part.from.z-from.z;
          const t = (qx*sz-qz*sx)/den, u = (qx*rz-qz*rx)/den;
          if (t < -1e-8 || t > 1+1e-8 || u < -1e-8 || u > 1+1e-8) continue;
          const aDistance = edge.start+(edge.end-edge.start)*t, bDistance = part.start+(part.end-part.start)*u;
          const id = `${lane.id}/${aDistance.toFixed(5)};${other.lane.id}/${bDistance.toFixed(5)}`;
          if (!result.has(id)) result.set(id,Object.freeze({
            position:Object.freeze(pointAt(from,to,Math.max(0,Math.min(1,t)))),
            a:Object.freeze({lane:lane.id,edge:edge.id,distance:aDistance}),
            b:Object.freeze({lane:other.lane.id,edge:part.id,distance:bDistance}),
          }));
        }
        previous.push({lane,edge});
        bins.set(key,previous);
      }
    }
  }
  return Object.freeze([...result.values()]);
}

/** Stable edge IDs and identical shared vertices on both sides of world tile seams. */
export function createLaneGraph() {
  const lanes: TrafficLane[] = [];
  const byId = new Map<string, LaneEdge>();
  for (const path of getTrafficLanePaths()) {
    const lane = buildTrafficLane(path);
    for (const edge of lane.edges) byId.set(edge.id,edge);
    lanes.push(lane);
  }
  return Object.freeze({ lanes:Object.freeze(lanes), crossings:findCrossings(lanes), getEdge:(id: string) => byId.get(id) });
}

export function buildTrafficLane(path: LanePath): TrafficLane {
  const edges: Omit<LaneEdge, 'next'>[] = [];
  let length = 0;
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i-1]!, b = path.points[i]!, cuts = seams(a,b);
    let from = a;
    for (let j = 1; j < cuts.length; j++) {
      const to = Object.freeze(pointAt(a,b,cuts[j]!));
      const end = length + Math.hypot(to.x-from.x,to.z-from.z);
      if (end-length > 1e-8) {
        edges.push({ id: `${path.id}/${edges.length}`, from: Object.freeze(from), to, start: length, end,
          tile: `${cell((from.x+to.x)/2)},${cell((from.z+to.z)/2)}` });
        length = end;
      }
      from = to;
    }
  }
  const linked = edges.map((edge,i) => Object.freeze({ ...edge, next: edges[i+1]?.id ?? null }));
  return Object.freeze({ id:path.id, kind:path.kind, length, edges:Object.freeze(linked) });
}

export function sampleLane(lane: TrafficLane, distance: number) {
  const s = Math.min(lane.length, Math.max(0, distance));
  let lo = 0, hi = lane.edges.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (lane.edges[mid]!.end <= s) lo = mid + 1;
    else hi = mid;
  }
  const edge = lane.edges[lo]!, delta = edge.end - edge.start, t = (s - edge.start) / delta;
  return { ...pointAt(edge.from,edge.to,t), dx:(edge.to.x-edge.from.x)/delta, dz:(edge.to.z-edge.from.z)/delta, edge };
}
