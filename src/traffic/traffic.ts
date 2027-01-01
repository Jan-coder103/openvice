import { sampleLane } from './lanes.ts';
import { trafficVariant } from './fleet.ts';
import { cruiseSpeed, decideSpeed, gateStopOffset, projectProgress, steerCommand } from './lane-controller.ts';
export { TRAFFIC_NORMAL_DECEL, TRAFFIC_HARD_DECEL, TRAFFIC_DETECTION_DISTANCE } from './lane-controller.ts';
import type { TrafficLane } from './lanes.ts';
import type { Point, Bounds } from '../world/island.ts';

// Keep density bounded while allowing more than the original four local cars.
export const TRAFFIC_CAP = 10;
const AREA_SIZE = 80;
export type TrafficCandidate = {
  readonly lane: TrafficLane; readonly progress: number; readonly variant: number;
  readonly x: number; readonly z: number; readonly dx: number; readonly dz: number;
};
type Obstacle = Point & { readonly halfWidth: number; readonly halfLength: number;
  readonly yaw?: number; readonly y?: number; readonly halfHeight?: number };

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const inView = (p: Point, view: Bounds, pad: number) =>
  p.x >= view.min.x-pad && p.x <= view.max.x+pad && p.z >= view.min.z-pad && p.z <= view.max.z+pad;

export function createTrafficCandidates(lanes: readonly TrafficLane[]) {
  const bins = new Map<string, TrafficCandidate[]>();
  const band = (x: number) => Math.floor(x/AREA_SIZE);
  for (const [i,lane] of lanes.entries()) {
    // Mapped cross streets have no turning/priority policy until F037.
    if (lane.kind === 'connector') continue;
    for (let progress = 12 + (i*7)%17; progress < lane.length - 42; progress += 16) {
      const {x,z,dx,dz} = sampleLane(lane,progress);
      const key = `${band(x)},${band(z)}`;
      const items = bins.get(key) ?? [];
      // D-138/F148 shared fleet policy: service vehicles and cyclists
      // join the mix, more often downtown (x > 1000).
      const variant = trafficVariant(i*37+Math.floor(progress)*13, x > 1000,
        i+Math.floor(progress/16));
      items.push({lane,progress,x,z,dx,dz,variant});
      bins.set(key,items);
    }
  }
  return (player: Point, view: Bounds, limit: number, clear: (point: TrafficCandidate) => boolean, offset?: (point: TrafficCandidate) => number) => {
    const eligible: { point: TrafficCandidate; d: number }[] = [];
    for (let z = band(player.z-AREA_SIZE); z <= band(player.z+AREA_SIZE); z++) {
      for (let x = band(player.x-AREA_SIZE); x <= band(player.x+AREA_SIZE); x++) {
        for (const point of bins.get(`${x},${z}`) ?? []) {
          const d = distance(point,player);
          if (d < 34 || d > AREA_SIZE || inView(point,view,10) ||
            (player.x-point.x)*point.dx + (player.z-point.z)*point.dz < 8) continue;
          eligible.push({point,d:d+(offset?.(point) ?? 0)});
        }
      }
    }
    eligible.sort((a,b)=>a.d-b.d);
    const chosen: TrafficCandidate[] = [];
    for (const {point} of eligible) {
      if (chosen.some(other=>distance(point,other)<18) || !clear(point)) continue;
      chosen.push(point);
      if (chosen.length >= limit) break;
    }
    return chosen;
  };
}

export function isTrafficDistant(position: Point, rendered: Point, player: Point, view: Bounds, nearEnd: boolean) {
  return [position, rendered].every(p => distance(p,player) > (nearEnd ? 35 : 100) && !inView(p,view,16));
}

/**
 * Original-world adapter over the shared lane controller
 * (lane-controller.ts): lane geometry and the class speed limit are
 * data, every driving decision is the core's. Only the physics pose
 * moves an actor along the route.
 */
export function trafficCommand(lane: TrafficLane, progress: number,
  pose: Point & { readonly y?: number }, yaw: number,
  velocity: { readonly vx: number; readonly vz: number }, obstacles: readonly Obstacle[], dt: number,
  policy?: { readonly stop?: number | undefined; readonly slow?: boolean | undefined; readonly speedCap?: number | undefined; readonly frontClearance?: number | undefined; readonly variant?: number | undefined; readonly halfWidth?: number | undefined; readonly halfLength?: number | undefined; readonly halfHeight?: number | undefined }) {
  const center = sampleLane(lane,progress);
  const ahead = sampleLane(lane,progress+(policy?.slow ? 2 : 4));
  // Don't pull a collision-displaced vehicle across sidewalks or medians.
  if (distance(center,pose)>2.8) return {vx:0,vz:0,yawRate:0};
  const decision = decideSpeed({
    pose, dir: center,
    halfWidth: policy?.halfWidth ?? .82, halfLength: policy?.halfLength ?? 2.1,
    ...(policy?.halfHeight !== undefined
      ? { halfHeight: policy.halfHeight } : {}),
    // Actual centre path ahead, same swept-corridor obstacle
    // braking as the city adapter.
    pathAhead: [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36]
      .map(offset => sampleLane(lane, progress + offset)),
    cruise: Math.min(policy?.speedCap ?? Infinity,
      cruiseSpeed(lane.kind === 'boulevard' ? 11 : 7, policy?.variant ?? 0, !!policy?.slow)),
    progress,
    stops: [Math.min(lane.length-gateStopOffset(policy?.halfLength ?? 2.1), policy?.stop ?? Infinity)],
    obstacles, dt,
    actualSpeed: Math.max(0, velocity.vx*center.dx + velocity.vz*center.dz),
    ...(policy?.frontClearance !== undefined ? { frontClearance: policy.frontClearance } : {}),
  });
  return steerCommand({ pose, yaw, target: ahead, speed: decision.speed });
}

export function advanceTrafficProgress(lane: TrafficLane, progress: number, before: Point, after: Point) {
  return projectProgress(s => sampleLane(lane, s), progress, before, after, lane.length);
}
