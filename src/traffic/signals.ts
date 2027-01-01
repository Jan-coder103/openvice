import { sampleLane } from './lanes.ts';
import { gateStopOffset, JUNCTION_STOP_GAP } from './lane-controller.ts';
import type { createLaneGraph, TrafficLane } from './lanes.ts';
import type { TrafficPlan } from './junctions';
import { curbHeightAt, isVegetationFootprintClear, surfaceAt } from '../world/island.ts';
import { downtownSignalIds } from '../world/downtown.ts';
import type { Point, Bounds } from '../world/island';

export type SignalMovement = 'main' | 'side';
export type SignalColor = 'red' | 'amber' | 'green';
export const SIGNAL_JUNCTIONS = ['crossing:218/boulevard', 'crossing:301/boulevard', ...downtownSignalIds] as const;
export const signalMovement = (dx: number, dz: number): SignalMovement => Math.abs(dx) > Math.abs(dz) ? 'main' : 'side';
export interface SignalHead {
  readonly id: string; readonly junction: string; readonly movement: SignalMovement;
  readonly x: number; readonly z: number; readonly yaw: number;
  /** Support height of the pole base; original heads sit at .027. */
  readonly y?: number;
  /**
   * False when the pole already exists as authored placement art
   * (city road furniture): render only emissive bulbs/stop lines on
   * that same model, never a second pole.
   */
  readonly pole?: boolean;
  readonly stops: readonly { readonly x: number; readonly z: number; readonly yaw: number; readonly width: number; readonly y?: number }[];
}
export type SignalVisual = SignalHead & { readonly color: SignalColor };
const phases = [
  { movement: 'side', color: 'green', seconds: 8 },
  { movement: 'side', color: 'amber', seconds: 2 },
  { movement: 'side', color: 'red', seconds: 1 },
  { movement: 'main', color: 'green', seconds: 12 },
  { movement: 'main', color: 'amber', seconds: 2 },
  { movement: 'main', color: 'red', seconds: 1 },
] as const;

/** Fixed-step state only. All-red waits for existing reservations to clear. */
export function createSignalControl(ids: readonly string[] = SIGNAL_JUNCTIONS) {
  const clocks = new Map(ids.map(id => [id, { phase: 0, elapsed: 0 }]));
  function color(id: string, movement: SignalMovement): SignalColor {
    const clock = clocks.get(id);
    if (!clock) return 'green';
    const phase = phases[clock.phase]!;
    return phase.movement === movement ? phase.color : 'red';
  }
  return {
    step(dt: number, occupied: ReadonlySet<string>) {
      if (!Number.isFinite(dt) || dt < 0 || dt > .1) throw Error('Invalid signal step.');
      for (const [id, clock] of clocks) {
        clock.elapsed += dt;
        const phase = phases[clock.phase]!;
        if (phase.color === 'red' && occupied.has(id)) { clock.elapsed = Math.min(clock.elapsed, phase.seconds); continue; }
        if (clock.elapsed + 1e-9 >= phase.seconds) {
          clock.elapsed = Math.max(0, clock.elapsed - phase.seconds);
          clock.phase = (clock.phase + 1) % phases.length;
        }
      }
    },
    color,
    allows: (id: string, movement: SignalMovement) => color(id, movement) === 'green',
    snapshot: () => [...clocks].map(([id, clock]) => ({ id, ...clock,
      main: color(id, 'main'), side: color(id, 'side') })),
  };
}

