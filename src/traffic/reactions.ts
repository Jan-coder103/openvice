import type { Point } from '../world/island.ts';
import { buildTrafficLane, sampleLane } from './lanes.ts';
import type { TrafficLane } from './lanes.ts';
import { TRAFFIC_NORMAL_DECEL, TRAFFIC_HARD_DECEL } from './traffic.ts';

export const BYPASS_WAIT = 5;
export const REJOIN_DISTANCE = 2.8;
export const MANEUVER_RETRY = 1.5;
type Direction = Point & { readonly dx: number; readonly dz: number };
export type ReactionLane = Readonly<{ length: number; at(metres: number): Direction }>;
export type ReactionObstacle = Point & {
  readonly halfWidth: number; readonly halfLength: number; readonly honk?: boolean;
  readonly vx?: number; readonly vz?: number;
};
export type ReactionSegment = Readonly<{ lane: TrafficLane; reverse: boolean }>;
export type ReactionPath = Readonly<{ segments: readonly ReactionSegment[]; returnAt: number }>;
type Clearance = (point: Point, yaw: number) => boolean;
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const wrap=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v));
export const pointGap=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);

export function reactionLane(lane: TrafficLane): ReactionLane {
  return { length:lane.length,at:s=>sampleLane(lane,s) };
}

/** The front blocker only: queued vehicles must not try to pass each other
 * merely because a player is standing farther ahead. */
export function frontPlayerBlocker(pose: Point, line: Direction, obstacles: readonly ReactionObstacle[]) {
  let nearest: ReactionObstacle | undefined, nearestGap = Infinity;
  for(const obstacle of obstacles) {
    const x=obstacle.x-pose.x,z=obstacle.z-pose.z;
    const ahead=x*line.dx+z*line.dz, lateral=Math.abs(x*line.dz-z*line.dx);
    if(ahead<0 || ahead>14 || lateral>1.12+obstacle.halfWidth)continue;
    const gap=ahead-obstacle.halfLength;
    if(gap<nearestGap){nearestGap=gap;nearest=obstacle;}
  }
  return nearest?.honk && nearestGap<4.7 ? nearest : undefined;
}

function segment(points: readonly Point[], reverse = false): ReactionSegment {
  return { lane:buildTrafficLane({id:'local-maneuver',kind:'local',points}), reverse };
}
const smooth = (t:number) => {const x=clamp(t,0,1);return x*x*(3-2*x);};

/** The planner checks the entire route before committing; the driver also
 * checks the immediate sweep during execution. Moving traffic is projected
 * conservatively in the candidate corridor, including oncoming traffic. */
export function pathClear(path: ReactionPath, clear: Clearance,
  moving: readonly ReactionObstacle[] = [], halfWidth=1, halfLength=2.2, allowTouchStart=false): boolean {
  let elapsed=0;
  for(const s of path.segments) {
    const speed=s.reverse?1.3:2.6;
    for(let d=0;d<=s.lane.length+.001;d+=.25) {
      const p=sampleLane(s.lane,Math.min(d,s.lane.length)), sign=s.reverse?-1:1;
      const yaw=Math.atan2(p.dx*sign,p.dz*sign);
      // The first sample is the actual stopped car, which may be
      // touching the blocker after a collision. Every subsequent point
      // must have real clearance. The body is never repositioned.
      if(!allowTouchStart || d>0 || elapsed>0) {
        if(!clear(p,yaw))return false;
        for(const other of moving) {
          if(Math.hypot(other.vx??0,other.vz??0)<.4)continue;
          // Swept moving obstacle against an expanded oriented box at
          // this sample. A few seconds of uncertainty on both sides
          // makes blind overtaking unattractive.
          const t=elapsed+d/speed;
          const vx=other.vx??0,vz=other.vz??0;
          const localX=(other.x-p.x)*p.dz-(other.z-p.z)*p.dx;
          const localZ=(other.x-p.x)*p.dx+(other.z-p.z)*p.dz;
          const speedX=vx*p.dz-vz*p.dx,speedZ=vx*p.dx+vz*p.dz;
          let lo=Math.max(0,t-3),hi=t+3;
          const bounds=[ [localX,speedX,halfWidth+other.halfWidth+.35], [localZ,speedZ,halfLength+other.halfLength+.5] ];
          for(const [v,rate,r] of bounds) {
            if(Math.abs(rate!)<.001){if(Math.abs(v!)>r!){lo=Infinity;break;}continue;}
            const a=(-r!-v!)/rate!,b=(r!-v!)/rate!;
            lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
          }
          if(lo<=hi)return false;
        }
      }
    }
    const last=sampleLane(s.lane,s.lane.length);
    if(!clear(last,Math.atan2(last.dx*(s.reverse?-1:1),last.dz*(s.reverse?-1:1))))return false;
    elapsed+=s.lane.length/speed;
  }
  return true;
}

/** Pass on a clear piece of the same road, then rejoin the original
 * cursor. A short reverse is considered only when it creates a real,
 * clear gap. All corners/loaded tiles/gates are checked by the adapter. */
