import { sampleLane } from './lanes.ts';
import type { TrafficLane } from './lanes.ts';
import type { Point, Bounds } from '../world/island.ts';

// Keep density bounded while allowing more than the original four local cars.
export const TRAFFIC_CAP = 10;
/** Planned stops and early obstacle braking; cut-ins may use the hard rate. */
export const TRAFFIC_NORMAL_DECEL = 3;
export const TRAFFIC_HARD_DECEL = 4.5;
export const TRAFFIC_DETECTION_DISTANCE = 34;
const AREA_SIZE = 80;
export type TrafficCandidate = {
  readonly lane: TrafficLane; readonly progress: number; readonly variant: number;
  readonly x: number; readonly z: number; readonly dx: number; readonly dz: number;
};
type Obstacle = Point & { readonly halfWidth: number; readonly halfLength: number };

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
      // D-138: service vehicles and cyclists join the mix, more often
      // downtown (x > 1000) where the city should feel fuller.
      const roll = (i*37+Math.floor(progress)*13)%100;
      const downtown = x > 1000;
      const variant = roll < (downtown ? 12 : 5) ? 4
        : roll < (downtown ? 20 : 9) ? 3
        : roll < (downtown ? 26 : 12) ? 5
        : roll < (downtown ? 32 : 16) ? 6
        : (i+Math.floor(progress/16))%3;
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

const clamp = (x: number, lo: number, hi: number) => Math.min(hi,Math.max(lo,x));
const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));

/** Closed-loop lane following. Only the physics pose moves an actor along the route. */
export function trafficCommand(lane: TrafficLane, progress: number, pose: Point, yaw: number,
  velocity: { readonly vx: number; readonly vz: number }, obstacles: readonly Obstacle[], dt: number,
  policy?: { readonly stop?: number | undefined; readonly slow?: boolean | undefined; readonly speedCap?: number | undefined; readonly frontClearance?: number | undefined }) {
  const center = sampleLane(lane,progress);
  const ahead = sampleLane(lane,progress+(policy?.slow ? 2 : 4));
  const nx = ahead.x-pose.x, nz = ahead.z-pose.z;
  const length = Math.hypot(nx,nz);
  // Don't pull a collision-displaced vehicle across sidewalks or medians.
  if (length < .05 || distance(center,pose)>2.8) return {vx:0,vz:0,yawRate:0};
  const dx = nx/length, dz = nz/length;
  const remaining = Math.max(0,Math.min(lane.length-3.4,policy?.stop??Infinity)-progress);
  // Exact one-step profile: braking at the normal rate from this speed
  // lands on the same profile next step, so planned stops never pulse hard.
  const profile = (distance: number) => Math.sqrt((TRAFFIC_NORMAL_DECEL*dt)**2 +
    2*TRAFFIC_NORMAL_DECEL*Math.max(0,distance)) - TRAFFIC_NORMAL_DECEL*dt;
  let speed = Math.min(policy?.speedCap ?? (policy?.slow ? 4.5 : lane.kind === 'boulevard' ? 11 : 7),
    profile(remaining));
  for (const obstacle of obstacles) {
    const x = obstacle.x-pose.x, z = obstacle.z-pose.z;
    const longitudinal = x*center.dx+z*center.dz, lateral = Math.abs(x*center.dz-z*center.dx);
    if (lateral > 1.12+obstacle.halfWidth || longitudinal < 0 || longitudinal > TRAFFIC_DETECTION_DISTANCE) continue;
    const gap = longitudinal-obstacle.halfLength-(policy?.frontClearance??3.5);
    speed = Math.min(speed,profile(gap));
  }
  const actual = Math.max(0,velocity.vx*dx+velocity.vz*dz);
  // Never command an instant stop: following the normal profile needs only
  // the normal rate, while a target far below the actual speed (a cut-in or
  // a late obstacle) may brake hard, still at a finite rate.
  const decel = actual-speed > TRAFFIC_NORMAL_DECEL*dt+.02
    ? TRAFFIC_HARD_DECEL : TRAFFIC_NORMAL_DECEL;
  const scaled = clamp(speed,Math.max(0,actual-decel*dt),actual+3*dt);
  const angle = wrap(Math.atan2(dx,dz)-yaw);
  return {vx:dx*scaled,vz:dz*scaled,yawRate: clamp(angle*4,-1.7,1.7)};
}

export function advanceTrafficProgress(lane: TrafficLane, progress: number, before: Point, after: Point) {
  const tangent = sampleLane(lane,progress);
  const step = (after.x-before.x)*tangent.dx+(after.z-before.z)*tangent.dz;
  // Correct lateral/longitudinal drift gently using the actual local contact path.
  const projected = clamp(progress+step,0,lane.length);
  const next = sampleLane(lane,projected);
  return clamp(projected+clamp((after.x-next.x)*next.dx+(after.z-next.z)*next.dz,-.035,.035),0,lane.length);
}
