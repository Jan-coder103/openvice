import { chooseConnection } from '../traffic/connections.ts';
import type { MainScene } from '../rendering/index.ts';
import type { PhysicsSimulation } from '../physics/index.ts';
import type { Point } from '../world/island.ts';
import { LAND_CARS } from '../world/parking.ts';
import { heightOnLand } from './map.ts';
import type { IslandDraft } from './map.ts';
import { laneAt } from './roads.ts';
import type { Lane, RoadNetwork } from './roads.ts';
import { PROP_SIZES } from './terrain.ts';

/** Custom-lane cars follow the very same directed paths drawn in the editor. */
export const CUSTOM_CAR_GROUPS = 0x0008ffff;
export const CUSTOM_GROUND_GROUPS = 0x0001fff7;
const size = PROP_SIZES.minivan;
const half = {x:size[0]/2,y:size[1]/2,z:size[2]/2};
type Link = { next:Lane; a:Point; b:Point; distance:number; at:number };
type Car = { id:string; lane:Lane; at:number; link?:Link; body:ReturnType<PhysicsSimulation['createAircraftBody']>;
  art:ReturnType<MainScene['addVehicle']>; waited:number; hops:number };

export function createCustomTraffic(map:IslandDraft, network:RoadNetwork, physics:PhysicsSimulation, scene:MainScene) {
  const cars:Car[]=[];
  const starting = [...network.lanes].sort((a,b)=>b.length-a.length);
  const occupied = new Set<number>();
  for (const lane of starting) {
    if (cars.length>=4 || lane.length<13 || occupied.has(lane.road)) continue;
    const at=Math.min(lane.length - 4, 6+cars.length*2.7), p=laneAt(lane,at), y=heightOnLand(map,p);
    if(y===null || (map.spawn&&Math.hypot(p.x-map.spawn.x,p.z-map.spawn.z)<5))continue;
    const id='custom-car:traffic-'+cars.length;
    const center={...p,y:y+half.y+.02};
    if(!physics.isRoadSpawnClear({...center,y:center.y+.22},half,p.yaw))continue;
    const body=physics.createAircraftBody(center,half,p.yaw,CUSTOM_CAR_GROUPS);
    try {
      const art=scene.addVehicle({id,model:LAND_CARS[0].model,position:[p.x,y+.035,p.z],yaw:p.yaw,scale:[.84,.84,.84],
        bounds:{min:{x:p.x-3,z:p.z-3},max:{x:p.x+3,z:p.z+3}}},size);
      cars.push({id,lane,at,body,art,waited:0,hops:0});occupied.add(lane.road);
    } catch (error) {physics.removeBody(body);throw error;}
  }
  return {
    step(dt:number){
      for(const [index,car] of cars.entries()){
        const nextStep=4.5*dt;
        const current=car.link;
        let nextAt=current ? current.at+nextStep : Math.min(car.at+nextStep,car.lane.length);
        if(!current&&car.at>=car.lane.length-.001){
          const outgoing=network.next.get(car.lane.to)??[];
          const choices=outgoing.filter(route=>route.to!==car.lane.from);
          const next=chooseConnection(choices.length?choices:outgoing,index,car.hops);
          if(!next)continue;
          const a=laneAt(car.lane,car.lane.length),b=laneAt(next,0);
          car.link={a,b,distance:Math.max(.15,Math.hypot(a.x-b.x,a.z-b.z)),at:0,next};car.hops++;
          continue;
        }
        let p;
        if(current){
          nextAt=Math.min(nextAt,current.distance);
          const t=nextAt/current.distance;
          p={x:current.a.x+(current.b.x-current.a.x)*t,z:current.a.z+(current.b.z-current.a.z)*t,
            yaw:Math.atan2(current.b.x-current.a.x,current.b.z-current.a.z)};
        } else p=laneAt(car.lane,nextAt);
        const y=heightOnLand(map,p);
        if(y===null)continue;
        const center={x:p.x,z:p.z,y:y+half.y+.02};
        if(!physics.isAircraftClear(car.body,center,{x:half.x+.18,y:half.y,z:half.z+.27},p.yaw,CUSTOM_CAR_GROUPS)){
          car.waited+=dt;continue;
        }
        car.waited=0;
        physics.moveAircraft(car.body,center,p.yaw);
        if(current){
          current.at=nextAt;
          if(nextAt>=current.distance){car.lane=current.next;car.at=0;delete car.link;}
        }else car.at=nextAt;
      }
    },
    render(alpha:number){
      for(const car of cars){
        const pose=physics.getPose(car.body,alpha), {x,y,z}=pose.position;
        scene.moveVehicle(car.id,[x,y-half.y,z],2*Math.atan2(pose.rotation.y,pose.rotation.w)); scene.setVehicleNightState(car.id,{on:true});
      }
    },
    snapshot:()=>cars.map(car=>({lane:car.lane.id,metres:car.at,at:physics.getPose(car.body).position})),
    dispose(){for(const car of cars){try{car.art.dispose();}finally{physics.removeBody(car.body);}}cars.length=0;},
  };
}
