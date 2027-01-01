import { createLaneGraph } from '../traffic/lanes.ts';
import { surfaceAt } from '../world/island.ts';
import type { Point, Bounds } from '../world/island.ts';

/**
 * F148 shared police routing over the WorldSource vehicle-lane
 * contract. Nodes sample every lane; links run along the lane, across
 * declared junction continuations (`next`) and across mid-lane
 * crossings the adapter reports. The original adapter feeds its
 * authored lanes + crossings and the asphalt filter, behaviour
 * identical to the pre-F148 graph; a city feeds its lane graph and
 * its support query. No original coordinate is consulted for a city.
 */
export type PoliceLane = {
  readonly id: string;
  readonly kind?: string;
  readonly points: readonly Point[];
  readonly next?: readonly string[];
};
export type PoliceRouteOptions = {
  /** Node is drivable road (original: asphalt surface). */
  readonly surfaceOk?: (point: Point) => boolean;
  /** Mid-lane crossing links between two lanes at arc distances. */
  readonly crossings?: readonly {
    readonly a: { readonly lane: string; readonly distance: number };
    readonly b: { readonly lane: string; readonly distance: number };
  }[];
};

type Node = {
  p: Point; next: number[]; laneId: string; kind: string;
  progress: number; crossing: boolean; dx: number; dz: number;
};
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const offscreen = (p: Point, v: Bounds, pad: number) =>
  p.x < v.min.x - pad || p.x > v.max.x + pad || p.z < v.min.z - pad || p.z > v.max.z + pad;
export const policeOffscreen = (p: Point, v: Bounds) => offscreen(p, v, 7);

function samplePoints(points: readonly Point[], s: number) {
  let remaining = s;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (remaining <= length || i === points.length - 1) {
      const t = length > 0 ? Math.max(0, Math.min(1, remaining / length)) : 0;
      return {
        x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
        dx: length > 0 ? (b.x - a.x) / length : 0,
        dz: length > 0 ? (b.z - a.z) / length : 1,
      };
    }
    remaining -= length;
  }
  const last = points.at(-1)!;
  return { x: last.x, z: last.z, dx: 0, dz: 1 };
}
function laneLength(points: readonly Point[]) {
  let total = 0;
  for (let i = 1; i < points.length; i++)
    total += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z);
  return total;
}

function build(lanes: readonly PoliceLane[], options: PoliceRouteOptions) {
  const surfaceOk = options.surfaceOk ?? (() => true);
  const nodes: Node[] = [];
  const byLane = new Map<string, number[]>();
  const crossNodes = new Map<number, number[]>();
  for (const lane of lanes) {
    const length = laneLength(lane.points);
    const samples: { s: number; cross?: number }[] = [];
    for (let s = 3; s < length - 2; s += 2.5) samples.push({ s });
    for (const [i, crossing] of (options.crossings ?? []).entries()) {
      const match = crossing.a.lane === lane.id ? crossing.a
        : crossing.b.lane === lane.id ? crossing.b : null;
      if (match) samples.push({ s: match.distance, cross: i });
    }
    samples.sort((a, b) => a.s - b.s);
    let previous: number | undefined;
    const mine: number[] = [];
    for (const { s, cross } of samples) {
      const p = samplePoints(lane.points, s);
      if (!surfaceOk(p)) { previous = undefined; continue; }
      const id = nodes.length;
      nodes.push({
        p: { x: p.x, z: p.z }, next: [], laneId: lane.id,
        kind: lane.kind ?? 'vehicle', progress: s,
        crossing: cross !== undefined, dx: p.dx, dz: p.dz,
      });
      mine.push(id);
      if (previous !== undefined && s - nodes[previous]!.progress < 4.2)
        nodes[previous]!.next.push(id);
      previous = id;
      if (cross !== undefined) {
        const others = crossNodes.get(cross) ?? [];
        for (const other of others) {
          nodes[other]!.next.push(id);
          nodes[id]!.next.push(other);
        }
        others.push(id);
        crossNodes.set(cross, others);
      }
    }
    byLane.set(lane.id, mine);
  }
  // Declared junction continuations: lane end node -> next lane start.
  for (const lane of lanes) {
    const mine = byLane.get(lane.id) ?? [];
    const end = mine.at(-1);
    if (end === undefined) continue;
    for (const nextId of lane.next ?? []) {
      const start = (byLane.get(nextId) ?? [])[0];
      if (start !== undefined && !nodes[end]!.next.includes(start))
        nodes[end]!.next.push(start);
    }
  }
  return nodes;
}

