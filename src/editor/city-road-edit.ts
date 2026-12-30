import type { CityDocument, CityOp, Parcel } from './city.ts';
import { cityJSON, readCityJSON, createCityHistory } from './city.ts';
import type { EditorCatalog } from '../assets/catalog.ts';
import type { FootprintLookup } from './city-terrain-brush.ts';
import type { Point } from '../world/island.ts';
import { planMoveRoadHandle, planUpgrade, planRoads, roadSplitTargets, roadFurniture } from './city-road-network.ts';
import type { RoadHandle, RoadPlan } from './city-road-network.ts';
import { carriageHalf, roadHalf, roadProfile, edgePath, project, lengths } from './city-road-profiles.ts';
import { refitRoadParcel } from './city-zoning.ts';
import { footprintCorners } from './city-objects.ts';
import type { ZonePreview } from './city-zoning.ts';

export type RoadEditPlan=RoadPlan&{preview:ZonePreview[];relocated:string[];removed:string[];vacant:string[];changedBuildings:string[];remapped:string[]};
function transaction(doc:CityDocument,catalog:EditorCatalog,affected:Set<string>,build:(source:CityDocument)=>RoadPlan,split=false,previewOnly=false):RoadEditPlan{
  const empty={preview:[],relocated:[],removed:[],vacant:[],changedBuildings:[],remapped:[]};
  const fail=(error:string):RoadEditPlan=>({error,ops:[],nextId:doc.nextId,edges:[],...empty});
  const attached=doc.parcels.filter(p=>p.accessEdgeId&&affected.has(p.accessEdgeId));
  const unlocked=attached.filter(p=>{
    const b=doc.placements.find(o=>o.id===p.placementId);
    return !p.pinned&&(!p.placementId||b?.origin==='generated'&&b.parcelId===p.id);
  });
  const ids=new Set(unlocked.map(p=>p.id)),buildings=new Set(unlocked.flatMap(p=>p.placementId?[p.placementId]:[]));
  const attachedIds=new Set(attached.map(p=>p.id));
  const source={...doc,parcels:doc.parcels.filter(p=>!(split?attachedIds:ids).has(p.id)),placements:doc.placements.filter(p=>!buildings.has(p.id))};
  const plan=build(source);if(plan.error)return {...fail(plan.error),edges:plan.edges};
  if(!plan.ops.length)return {...plan,...empty};
  // Isolated document only; applying the result is the sole history entry.
  const after={...source,roadNodes:[...source.roadNodes],roadEdges:[...source.roadEdges],placements:[...source.placements],parcels:[...source.parcels],zones:[...source.zones]};createCityHistory().commit(after,plan.ops);after.nextId=plan.nextId;
  // Regenerate furniture once after frontage fitting; never remove a manual
  // or suppressed object. Existing fixture clearance is checked in fitting.
  const preview:ZonePreview[]=[],relocated:string[]=[],removed:string[]=[],vacant:string[]=[],changedBuildings:string[]=[],remapped:string[]=[];
  const updates:CityOp[]=[];
  function splitAccess(p:Parcel){
    const edge=doc.roadEdges.find(e=>e.id===p.accessEdgeId);if(!edge)return null;
    const path=edgePath(edge),front=p.points.length>=2?{x:(p.points[0]!.x+p.points[1]!.x)/2,z:(p.points[0]!.z+p.points[1]!.z)/2}:p.points[0]!;
    const station=project(path,front)?.s??0;
    const fragments=after.roadEdges.filter(e=>e.profile===edge.profile&&e.grade===edge.grade&&edgePath(e).every(q=>(project(path,q)?.d??Infinity)<.015));
    return fragments.map(e=>{const ps=edgePath(e),a=project(path,ps[0]!)?.s??0,b=project(path,ps.at(-1)!)?.s??0;
      const lo=Math.min(a,b),hi=Math.max(a,b);return {id:e.id,d:Math.max(lo-station,station-hi,0),length:lengths(ps).at(-1)!};
    }).sort((a,b)=>a.d-b.d||b.length-a.length||a.id.localeCompare(b.id))[0]?.id??null;
  }
  // Protected frontage is checked first so regenerated neighbours cannot
  // displace it. The canonical fragment ID may change, never its placement.
  for(const p of [...attached].sort((a,b)=>Number(ids.has(a.id))-Number(ids.has(b.id)))){
    const access=split?splitAccess(p):p.accessEdgeId;
    if(!access)return fail('Cannot remap frontage for parcel '+p.id);
    const refit=refitRoadParcel(doc,after,catalog,p,access,split);

    if(refit.error||!refit.parcel||!refit.zone)return fail(refit.error??'Unable to refit '+p.id);
    if(!ids.has(p.id)){
      if(split){after.parcels.push(refit.parcel);if(p.accessEdgeId!==refit.parcel.accessEdgeId){updates.push({kind:'parcel',id:p.id,value:refit.parcel});remapped.push(p.id);preview.push({points:p.points,color:'#ffe9a1'});}}
      continue;
    }
    const parcel=refit.parcel,zone=refit.zone,oldZone=doc.zones.find(z=>z.id===zone.id)!;
    if(JSON.stringify(p.points)!==JSON.stringify(parcel.points)){
      relocated.push(p.id);preview.push({points:p.points,color:'#ff8b79',invalid:true});
    }
    preview.push({points:parcel.points,color:'#7ce7bf',invalid:!refit.building});
    if(p.accessEdgeId!==parcel.accessEdgeId)remapped.push(p.id);
    if(refit.building){
      after.placements.push(refit.building);
      if(JSON.stringify(doc.placements.find(b=>b.id===refit.building!.id))!==JSON.stringify(refit.building))
        {updates.push({kind:'placement',id:refit.building.id,value:refit.building});changedBuildings.push(refit.building.id);preview.push({points:footprintCorners(catalog,refit.building),color:'#ffe9a1'});}
    }else{
      if(p.placementId){removed.push(p.placementId);updates.push({kind:'placement',id:p.placementId,value:null});}
      vacant.push(p.id);
      if(!parcel.vacancy)parcel.vacancy='No retained building; rezone to grow';
    }
    after.parcels.push(parcel);
    if(JSON.stringify(p)!==JSON.stringify(parcel))updates.push({kind:'parcel',id:p.id,value:parcel});
    if(JSON.stringify(oldZone)!==JSON.stringify(zone)){
      after.zones=after.zones.map(z=>z.id===zone.id?zone:z);
      updates.push({kind:'zone',id:zone.id,value:zone});
    }
  }
  const ops:CityOp[]=plan.ops.filter(op=>op.kind!=='placement');
  const fixtures=roadFurniture(after,after.roadEdges,after.roadNodes),oldFixtures=doc.placements.filter(p=>p.origin==='generated'&&p.role==='road-fixture');
  for(const f of fixtures)if(JSON.stringify(oldFixtures.find(p=>p.id===f.id))!==JSON.stringify(f))ops.push({kind:'placement',id:f.id,value:f});
  for(const f of oldFixtures)if(!fixtures.some(p=>p.id===f.id))ops.push({kind:'placement',id:f.id,value:null});
  ops.push(...updates);
  // Schema validation before a preview can be confirmed, including stable
  // references and global ID uniqueness.
  try{if(!previewOnly){const check=structuredClone(doc);createCityHistory().commit(check,ops);check.nextId=after.nextId;readCityJSON(cityJSON(check));}}
  catch{return fail('Road edit would produce an invalid city.');}
  return {...plan,nextId:after.nextId,ops,preview,relocated,removed,vacant,changedBuildings,remapped};
}
export function editRoadHandle(doc:CityDocument,catalog:EditorCatalog,handle:RoadHandle,target:Point,lookup?:FootprintLookup,previewOnly=false){
  const ids=new Set(handle.nodeId?doc.roadEdges.filter(e=>e.from===handle.nodeId||e.to===handle.nodeId).map(e=>e.id):[handle.edgeId]);
  if(!doc.parcels.some(p=>p.accessEdgeId&&ids.has(p.accessEdgeId)))return {...planMoveRoadHandle(doc,handle,target,lookup,previewOnly),preview:[],relocated:[],removed:[],vacant:[],changedBuildings:[],remapped:[]};
  return transaction(doc,catalog,ids,source=>planMoveRoadHandle(source,handle,target,lookup),false,previewOnly);
}
export function editRoadUpgrade(doc:CityDocument,catalog:EditorCatalog,id:string,profile:string,reverse:boolean,lookup?:FootprintLookup){
  const old=doc.roadEdges.find(e=>e.id===id),a=old&&roadProfile(old.profile),b=roadProfile(profile);
  const refit=!!(a&&b&&(roadHalf(b)>roadHalf(a)||carriageHalf(b)>carriageHalf(a)));
  if(!refit)return {...planUpgrade(doc,id,profile,reverse,lookup),preview:[],relocated:[],removed:[],vacant:[],changedBuildings:[],remapped:[]};
  return transaction(doc,catalog,new Set([id]),source=>planUpgrade(source,id,profile,reverse,lookup));
}

export function editRoadConstruction(doc:CityDocument,catalog:EditorCatalog,paths:Point[][],profile:string,lookup?:FootprintLookup,previewOnly=false){
  const ids=roadSplitTargets(doc,paths,profile);
  if(!ids.size)return {...planRoads(doc,paths,profile,lookup,previewOnly),preview:[],relocated:[],removed:[],vacant:[],changedBuildings:[],remapped:[]};
  return transaction(doc,catalog,ids,source=>planRoads(source,paths,profile,lookup),true,previewOnly);
}