export function planBypass(lane: ReactionLane, progress: number, pose: Point,
  blocker: ReactionObstacle, halfWidth: number, halfLength: number,
  clear: Clearance, rangeClear: (lo: number, hi: number) => boolean,
  moving: readonly ReactionObstacle[] = [], attempt?: number): ReactionPath | undefined {
  const line=lane.at(progress);
  const ahead=(blocker.x-pose.x)*line.dx+(blocker.z-pose.z)*line.dz;
  if(ahead<0 || ahead>14)return undefined;
  const forwardRoom=ahead-blocker.halfLength-halfLength;
  const needed=clamp(8.5-forwardRoom,0,8);
  const endShift=progress+ahead+blocker.halfLength+halfLength+2;
  const finish=endShift+8;
  if(finish>lane.length-4)return undefined;
  const choices=[...new Set([needed,Math.min(8,needed+1.5),0])]
    .flatMap(back=>[3.1,-3.1,3.8,-3.8,4.5,-4.5].map(offset=>({back,offset})));
  // A live driver checks at most two alternatives per retry. Tests and
  // offline callers can ask for the full deterministic search.
  const startChoice=attempt===undefined?0:(attempt*2)%choices.length;
  const checks=attempt===undefined?choices:choices.slice(startChoice,startChoice+2);
  for(const {back,offset} of checks){
    const start=progress-back;
    if(start<1 || !rangeClear(start,finish))continue;
    const parts: ReactionSegment[]=[];
    const initial=back>.3?lane.at(start):pose;
    if(back>.3){
      const reversePoints:Point[]=[pose];
      const steps=Math.ceil(back/.45);
      for(let i=1;i<=steps;i++)reversePoints.push(lane.at(progress-back*i/steps));
      parts.push(segment(reversePoints,true));
    }
    const points:Point[]=[initial];
    const steps=Math.ceil((finish-start)/.45);
    for(let i=1;i<=steps;i++){
      const at=start+(finish-start)*i/steps, p=lane.at(at);
      const lateral=offset*smooth((at-start)/8)*smooth((finish-at)/8);
      points.push({x:p.x+p.dz*lateral,z:p.z-p.dx*lateral});
    }
    parts.push(segment(points));
    const path={segments:parts,returnAt:finish};
    if(pathClear(path,clear,moving,halfWidth,halfLength))return path;
  }
  return undefined;
}

/** Nearest clear entry on a lane: line to an approach point, then tangent
 * join. The adapter rejects water, solids, unavailable tiles and gates. */
export function planRejoin(pose: Point, lane: ReactionLane, at: number,
  clear: Clearance, moving: readonly ReactionObstacle[] = [], halfWidth=1, halfLength=2.2): ReactionPath | undefined {
  if(at<1 || at+3>lane.length-3)return undefined;
  const join=lane.at(at), end=lane.at(at+3);
  if(pointGap(pose,join)>18)return undefined;
  const length=pointGap(pose,join), h=Math.min(3,length*.45);
  // Quadratic curve ending with the lane's heading.
  const control={x:join.x-join.dx*h,z:join.z-join.dz*h};
  const points=[pose];
  for(let i=1;i<=Math.max(4,Math.ceil(length/.45));i++){
    const t=i/Math.max(4,Math.ceil(length/.45)),u=1-t;
    points.push({x:u*u*pose.x+2*u*t*control.x+t*t*join.x,z:u*u*pose.z+2*u*t*control.z+t*t*join.z});
  }
  points.push(end);
  const path={segments:[segment(points)],returnAt:at+3};
  return pathClear(path,clear,moving,halfWidth,halfLength,true)?path:undefined;
}

export type ReactionCursor = { segment: number; metres: number };
export function reactionPose(path: ReactionPath, cursor: ReactionCursor, ahead=0) {
  const s=path.segments[cursor.segment]!, p=sampleLane(s.lane,cursor.metres+ahead);
  return {...p,yaw:Math.atan2(p.dx*(s.reverse?-1:1),p.dz*(s.reverse?-1:1))};
}

/** Bounded, slow steering on the existing dynamic body. No position writes. */
export function reactionCommand(path: ReactionPath, cursor: ReactionCursor,
  pose: Point, yaw: number, velocity: {vx:number;vz:number}, dt: number, clear: Clearance) {
  const s=path.segments[cursor.segment]!, p=reactionPose(path,cursor,.75);
  const dx=p.x-pose.x,dz=p.z-pose.z, gap=Math.hypot(dx,dz);
  const direction=gap>.03?Math.atan2(dx,dz):p.yaw+(s.reverse?Math.PI:0);
  const goalYaw=direction+(s.reverse?Math.PI:0), angle=wrap(goalYaw-yaw);
  const yawRate=clamp(angle*4,-1.7,1.7);
  const remaining=Math.max(0,s.lane.length-cursor.metres-.13);
  let speed=Math.min(s.reverse?1.3:2.6,Math.sqrt(2*TRAFFIC_NORMAL_DECEL*remaining));
  // Do not strafe sideways while turning; wait until the car points in
  // the direction of travel. Check the actual near-future rotation.
  if(Math.abs(angle)>.38 || pointGap(pose,reactionPose(path,cursor))>2.8)speed=0;
  const nextYaw=yaw+yawRate*dt;
  const projected={x:pose.x+Math.sin(direction)*Math.max(.15,speed*dt),z:pose.z+Math.cos(direction)*Math.max(.15,speed*dt)};
  const safeTurn=clear(pose,nextYaw);
  const safeMove=clear(projected,nextYaw) && clear(p,p.yaw);
  if(!safeMove || !safeTurn)speed=0;
  const actual=Math.hypot(velocity.vx,velocity.vz);
  const scaled=clamp(speed,Math.max(0,actual-TRAFFIC_HARD_DECEL*dt),actual+2*dt);
  return {vx:Math.sin(direction)*scaled,vz:Math.cos(direction)*scaled,yawRate:safeTurn?yawRate:0};
}
