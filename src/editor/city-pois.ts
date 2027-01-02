import type { EditorCatalog } from '../assets/catalog.ts';
import type { CityDocument, Placement } from './city.ts';
import type { Point } from '../world/island.ts';
import type { WorldSource, WorldLane } from '../world/world-source.ts';
import type { CityStandingValidator } from './city-traffic.ts';
import { footprintCorners, objectEntry, objectSourceScale } from './city-objects.ts';
import { POI_NAMES, POI_ROLES } from '../gameplay/poi-roles.ts';
import type { PoiRole } from '../gameplay/poi-roles.ts';
import type { Delivery } from '../gameplay/deliveries.ts';
import type { EmergencyCall } from '../gameplay/emergency.ts';
import type { VehicleJob } from '../gameplay/vehicle-jobs.ts';
import type { FishingSpot } from '../world/fishing-spots.ts';
import type { Interior, RoomBox } from '../world/interiors.ts';
import { createProceduralInterior } from '../world/procedural-interiors.ts';
import { box } from '../world/room-boxes.ts';
import { cityVehicleFootprintPoints, cityBoatPoseValid, cityDryVehicleSupport, cityVehicleHalfExtents } from './city-vehicles.ts';
import { vehicleDefinitionFor } from '../vehicles/definitions.ts';
import type { MapLandmark } from '../ui/minimap.ts';

