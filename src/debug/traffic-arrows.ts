import { createNavigationGraph } from '../traffic/navigation.ts';
import { sampleLane } from '../traffic/lanes.ts';
import type { TrafficLane } from '../traffic/lanes.ts';
import type { RoadNetwork } from '../editor/roads.ts';
import { laneAt, outgoingTrafficLanes } from '../editor/roads.ts';
import type { Point } from '../world/island.ts';

export type ArrowPath = { readonly kind: 'lane' | 'turn' | 'around'; readonly points: readonly Point[] };

function lanePoints(lane: TrafficLane, lo = 0, hi = lane.length): Point[] {
  return [sampleLane(lane, lo), ...lane.edges.filter(e => e.end > lo + 1e-6 && e.end < hi - 1e-6).map(e => e.to), sampleLane(lane, hi)];
}

/** Read only the same filtered decisions used by ordinary authored traffic. */
export function authoredArrowPaths(lanes: readonly TrafficLane[], graph: ReturnType<typeof createNavigationGraph>): ArrowPath[] {
  const paths: ArrowPath[] = lanes.map(lane => ({ kind: 'lane', points: lanePoints(lane) }));
  for (const lane of lanes) for (const decision of graph.decisions(lane.id)) for (const link of decision.links) {
    paths.push({ kind: link.continuation!.direction === 'around' ? 'around' : 'turn',
      points: lanePoints(link.lane, link.turn!.start, link.turn!.end) });
  }
  return paths;
}

/** Custom traffic interpolates these exact endpoint-to-endpoint connections. */
export function customArrowPaths(network: RoadNetwork): ArrowPath[] {
  const paths: ArrowPath[] = network.lanes.map(lane => ({ kind: 'lane', points: lane.points }));
  for (const lane of network.lanes) for (const next of outgoingTrafficLanes(network, lane)) {
    paths.push({ kind: next.to === lane.from ? 'around' : 'turn', points: [laneAt(lane, lane.length), laneAt(next, 0)] });
  }
  return paths;
}

// A single unlit triangle mesh, with metre-scale arrowheads at regular
// distances rather than one per densely sampled Bézier/streaming edge.
export function buildArrowGeometry(paths: readonly ArrowPath[], heightAt: (p: Point) => number | null) {
  const positions: number[] = [], colors: number[] = [];
  // Linear RGB, bright cyan lanes / amber junction links / pink turnarounds.
  const palette = { lane: [.018, .78, 1], turn: [1, .53, .035], around: [1, .10, .48] } as const;
  const triangle = (a: Point, b: Point, c: Point, kind: ArrowPath['kind']) => {
    const heights = [a, b, c].map(heightAt);
    if (heights.some(y => y === null || !Number.isFinite(y))) return;
    for (const [i, p] of [a, b, c].entries()) {
      positions.push(p.x, heights[i]! + (kind === 'lane' ? .13 : .21), p.z);
      colors.push(...palette[kind]);
    }
  };
  const shift = (p: Point, dx: number, dz: number, across: number, forward = 0): Point =>
    ({ x: p.x + dz * across + dx * forward, z: p.z - dx * across + dz * forward });
  for (const { kind, points } of paths) {
    const length = points.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - points[i]!.x, p.z - points[i]!.z), 0);
    if (length < .02) continue;
    const spacing = kind === 'lane' ? 8 : 4;
    const arrows = Math.max(1, Math.floor(length / spacing));
    const step = length / arrows;
    let at = step / 2, travelled = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i-1]!, b = points[i]!, l = Math.hypot(b.x-a.x,b.z-a.z);
      if (l < 1e-8) continue;
      const dx = (b.x-a.x)/l, dz = (b.z-a.z)/l, w = kind === 'lane' ? .075 : .095;
      triangle(shift(a,dx,dz,-w),shift(a,dx,dz,w),shift(b,dx,dz,-w),kind);
      triangle(shift(b,dx,dz,-w),shift(a,dx,dz,w),shift(b,dx,dz,w),kind);
      while (at <= travelled + l && at < length) {
        const p = shift(a,dx,dz,0,at-travelled), size = Math.min(kind === 'lane' ? .68 : .53,step*.42);
        triangle(shift(p,dx,dz,0,size),shift(p,dx,dz,-size*.58,-size*.55),shift(p,dx,dz,size*.58,-size*.55),kind);
        at += step;
      }
      travelled += l;
    }
  }
  return { positions: Float32Array.from(positions), colors: Float32Array.from(colors) };
}
