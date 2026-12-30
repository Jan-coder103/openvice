import type { EditorCatalog } from '../assets/catalog.ts';
import { VEGETATION_MODELS } from '../world/vegetation.ts';
import type { Planting } from '../world/vegetation.ts';
import type { Point } from '../world/island.ts';
import type { CityDocument } from './city.ts';
import { createCityGroundSampler, legacyTestIsland } from './city-view-data.ts';
import { edgePath, project, roadHalf, roadProfile, roadSupported } from './city-road-profiles.ts';
import { footprintCorners, footprintsOverlap } from './city-objects.ts';
import { buildRoadNetwork } from './roads.ts';
import { customPlantHash, customPlants, insideRegion } from './terrain.ts';

/**
 * Derived art for saved F075 vegetation lassos. The migration keeps zones
 * canonical and the retirement of the old UI must not discard their plants.
 * Exact v1 documents keep the original generator, including seeded positions;
 * after v2 edits, use the same grid/seed with current terrain and footprints.
 * Both editor and integrated Play call this bounded, read-only helper.
 */
export function cityLegacyPlants(doc:CityDocument,catalog:EditorCatalog):Planting[]{
  if(doc.extent!==192||doc.migratedFrom!==1)return [];
  const zones=doc.zones.filter(z=>z.kind==='vegetation').reverse();
  if(!zones.length)return [];
  // Traffic is presentation only and must never change existing plants.
  const legacy=legacyTestIsland({...doc,settings:{...doc.settings,traffic:true}});
  if(legacy){
    const network=buildRoadNetwork(legacy);
    if(network.roads.every(road=>!road.error))return customPlants(legacy,network);
    // A formerly invalid road may still have usable v2 geometry. Apply
    // current road clearances rather than growing plants across its ribbon.
  }
  const ground=createCityGroundSampler(doc),plants:Planting[]=[];
  const roads=doc.roadEdges.filter(roadSupported).map(edge=>({points:edgePath(edge),half:roadHalf(roadProfile(edge.profile)!)}));
  const footprints=doc.placements.map(p=>{
    const corners=footprintCorners(catalog,p);
    return {corners,minX:Math.min(...corners.map(c=>c.x))-2.1,maxX:Math.max(...corners.map(c=>c.x))+2.1,
      minZ:Math.min(...corners.map(c=>c.z))-2.1,maxZ:Math.max(...corners.map(c=>c.z))+2.1};
  });
  const clear=(origin:Point,y:number)=>[-.65,0,.65].every(x=>[-.65,0,.65].every(z=>{
    const sample=ground({x:origin.x+x,z:origin.z+z});
    return sample.surface!=='water'&&Math.abs(sample.y-y)<.65*.52;
  }));
  for(let z=1;z<63;z+=2)for(let x=1;x<63;x+=2){
    if(plants.length===180)return plants;
    const a=customPlantHash(doc.seed,x,z),b=customPlantHash(doc.seed^0x9fabc77,x,z);
    const origin={x:x*3-96+a*2.7,z:z*3-96+b*2.7};
    const region=zones.find(zone=>insideRegion(origin,zone));
    if(!region||customPlantHash(doc.seed^0x49b931,x,z)>region.density*.27)continue;
    const base=ground(origin);
    if(base.surface==='water'||!clear(origin,base.y))continue;
    if(doc.spawn&&Math.hypot(doc.spawn.x-origin.x,doc.spawn.z-origin.z)<4)continue;
    if(roads.some(r=>(project(r.points,origin)?.d??Infinity)<r.half+2.25))continue;
    const neighbours=[{x:origin.x-2.1,z:origin.z-2.1},{x:origin.x+2.1,z:origin.z-2.1},
      {x:origin.x+2.1,z:origin.z+2.1},{x:origin.x-2.1,z:origin.z+2.1}];
    if(footprints.some(f=>origin.x>=f.minX&&origin.x<=f.maxX&&origin.z>=f.minZ&&origin.z<=f.maxZ&&footprintsOverlap(f.corners,neighbours)))continue;
    plants.push({id:'custom-green:'+x+':'+z,model:VEGETATION_MODELS[Math.min(2,Math.floor(a*3))]!,
      origin,height:base.y,scale:.64+b*.30,yaw:a*Math.PI*2,
      clearance:{min:{x:origin.x-1.6,z:origin.z-1.6},max:{x:origin.x+1.6,z:origin.z+1.6}}});
  }
  return plants;
}