let originalGraph: Node[] | undefined;
function originalNodes() {
  if (originalGraph) return originalGraph;
  const { lanes, crossings } = createLaneGraph();
  return originalGraph = build(
    lanes.map(lane => ({
      id: lane.id, kind: lane.kind,
      points: lane.edges.flatMap((edge, i) =>
        i === 0 ? [edge.from, edge.to] : [edge.to]),
    })),
    { surfaceOk: point => surfaceAt(point) === 'asphalt', crossings });
}

/** Bounded lane routes. The unit never chooses a target based on a hidden avatar. */
export function createPoliceRoutes(
  lanes?: readonly PoliceLane[], options: PoliceRouteOptions = {},
) {
  const nodes = lanes ? build(lanes, options) : originalNodes();
  function find(from: number, target: Point) {
    const origin = nodes[from]?.p;
    if (!origin) return [];
    // Detour nodes on a ring sit farther from the origin than the
    // chord; bound by a multiple of it, not chord + margin.
    const radius = Math.min(230, Math.max(58, dist(origin, target) * 1.9 + 27));
    const queue = [from], costs = new Map([[from, 0]]), previous = new Map<number, number>();
    let best = from, score = dist(origin, target) * 3;
    for (let i = 0; queue.length && i < 1200; i++) {
      queue.sort((a, b) => (costs.get(b)! + .8 * dist(nodes[b]!.p, target))
        - (costs.get(a)! + .8 * dist(nodes[a]!.p, target)));
      const id = queue.pop()!, node = nodes[id]!, cost = costs.get(id)!;
      const d = dist(node.p, target), rank = d * 3 + cost * .30 + (node.crossing ? 5 : 0);
      if (rank < score) { score = rank; best = id; }
      if (d < 3 && !node.crossing) break;
      for (const to of node.next) {
        const next = nodes[to]!;
        if (dist(origin, next.p) > radius) continue;
        const value = cost + dist(node.p, next.p) + (node.laneId === next.laneId ? 0 : 3) + .01;
        // Cost may exceed the straight-line radius: a ring road's
        // legal path to the far side is far longer than the chord.
        if (value > radius * 3.2 || value >= (costs.get(to) ?? Infinity)) continue;
        costs.set(to, value); previous.set(to, id); queue.push(to);
      }
    }
    const route = [best];
    while (route[0] !== from) route.unshift(previous.get(route[0]!)!);
    return route;
  }
  function near(p: Point, yaw: number) {
    let best = -1, score = 10;
    for (const [id, n] of nodes.entries()) {
      const distance = dist(p, n.p);
      if (distance >= score || !n.next.length) continue;
      if (Math.sin(yaw) * n.dx + Math.cos(yaw) * n.dz < .45) continue;
      best = id; score = distance;
    }
    return best;
  }
  return {
    point: (id: number) => nodes[id]!.p,
    route: (p: Point, yaw: number, target: Point) => find(near(p, yaw), target),
    spawn(target: Point, player: Point, view: Bounds) {
      // Only consider local off-camera lane origins, facing the dispatch area.
      const options = nodes.flatMap((n, id) => {
        const d = dist(target, n.p);
        if (n.crossing || n.kind === 'connector' || d < 31 || d > 82
          || dist(player, n.p) > 94 || !offscreen(n.p, view, 8)
          || id % 3 !== 0 || !n.next.length) return [];
        if ((target.x - n.p.x) * n.dx + (target.z - n.p.z) * n.dz < 8) return [];
        return [{ id, d, yaw: Math.atan2(n.dx, n.dz) }];
      }).sort((a, b) => a.d - b.d).slice(0, 16);
      return options.flatMap(({ id, d, yaw }) => {
        const route = find(id, target);
        const end = nodes[route.at(-1) ?? id]!.p, gap = dist(end, target);
        return route.length > 3 && gap < Math.min(32, d * .67)
          ? [{ position: nodes[id]!.p, yaw, route, gap, d }] : [];
      }).sort((a, b) => (a.gap * 2 + a.d) - (b.gap * 2 + b.d)).slice(0, 3);
    },
    departure(p: Point, yaw: number) {
      const start = near(p, yaw);
      if (start < 0) return [];
      const route = [start];
      while (route.length < 34) {
        const n = nodes[route.at(-1)!]!;
        const next = n.next.find(id => nodes[id]!.laneId === n.laneId);
        if (next === undefined) break;
        route.push(next);
      }
      return route;
    },
  };
}
export type PoliceRoutes = ReturnType<typeof createPoliceRoutes>;
