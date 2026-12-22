import { BUS_STOPS } from '../world/bus-stops.ts';
import { sampleLane } from './lanes.ts';
import type { TrafficLane } from './lanes.ts';
import type { TrafficPlan } from './junctions.ts';
import type { Point } from '../world/island.ts';

export const BUS_VARIANT = 4;
export const BUS_DWELL_SECONDS = 3.8;
const APPROACH = 30;
const STOP_MARGIN = 11;
const APPROACH_TIMEOUT = 24;
export type BusStop = (typeof BUS_STOPS)[number] & { progress:number; target:Point };

export function planBusStops(plans: ReadonlyMap<string,TrafficPlan>) {
  const routes=new Map<string,BusStop>();
  for (const stop of BUS_STOPS) {
    const plan=plans.get(stop.lane);
    if (!plan) continue;
    let progress=0, closest=Infinity;
    for(const edge of plan.lane.edges) {
      const dx=edge.to.x-edge.from.x,dz=edge.to.z-edge.from.z;
      const t=Math.max(0,Math.min(1,((stop.x-edge.from.x)*dx+(stop.z-edge.from.z)*dz)/(dx*dx+dz*dz)));
      const x=edge.from.x+t*dx,z=edge.from.z+t*dz,d=Math.hypot(stop.x-x,stop.z-z);
      if(d<closest){closest=d;progress=edge.start+(edge.end-edge.start)*t;}
    }
    const target=sampleLane(plan.lane,progress);
    const lateral=-(stop.x-target.x)*target.dz+(stop.z-target.z)*target.dx;
    if(closest>5 || lateral<2 || progress<25 || plan.lane.length-progress<25 ||
      plan.gates.some(g=>progress>g.enter-STOP_MARGIN&&progress<g.exit+STOP_MARGIN)) continue;
    routes.set(stop.lane,{...stop,target:{x:target.x,z:target.z},progress});
  }
  return routes;
}

/** One finite stop attempt per hull. No reversing or instant speed changes. */
export function createBusService(stop: BusStop) {
  let phase:'cruise'|'approach'|'dwell'|'served'|'skipped'='cruise', seconds=0;
  return {
    step(progress:number,pose:Point,speed:number,dt:number): number|undefined {
      if(phase==='served'||phase==='skipped') return;
      const remaining=stop.progress-progress;
      const distance=Math.hypot(pose.x-stop.target.x,pose.z-stop.target.z);
      if(remaining<-.85){phase='skipped';return;}
      if(phase==='cruise'){
        if(remaining>APPROACH)return;
        // A late spawn or impact must not demand an abrupt stop.
        if(remaining<Math.max(.7,speed*speed/6+.45)){phase='skipped';return;}
        phase='approach';
      }
      seconds+=dt;
      if(phase==='approach'){
        if(seconds>APPROACH_TIMEOUT){phase='skipped';return;}
        if(remaining<=.48&&distance<=.85&&speed<.34){phase='dwell';seconds=0;}
      }else{
        if(distance>1.3){phase='skipped';return;}
        if(seconds>=BUS_DWELL_SECONDS){phase='served';return;}
      }
      return stop.progress;
    },
    snapshot:()=>({id:stop.id,phase,seconds,progress:stop.progress}),
  };
}

export function canAdmitServiceBus(stop: BusStop|undefined,lane:TrafficLane,progress:number,player:Point) {
  return stop?.lane===lane.id && stop.progress-progress>=15 && stop.progress-progress<=100
    && Math.hypot(player.x-stop.x,player.z-stop.z)<68;
}
