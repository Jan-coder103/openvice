import { sampleLane } from './lanes.ts';
import type { LaneEdge, TrafficLane } from './lanes.ts';
import type { TrafficPlan } from './junctions.ts';
import type { Point } from '../world/island.ts';
import { pointGap } from './reactions.ts';

const CELL=20;
export type RejoinPoint = Readonly<{ plan: TrafficPlan; at:number; distance:number }>;
export function outsideGates(plan: TrafficPlan, lo:number,hi:number,margin=10) {
  return plan.gates.every(g=>hi+margin<g.enter || lo-margin>g.exit);
}
/** Only immutable base lanes, not every precompiled branch. Spatial
 * buckets keep the rare collision reaction inexpensive. */
export function createRejoinIndex(lanes: readonly TrafficLane[], plans: ReadonlyMap<string,TrafficPlan>) {
  const tiles=new Map<string,{plan:TrafficPlan;edge:LaneEdge}[]>();
  const band=(n:number)=>Math.floor(n/CELL);
  for(const lane of lanes){
    const plan=plans.get(lane.id);
    // Connectors can terminate at a conflict area: stay on road lanes
    // for recovery, and allow the ordinary graph to choose the next turn.
    if(!plan || lane.kind==='connector')continue;
    for(const edge of lane.edges){
      for(let x=band(Math.min(edge.from.x,edge.to.x));x<=band(Math.max(edge.from.x,edge.to.x));x++)
        for(let z=band(Math.min(edge.from.z,edge.to.z));z<=band(Math.max(edge.from.z,edge.to.z));z++){
          const key=x+','+z,list=tiles.get(key)??[];
          list.push({plan,edge});tiles.set(key,list);
        }
    }
  }
  return (pose:Point,yaw:number): readonly RejoinPoint[]=>{
    const candidates=new Map<string,RejoinPoint>();
    for(let x=band(pose.x-18);x<=band(pose.x+18);x++)for(let z=band(pose.z-18);z<=band(pose.z+18);z++)
      for(const {plan,edge} of tiles.get(x+','+z)??[]){
        const dx=edge.to.x-edge.from.x,dz=edge.to.z-edge.from.z;
        const t=Math.max(0,Math.min(1,((pose.x-edge.from.x)*dx+(pose.z-edge.from.z)*dz)/(dx*dx+dz*dz||1)));
        const base=edge.start+(edge.end-edge.start)*t;
        for(const offset of [0,2,5,8]){
          const at=base+offset;
          if(at+3>plan.lane.length-4 || !outsideGates(plan,base-3,at+3,10))continue;
          const p=sampleLane(plan.lane,at), d=pointGap(pose,p);
          if(d>18)continue;
          const aligned=p.dx*Math.sin(yaw)+p.dz*Math.cos(yaw);
          if(offset===0&&(d>.75||aligned<.88))continue;
          const score=d+4*(1-aligned);
          const key=plan.lane.id+':'+Math.round(at/2);
          const old=candidates.get(key);
          if(!old||score<old.distance)candidates.set(key,{plan,at,distance:score});
        }
      }
    return [...candidates.values()].sort((a,b)=>a.distance-b.distance).slice(0,12);
  };
}