/** Use actual gate stop positions; group adjacent lanes under one roadside head. */
export function createSignalHeads(graph: ReturnType<typeof createLaneGraph>, plans: ReadonlyMap<string, TrafficPlan>): readonly SignalHead[] {
  const result: SignalHead[] = [];
  for (const junction of SIGNAL_JUNCTIONS) {
    type Approach = { point: ReturnType<typeof sampleLane>; width: number };
    const approaches: Approach[] = [];
    const add = (lane: TrafficLane, progress: number) => {
      const point = sampleLane(lane, progress);
      if (approaches.some(a => Math.hypot(a.point.x-point.x,a.point.z-point.z) < .5)) return;
      approaches.push({ point, width: lane.kind === 'boulevard' ? 3 : 2.5 });
    };
    for (const plan of plans.values()) {
      const gate = plan.gates.find(g => g.id === junction);
      if (gate) add(plan.lane, gate.enter - gateStopOffset(2.1));
    }
    // Opposite cross-street heads also exist when that direction has no current AI trip.
    const prefix = junction.split('/')[0]!;
    for (const lane of graph.lanes.filter(l => l.id.startsWith(`${prefix}:`))) {
      const hits = graph.crossings.flatMap(c => {
        const on = c.a.lane === lane.id ? c.a : c.b.lane === lane.id ? c.b : null;
        const other = on === c.a ? c.b : c.a;
        return on && other.lane.startsWith('boulevard:') ? [on.distance] : [];
      });
      if (!hits.length) continue;
      const point = sampleLane(lane, Math.min(...hits) - 13);
      if (approaches.some(a => signalMovement(a.point.dx,a.point.dz) === 'side' && a.point.dx*point.dx+a.point.dz*point.dz > .8)) continue;
      add(lane, Math.min(...hits) - 13);
    }
    const groups = new Map<string, Approach[]>();
    for (const a of approaches) {
      const movement = signalMovement(a.point.dx,a.point.dz);
      const key = `${movement}:${Math.sign(movement === 'main' ? a.point.dx : a.point.dz)}`;
      const group = groups.get(key) ?? []; group.push(a); groups.set(key,group);
    }
    for (const [direction, group] of groups) {
      const outer = group.reduce((a,b) => {
        const {dx,dz} = a.point;
        return -dz*b.point.x+dx*b.point.z > -dz*a.point.x+dx*a.point.z ? b : a;
      }).point;
      let pole: Point | undefined;
      const downtown = downtownSignalIds.includes(junction);
      // Downtown poles sit by the outer edge of the wide sidewalk. Leave
      // its center clear and do not claim a reserved building parcel.
      const offsets= downtown
        ? (direction.startsWith('main') ? [7.05,6.85,6.65,6.45,6.25,6.05,5.85] : [5.15,4.95,4.75,4.55,4.35,4.15,3.95])
        : [2.4,3.2,4,5,6,7,8,9,10,12,14];
      for (const offset of offsets) {
        const point = { x: outer.x-outer.dz*offset, z: outer.z+outer.dx*offset };
        if(downtown && curbHeightAt(point)>0 && surfaceAt(point)==='concrete') { pole=point; break; }
        if (!downtown && surfaceAt(point) === 'grass' && isVegetationFootprintClear({
          min:{x:point.x-.35,z:point.z-.35},max:{x:point.x+.35,z:point.z+.35} })) { pole=point; break; }
      }
      if (!pole) throw Error(`No safe roadside signal placement: ${junction}/${direction}`);
      result.push({ id:`signal:${junction}/${direction}`, junction, movement:signalMovement(outer.dx,outer.dz),
        ...pole, yaw: Math.atan2(-outer.dx,-outer.dz),
        // Painted line from the same geometry as the real stop:
        // centre stop plus the offset back to entry minus gap.
        stops:group.map(({point,width}) => ({x:point.x+point.dx*(gateStopOffset(2.1)-JUNCTION_STOP_GAP),z:point.z+point.dz*(gateStopOffset(2.1)-JUNCTION_STOP_GAP),
          yaw:Math.atan2(point.dx,point.dz),width})) });
    }
  }
  return result;
}

export function signalIsRelevant(head: SignalHead, player: Point, view: Bounds) {
  return [head,...head.stops].some(p => Math.hypot(p.x-player.x,p.z-player.z) < 70 ||
    p.x >= view.min.x-12 && p.x <= view.max.x+12 && p.z >= view.min.z-12 && p.z <= view.max.z+12);
}
