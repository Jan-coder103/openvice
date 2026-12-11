import type { DeliveryStop } from './deliveries.ts';
import type { Reward } from './wallet.ts';

type Point=Pick<DeliveryStop,'x'|'z'>;
export type VehicleJob=Readonly<{
  id:string; title:string; siteId:string; offer:DeliveryStop; dropoff:DeliveryStop; reward:number;
}>;
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export const JOB_OFFER_RADIUS=2.45;
export const JOB_DROP_RADIUS=3.2;
type JobAttempt={job:VehicleJob; serial:number; vehicle:number|null};
export type JobNotice='Vehicle lost. Pick another job.'|'Vehicle disabled. Pick another job.'|null;

export function createVehicleJobs(jobs:readonly VehicleJob[], credit:(reward:Reward)=>boolean, restoredCompleted=0){
  let active:JobAttempt|null=null, serial=0, completed=restoredCompleted, notice:JobNotice=null, noticeLeft=0;
  const nearest=(point:Point,eligible:(j:VehicleJob)=>boolean=()=>true)=>{
    let best:VehicleJob|undefined, range=Infinity;
    for(const job of jobs){
      const d=distance(point,job.offer);
      if(d<range&&eligible(job)){best=job;range=d;}
    }
    return best;
  };
  return {
    active:()=>active,
    nearest,
    accept(job:VehicleJob,point:Point){
      if(active||!jobs.includes(job)||distance(job.offer,point)>JOB_OFFER_RADIUS)return false;
      active={job,serial:++serial,vehicle:null};notice=null;
      return true;
    },
    boarded(siteId:string,vehicle:number){
      if(active?.job.siteId!==siteId||active.vehicle!==null)return false;
      active={...active,vehicle};return true;
    },
    canHandover(vehicle:number,point:Point,speed:number,turnRate:number){
      return !!active && active.vehicle===vehicle && distance(point,active.job.dropoff)<=JOB_DROP_RADIUS &&
        Number.isFinite(speed) && speed>=0 && speed<=.85 && Math.abs(turnRate)<=.35;
    },
    handover(vehicle:number,point:Point){
      if(!active||active.vehicle!==vehicle||distance(point,active.job.dropoff)>JOB_DROP_RADIUS)return false;
      if(!credit({id:'vehicle-job:'+active.serial,amount:active.job.reward,label:'Vehicle delivered'}))return false;
      completed++;active=null;return true;
    },
    cancel(){if(!active)return false;active=null;return true;},
    fail(reason:Exclude<JobNotice,null>){if(!active)return;active=null;notice=reason;noticeLeft=4;},
    step(dt:number){if(notice&&(noticeLeft-=dt)<=0)notice=null;},
    notice:()=>notice,
    snapshot:()=>({active,completed,notice}),
  };
}
