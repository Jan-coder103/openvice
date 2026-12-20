import type { VehicleJob } from '../gameplay/vehicle-jobs.ts';
import type { ParkingSite } from './parking.ts';

export function islandVehicleJobs(sites:readonly ParkingSite[]):readonly VehicleJob[]{
  return [
    // F117: drop-offs stay on the open beach frontage west/east of the
    // hospital grounds instead of on its forecourt.
    {id:'beach-van',title:'Beach van delivery',siteId:'parked:6',label:'Beach van',x:274,z:8,reward:200},
    {id:'beach-minivan',title:'Beach minivan delivery',siteId:'parked:7',label:'Beach minivan',x:222,z:12.40,reward:200},
  ].flatMap(spec=>{
    const site=sites.find(p=>p.id===spec.siteId);
    return site ? [{id:spec.id,title:spec.title,siteId:spec.siteId,reward:spec.reward,
      offer:{...site.approach,name:spec.label},dropoff:{x:spec.x,z:spec.z,name:'Vehicle drop-off'}}] : [];
  });
}