export const MAX_CITY_POIS = 256;
export type PoiPosition = Point & { y:number };
export type PoiRoadAccess = PoiPosition & { lanes:readonly string[]; laneProgress:Readonly<Record<string,number>> };
export type CityPoi = Readonly<{
  id:string; role:PoiRole; name:string; placement:Placement; entrance:PoiPosition;
  road:PoiRoadAccess|null; width:number; depth:number; room:Interior|null;
  fishing:FishingSpot|null; inventory:readonly string[]; bay:PoiPosition|null;
}>;
export type PoiIssue = { id:string; reason:string };
const labels:Record<PoiRole,MapLandmark['label']> = {
  shop:'IN',market:'FM',hospital:'HS',police:'PW',workshop:'W',fuel:'G',dealer:'D',
  marina:'M',motel:'MT','bus-stop':'BS',fishing:'FSH',restricted:'P',
};
export function poiRolesFor(catalog:EditorCatalog, placement:Placement):readonly PoiRole[] {
  const entry=objectEntry(catalog,placement.assetId);
  if(!entry||placement.authored?.detail||placement.role==='actor-marker'||vehicleDefinitionFor(placement.assetId)) return [];
  const building=entry.category.startsWith('buildings')||!!placement.authored?.facade;
  if(building)return POI_ROLES.filter(role=>role!=='bus-stop'&&role!=='fishing');
  if(entry.category==='props/marina'||/pier|jetty|dock|charter|marina/.test(entry.id))return ['marina','fishing'];
  if(entry.category==='props/beach')return ['fishing'];
  if(entry.category.startsWith('props/')&&/bus|shelter|stop|sign|bench/.test(entry.id))return ['bus-stop','restricted'];
  if(entry.category.startsWith('props/')&&/market|stall/.test(entry.id))return ['market'];
  return [];
}
export function isPoiStockCompatible(vehicle:Placement,role:PoiRole):boolean {
  const def=vehicleDefinitionFor(vehicle.assetId);
  return !!def?.available&&vehicle.role==='vehicle-spawn'&&(role==='dealer'?def.medium==='land'&&['minivan','pickup','delivery-van'].includes(def.id):role==='marina'?def.medium==='water'&&['fishing-boat','jet-ski'].includes(def.id):role==='hospital'?def.id==='ambulance':false);
}
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
const hash=(id:string)=>{let n=2166136261;for(const c of id)n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0;};
function size(catalog:EditorCatalog,p:Placement){
  const e=objectEntry(catalog,p.assetId)!;
  const axis=p.authored?.axisScale??objectSourceScale(p.assetId);
  return {width:(p.authored?.facade?.width??e.dimensions[0]*axis[0])*p.scale,
    depth:(p.authored?.facade?.depth??e.dimensions[2]*axis[2])*p.scale};
}
function nearestOnLane(point:Point,lane:WorldLane):(Point & { progress:number })|null {
  let best:(Point & { progress:number })|null=null,d=Infinity,walked=0;
  for(let i=1;i<lane.points.length;i++){
    const a=lane.points[i-1]!,b=lane.points[i]!,dx=b.x-a.x,dz=b.z-a.z,den=dx*dx+dz*dz;
    if(!den)continue;
    const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.z-a.z)*dz)/den));
    const length=Math.sqrt(den),p={x:a.x+dx*t,z:a.z+dz*t,progress:walked+length*t},n=dist(point,p);
    if(n<d){best=p;d=n;}
    walked+=length;
  }
  return best;
}
/** Shared procedural room art and cutaway (roof omitted, low near walls). */
export function createPoiInterior(p:Pick<CityPoi,'id'|'role'|'name'|'width'|'depth'|'entrance'>):Interior {
  const width=Math.max(6,Math.min(18,p.width)), depth=Math.max(6,Math.min(16,p.depth));
  const kind=p.role==='motel'?'house':p.role==='fuel'?'fuel-station':p.role==='marina'?'marina':p.role==='market'?'supermarket':'shop';
  const room=createProceduralInterior({id:p.id,kind,center:{x:0,z:0},width,depth,side:1,style:hash(p.id)%65536,
    bounds:{min:{x:-width/2,z:-depth/2},max:{x:width/2,z:depth/2}},approach:[]} as Parameters<typeof createProceduralInterior>[0],
    {id:p.id,name:p.name,entrance:p.entrance});
  const boxes:RoomBox[]=[...room.boxes];
  const x=width*.41,z=depth*.38;
  if(p.role==='hospital'){
    boxes.push(box('#e7eee9',-x+.8,.6,1.05,1.9,.52,true),box('#66aaa9',-x+.8,.6,1.09,1.94,.13,false,.52),
      box('#d7dfdc',-x+.8,-.05,.82,.39,.17,false,.65),box('#b5283b',0,-z+.16,.5,.08,.15,false,1.7),box('#b5283b',0,-z+.16,.15,.08,.5,false,1.53));
  }else if(p.role==='motel'){
    boxes.push(box('#9d6956',-x+1,-z+1.25,1.6,2.1,.42,true),box('#e9dbb8',-x+1,-z+1.25,1.63,2.13,.14,false,.42),box('#6f8c9a',-x+1,-z+1.63,1.63,1.37,.1,false,.56));
  }else if(p.role==='police'){
    boxes.push(box('#254259',0,-z+.18,2.8,.08,.7,false,1.4));
  }else if(p.role==='workshop'){
    boxes.push(box('#944636',-x+.85,-z+.7,1.2,.7,1.05,true),box('#555c62',-x+.85,-z+.7,1.24,.74,.12,false,1.05));
  }
  return {...room,boxes};
}
/** Deterministic role compilation; invalid placements stay decorative. */
export function createCityPoiIndex(doc:CityDocument,catalog:EditorCatalog,source:WorldSource,standing:CityStandingValidator){
  const all:CityPoi[]=[], issues:PoiIssue[]=[];
  const tagged=doc.placements.filter(p=>p.poi);
  const lanes=tagged.length?source.lanes():{vehicle:[],foot:[]}, byLane=new Map(lanes.vehicle.map(l=>[l.id,l]));
  const placements=new Map(doc.placements.map(p=>[p.id,p]));
  const dry=(p:Point,nearY?:number):number|null=>cityDryVehicleSupport(source.layersAt(p),nearY,1.1);
  const validStand=(p:Point,nearY?:number):PoiPosition|null=>{
    const y=dry(p,nearY);if(y===null)return null;
    const v=standing.validate(p,{preferredY:y});return v.ok?{...p,y:v.y}:null;
  };
  function clearWalk(a:PoiPosition,b:Point){
    const length=dist(a,b),steps=Math.max(1,Math.ceil(length/.75));let y=a.y;
    for(let i=1;i<=steps;i++){
      const p={x:a.x+(b.x-a.x)*i/steps,z:a.z+(b.z-a.z)*i/steps};
      const v=validStand(p,y);if(!v||Math.abs(v.y-y)>.45)return false;y=v.y;
    }
    return true;
  }
  function roadAccess(door:PoiPosition):PoiRoadAccess|null {
    const candidates=lanes.vehicle.flatMap(l=>{const p=nearestOnLane(door,l);return p&&dist(p,door)<=26?[{lane:l,p,d:dist(p,door)}]:[];}).sort((a,b)=>a.d-b.d||a.lane.id.localeCompare(b.lane.id));
    for(const c of candidates.slice(0,8)){
      const y=dry(c.p,door.y);if(y===null||Math.abs(y-door.y)>1.1)continue;
      if(!clearWalk(door,c.p))continue;
      const edge=(id:string)=>id.split(':').slice(0,-2).join(':');
      const linked=candidates.filter(other=>edge(other.lane.id)===edge(c.lane.id)&&dist(other.p,c.p)<7&&Math.abs((dry(other.p,y)??999)-y)<.7);
      if(!linked.some(other=>other.lane.id===c.lane.id))linked.push(c);
      return {x:c.p.x,z:c.p.z,y,lanes:linked.map(other=>other.lane.id).sort(),laneProgress:Object.fromEntries(linked.map(other=>[other.lane.id,other.p.progress]))};
    }
    return null;
  }
  function candidates(p:Placement){
    const corners=footprintCorners(catalog,p),result:PoiPosition[]=[];
    const base=source.supportY(p.point,p.authored?.baseY)??p.authored?.baseY??0;
    for(let i=0;i<4;i++){
      const a=corners[i]!,b=corners[(i+1)%4]!,mid={x:(a.x+b.x)/2,z:(a.z+b.z)/2};
      const dx=mid.x-p.point.x,dz=mid.z-p.point.z,len=Math.hypot(dx,dz)||1;
      for(const gap of [1,1.5,2.4,3.8]){
        const candidate=validStand({x:mid.x+dx/len*gap,z:mid.z+dz/len*gap},base);
        if(candidate){result.push(candidate);break;}
      }
    }
    return result;
  }
  function fishingNear(entrance:PoiPosition,id:string):FishingSpot|null {
    for(const reach of [0,2,4,6,9,12])for(let i=0;i<16;i++){
      const a=i*Math.PI/8,stand=validStand({x:entrance.x+Math.sin(a)*reach,z:entrance.z+Math.cos(a)*reach},entrance.y);
      if(!stand||!clearWalk(entrance,stand))continue;
      for(let j=0;j<16;j++){
        const angle=j*Math.PI/8,water={x:stand.x+Math.sin(angle)*3.2,z:stand.z+Math.cos(angle)*3.2};
        const volume=source.waterAt(water);if(!volume||Math.abs(stand.y-volume.level)>2.2)continue;
        if(source.solidsNear(water,0).some(s=>s.top>volume.level+.15&&s.bottom<stand.y+1.3&&water.x>=s.bounds.min.x&&water.x<=s.bounds.max.x&&water.z>=s.bounds.min.z&&water.z<=s.bounds.max.z))continue;
        return {id:'fish:'+id,stand:{x:stand.x,z:stand.z},water,waterY:volume.level+.085};
      }
    }
    return null;
  }
  function bayAt(road:PoiRoadAccess|null,door:PoiPosition):PoiPosition|null{
    if(!road)return null;
    // Prefer a stable dry parking area between the door and the road,
    // rather than spawning directly in the occupied traffic lane.
    for(const t of [.5,.75,.9])for(const offset of [2.4,-2.4,4,-4,0]){
      const dx=road.x-door.x,dz=road.z-door.z,l=Math.hypot(dx,dz)||1;
      const at={x:door.x+dx*t-dz/l*offset,z:door.z+dz*t+dx/l*offset};
      const y=dry(at,door.y);if(y===null)continue;
      const points=cityVehicleFootprintPoints({...at,yaw:Math.atan2(dx,dz)},{x:1.2,z:2.6},1);
      if(points.every(pt=>dry(pt,y)!==null&&!standing.footprintBlocked(pt,.25,y,y+2.4)))return {...at,y};
    }
    return null;
  }
  for(const p of tagged.sort((a,b)=>a.id.localeCompare(b.id))){
    const role=p.poi!;
    if(all.length>=MAX_CITY_POIS){issues.push({id:p.id,reason:'Functional site limit reached'});continue;}
    if(!poiRolesFor(catalog,p).includes(role)){issues.push({id:p.id,reason:'Incompatible asset for '+POI_NAMES[role]});continue;}
    const doors=candidates(p);if(!doors.length){issues.push({id:p.id,reason:'No collision-safe dry entrance'});continue;}
    const options=doors.map(entrance=>({entrance,road:roadAccess(entrance)})).sort((a,b)=>Number(!!b.road)-Number(!!a.road)||(a.road?dist(a.entrance,a.road):Infinity)-(b.road?dist(b.entrance,b.road):Infinity));
    const {entrance,road}=options[0]!;
    if(['fuel','workshop','dealer','bus-stop'].includes(role)&&!road){issues.push({id:p.id,reason:'No safe road access'});continue;}
    const fishing=role==='marina'||role==='fishing'?fishingNear(entrance,p.id):null;
    if(role==='fishing'&&!fishing){issues.push({id:p.id,reason:'No accessible water casting spot'});continue;}
    const {width,depth}=size(catalog,p);
    const inventory=(role==='dealer'||role==='marina'||role==='hospital')?doc.placements.filter(other=>{
      const def=vehicleDefinitionFor(other.assetId);if(!def?.available||other.stockFor!==p.id||!isPoiStockCompatible(other,role)||dist(other.point,entrance)>30)return false;
      const e=objectEntry(catalog,other.assetId);if(!e)return false;
      const axis=other.authored?.axisScale??objectSourceScale(other.assetId),size={width:e.dimensions[0]*other.scale*axis[0],height:e.dimensions[1]*other.scale*axis[1],length:e.dimensions[2]*other.scale*axis[2]};
      const h=cityVehicleHalfExtents(def,size),points=cityVehicleFootprintPoints({...other.point,yaw:other.yaw},h);
      if(def.medium==='land'){
        const y=dry(other.point,entrance.y);
        return (role==='dealer'||role==='hospital'&&!!road)&&y!==null&&points.every(at=>dry(at,y)!==null&&!standing.footprintBlocked(at,.15,y,y+size.height,other.id));
      }
      if(def.medium!=='water')return false;
      const level=source.waterAt(other.point)?.level;
      return level!==undefined&&cityBoatPoseValid({...other.point,half:h,extentHalf:doc.extent/2,water:points.map(at=>source.waterAt(at)?.level===level)})&&points.every(at=>!standing.footprintBlocked(at,.15,level-.4,level+size.height,other.id));
    }).map(other=>other.id).sort():[];
    const name=POI_NAMES[role]+' · '+(objectEntry(catalog,p.assetId)?.label??p.assetId);
    const base={id:p.id,role,name,placement:p,entrance,road,width,depth,inventory,bay:role==='workshop'?bayAt(road,entrance):null,fishing};
    const room=role==='fishing'||role==='bus-stop'||role==='restricted'||!objectEntry(catalog,p.assetId)?.category.startsWith('buildings')?null:createPoiInterior(base);
    all.push({...base,room});
  }
  // One owner for stock even if two nearby service POIs overlap.
  const inventoryOwner=new Map<string,CityPoi>();
  for(const poi of all)for(const id of poi.inventory){const other=inventoryOwner.get(id);const p=placements.get(id)!;if(!other||dist(p.point,poi.entrance)<dist(p.point,other.entrance))inventoryOwner.set(id,poi);}
  const reachableCache=new Map<string,Set<string>>();
  function reachable(from:PoiRoadAccess,to:PoiRoadAccess){
    // A stop can continue downstream on its own directed lane. Upstream
    // stops require a real successor path returning to that lane's start.
    if(to.lanes.some(id=>from.lanes.includes(id)&&to.laneProgress[id]!>=from.laneProgress[id]!))return true;
    const key=JSON.stringify(from.lanes);let seen=reachableCache.get(key);
    if(!seen){
      seen=new Set(from.lanes.flatMap(id=>byLane.get(id)?.next??[]));
      const queue=[...seen];
      for(let i=0;i<queue.length;i++)for(const n of byLane.get(queue[i]!)?.next??[])if(!seen.has(n)){seen.add(n);queue.push(n);}
      reachableCache.set(key,seen);
    }
    return to.lanes.some(id=>seen!.has(id));
  }
  const deliveries:Delivery[]=[],emergency:EmergencyCall[]=[];
  const destinations=all.filter(p=>p.road&&p.role!=='bus-stop'&&p.role!=='fishing'&&p.role!=='restricted');
  for(const from of all.filter(p=>p.road&&(p.role==='shop'||p.role==='market'))){
    const targets=destinations.filter(p=>p!==from&&dist(p.entrance,from.entrance)>12&&reachable(from.road!,p.road!)).sort((a,b)=>dist(from.entrance,a.entrance)-dist(from.entrance,b.entrance)||a.id.localeCompare(b.id)).slice(0,8);
    for(const to of targets)deliveries.push({id:`city:${from.id}:${to.id}`,title:'Local delivery',pickup:{...from.entrance,name:from.name},dropoff:{...to.entrance,name:to.name},reward:Math.max(25,Math.round(dist(from.entrance,to.entrance)*.35/5)*5)});
  }
  for(const hospital of all.filter(p=>p.role==='hospital'&&p.road&&p.inventory.some(id=>inventoryOwner.get(id)===p))){
    for(const target of destinations.filter(p=>p!==hospital&&dist(p.entrance,hospital.entrance)>18&&reachable(hospital.road!,p.road!)&&reachable(p.road!,hospital.road!)).slice(0,8))emergency.push({id:`city:${hospital.id}:${target.id}`,patient:target.name,pickup:{...target.road!,name:target.name},hospital:{...hospital.road!,name:hospital.name}});
  }
  const vehicleJobs:VehicleJob[]=[];
  for(const from of all.filter(p=>p.road&&p.role==='workshop')){
    const to=destinations.find(p=>p!==from&&(p.role==='workshop'||p.role==='dealer')&&dist(p.entrance,from.entrance)>18&&reachable(from.road!,p.road!));
    if(!to)continue;
    for(const car of doc.placements.filter(p=>p.role==='static'&&!inventoryOwner.has(p.id)&&vehicleDefinitionFor(p.assetId)?.medium==='land'&&dist(p.point,from.entrance)<15&&dry(p.point,from.entrance.y)!==null).slice(0,4)){
      if(vehicleJobs.some(job=>job.siteId===car.id))continue;
      vehicleJobs.push({id:`city-vehicle:${car.id}:${to.id}`,title:'Vehicle delivery',siteId:car.id,offer:{...from.entrance,name:from.name},dropoff:{...to.road!,name:to.name},reward:Math.max(50,Math.round(dist(from.entrance,to.entrance)*.45/5)*5)});
    }
  }
  return {sites:all,issues,deliveries,emergency,vehicleJobs,inventoryOwner,
    placementAssets:new Map(doc.placements.map(p=>[p.id,p.assetId])),
    inventoryAssets:new Map([...inventoryOwner.keys()].map(id=>[id,placements.get(id)!.assetId])),
    landmarks:all.map(p=>({x:p.entrance.x,z:p.entrance.z,label:labels[p.role]})),
    fishing:all.flatMap(p=>p.fishing?[p.fishing]:[]),
    nearby(point:PoiPosition,radius=1.65){return all.filter(p=>p.role!=='restricted'&&dist(p.entrance,point)<=radius&&Math.abs(p.entrance.y-(point.y-.9))<=1.1).sort((a,b)=>dist(a.entrance,point)-dist(b.entrance,point))[0];},
    services(point:PoiPosition,role:PoiRole,radius=7){return all.filter(p=>p.role===role&&p.road&&dist(p.road,point)<=radius&&Math.abs(p.road.y-point.y)<=3).sort((a,b)=>dist(a.road!,point)-dist(b.road!,point))[0];},
  };
}
export type CityPoiIndex=ReturnType<typeof createCityPoiIndex>;
