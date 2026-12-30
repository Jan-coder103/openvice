import type { CityDocument, CityOp, Parcel, Placement, Zone } from './city.ts';
import { CITY_LIMITS, mintId } from './city.ts';
import type { CatalogEntry, EditorCatalog } from '../assets/catalog.ts';
import type { Point } from '../world/island.ts';
import { createCityGroundSampler } from './city-view-data.ts';
import { along, distance, edgePath, lengths, offset, project, roadHalf, roadProfile, roadSupported } from './city-road-profiles.ts';
import { footprintCorners, objectEntry, validatePlacement } from './city-objects.ts';

export const ZONING_KINDS = ['residential','commercial','industrial','office'] as const;
export type BuildingZone = typeof ZONING_KINDS[number];
export type ZoneMode = 'zone-brush'|'zone-marquee'|'zone-fill'|'zone-erase';
export type ZoneSelection = {mode:ZoneMode; points:Point[]; radius:number; kind:BuildingZone; density:1|2|3;parcelId?:string};
export const ZONE_COLORS:Record<BuildingZone,string>={residential:'#62d67c',commercial:'#4daaff',industrial:'#efc550',office:'#b18cf6'};
export type Lot={points:Point[]; edgeId:string; side:number; station:number; index:number; center:Point; front:Point; outward:Point; width:number; depth:number};
export type ZonePreview={points:Point[]; color:string; invalid?:boolean};
export type ZonePlan={ops:CityOp[];nextId:number;error:string|null;preview:ZonePreview[];built:number;vacant:number;removed:number;locked:number;fallback:number;reasons:string[];growthIds:string[]};
const MAX_LOTS=96,MAX_PARCELS=512,MAX_OBJECTS=2048,MAX_POINTS=4096,MAX_METRES=16000;
const EPS=.001;
function checkBudget(doc:CityDocument){
  if(doc.roadEdges.length>(doc.originalSource?256:128)||doc.roadEdges.some(e=>!roadSupported(e))||doc.placements.length>MAX_OBJECTS||doc.parcels.length>MAX_PARCELS||
    doc.zones.length>MAX_PARCELS||doc.roadEdges.reduce((n,e)=>n+edgePath(e).length,0)>MAX_POINTS||
    doc.roadEdges.reduce((n,e)=>n+(lengths(edgePath(e)).at(-1)??0),0)>MAX_METRES)
    return 'City exceeds the current zoning editing budget.';
  return null;
}
export function pointInLot(p:Point,points:readonly Point[]){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i]!,b=points[j]!;
    if(project([a,b],p)?.d!<=EPS)return true;
    if((a.z>p.z)!==(b.z>p.z)&&p.x<(b.x-a.x)*(p.z-a.z)/(b.z-a.z)+a.x)inside=!inside;
  }
  return inside;
}
function cross(a:Point,b:Point,c:Point){return (b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);}
function segmentsCross(a:Point,b:Point,c:Point,d:Point){
  return cross(a,b,c)*cross(a,b,d)<-EPS*EPS && cross(c,d,a)*cross(c,d,b)<-EPS*EPS;
}
function polyDistance(points:readonly Point[],p:Point){
  if(pointInLot(p,points))return 0;
  let best=Infinity;for(let i=0;i<points.length;i++)best=Math.min(best,project([points[i]!,points[(i+1)%points.length]!],p)?.d??Infinity);
  return best;
}
type Bounds={minX:number;maxX:number;minZ:number;maxZ:number};
function bounds(ps:readonly Point[]):Bounds{
  return {minX:Math.min(...ps.map(p=>p.x)),maxX:Math.max(...ps.map(p=>p.x)),minZ:Math.min(...ps.map(p=>p.z)),maxZ:Math.max(...ps.map(p=>p.z))};
}
function touches(a:Bounds,b:Bounds,pad=0){return a.minX<=b.maxX+pad&&a.maxX>=b.minX-pad&&a.minZ<=b.maxZ+pad&&a.maxZ>=b.minZ-pad;}
function overlap(a:Point[],b:Point[]){
  if(!touches(bounds(a),bounds(b)))return false;
  if(a.some(p=>pointInLot(p,b))||b.some(p=>pointInLot(p,a)))return true;
  return a.some((p,i)=>b.some((q,j)=>segmentsCross(p,a[(i+1)%a.length]!,q,b[(j+1)%b.length]!)));
}
export function roadDistance(poly:Point[],path:Point[]){
  let best=Infinity;
  for(let i=1;i<path.length;i++){
    const a=path[i-1]!,b=path[i]!;
    if(pointInLot(a,poly)||pointInLot(b,poly))return 0;
    for(let j=0;j<poly.length;j++){
      const c=poly[j]!,d=poly[(j+1)%poly.length]!;
      if(segmentsCross(a,b,c,d))return 0;
      best=Math.min(best,project([a,b],c)?.d??Infinity,project([c,d],a)?.d??Infinity,project([c,d],b)?.d??Infinity);
    }
  }
  return best;
}
const plus=(p:Point,v:Point,n:number)=>({x:p.x+v.x*n,z:p.z+v.z*n});
function rectangle(front:Point,tangent:Point,out:Point,w:number,d:number){
  const a=plus(front,tangent,-w/2),b=plus(front,tangent,w/2);
  return [a,b,plus(b,out,d),plus(a,out,d)];
}
export function zoningLotSize(kind:BuildingZone,density:1|2|3):[number,number]{
  if(kind==='industrial')return density===1?[26,24]:density===2?[34,34]:[42,40];
  if(kind==='commercial')return density===1?[16,18]:density===2?[28,28]:[36,36];
  if(kind==='office')return density===1?[18,20]:density===2?[24,28]:[32,34];
  return density===1?[16,18]:density===2?[22,26]:[28,34];
}
function routeData(doc:CityDocument){
  return doc.roadEdges.filter(roadSupported).map(edge=>{
    // Keep the canonical station orientation after a one-way reversal.
    const path=edgePath(edge),points=edge.from.localeCompare(edge.to)<=0?path:[...path].reverse();
    const p=roadProfile(edge.profile)!,at=lengths(points);
    return {edge,points,p,at,total:at.at(-1)!,box:bounds(points)};
  });
}
type Routes=ReturnType<typeof routeData>;
/** Generate only local candidates; no simulation or mutation during hover.
 * Rectangular lots use the tangent of the actual sampled road, and conservative
 * corridor tests below reject tight inside bends and conflicting junctions. */
export function frontageLots(doc:CityDocument,selection:ZoneSelection,routes=routeData(doc)):Lot[]{
  if(!selection.points.length||checkBudget(doc))return [];
  const [width,depth]=zoningLotSize(selection.kind,selection.density),step=width+1;
  const area=bounds(selection.points),pad=selection.mode==='zone-marquee'?0:selection.radius;
  const out:Lot[]=[];
  for(const r of routes){
    if(!r.p.frontage||r.p.bridge||!touches(area,r.box,Math.max(pad,24)+depth+roadHalf(r.p)+8))continue;
    const endpoint=(id:string)=>Math.max(roadHalf(r.p)+2,...routes.filter(o=>o.edge.id!==r.edge.id&&(o.edge.from===id||o.edge.to===id)).map(o=>roadHalf(o.p)+3));
    const a=endpoint(r.edge.from.localeCompare(r.edge.to)<=0?r.edge.from:r.edge.to);
    const b=endpoint(r.edge.from.localeCompare(r.edge.to)<=0?r.edge.to:r.edge.from);
    const count=Math.floor((r.total-a-b+1)/step);
    if(count<=0)continue;
    const start=a+(r.total-a-b-(count*step-1))/2+width/2;
    for(let i=0;i<count;i++){
      const station=start+i*step, mid=along(r.points,r.at,station);
      const tangent={x:mid.dx,z:mid.dz};
      for(const side of [-1,1]){
        const outward={x:-mid.dz*side,z:mid.dx*side};
        // Adapt setback to the bend, without allowing inaccessible rear lots.
        let front=offset(mid.point,mid.dx,mid.dz,side*(roadHalf(r.p)+1.4)),points=rectangle(front,tangent,outward,width,depth);
        if(selection.mode!=='zone-fill'&&!touches(bounds(points),area,pad+6))continue;
        for(let shift=0;shift<5&&roadDistance(points,r.points)<roadHalf(r.p)+.8;shift++){
          front=plus(front,outward,1);points=rectangle(front,tangent,outward,width,depth);
        }
        out.push({points,edgeId:r.edge.id,side,station,index:i,center:plus(front,outward,depth/2),front,outward,width,depth});
      }
    }
  }
  return out;
}
function selected(selection:ZoneSelection,points:Point[]){
  if(selection.mode==='zone-marquee'){
    const b=bounds(selection.points);
    if(b.maxX-b.minX<.5&&b.maxZ-b.minZ<.5)return polyDistance(points,selection.points[0]!)<1;
    return overlap(points,[{x:b.minX,z:b.minZ},{x:b.maxX,z:b.minZ},{x:b.maxX,z:b.maxZ},{x:b.minX,z:b.maxZ}]);
  }
  return selection.points.some(p=>polyDistance(points,p)<=selection.radius);
}
type GroundAt=ReturnType<typeof createCityGroundSampler>;
function lotIssue(doc:CityDocument,lot:Lot,routes:Routes,groundAt:GroundAt):string|null{
  const area=bounds(lot.points),half=doc.extent/2;
  if(lot.points.some(p=>Math.abs(p.x)>=half||Math.abs(p.z)>=half))return 'Outside the map';
  for(const r of routes){
    if(!touches(area,r.box,roadHalf(r.p)+.5))continue;
    if(roadDistance(lot.points,r.points)<roadHalf(r.p)+.5)return 'Road, sidewalk or junction conflict';
  }
  const cell=doc.cellSize;
  for(let z=Math.floor((area.minZ+half)/cell);z<=Math.floor((area.maxZ+half)/cell);z++)
    for(let x=Math.floor((area.minX+half)/cell);x<=Math.floor((area.maxX+half)/cell);x++){
      const left=x*cell-half,top=z*cell-half;
      if(groundAt({x:left+cell/2,z:top+cell/2}).surface!=='water')continue;
      if(overlap(lot.points,[{x:left,z:top},{x:left+cell,z:top},{x:left+cell,z:top+cell},{x:left,z:top+cell}]))return 'Water or unsupported ground';
    }
  const route=routes.find(r=>r.edge.id===lot.edgeId);
  if(!route||!route.p.frontage||polyDistance(lot.points,project(route.points,lot.front)?.point??lot.front)>roadHalf(route.p)+7)return 'No usable road frontage';
  // Test the whole parcel, including its access strip, on actual terrain.
  const tangent={x:lot.outward.z,z:-lot.outward.x},n=Math.ceil(lot.width/2),m=Math.ceil(lot.depth/2);
  let min=Infinity,max=-Infinity;
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
    const p=plus(plus(lot.front,tangent,lot.width*(i/n-.5)),lot.outward,lot.depth*j/m),g=groundAt(p);
    if(g.surface==='water'||g.y<=doc.settings.waterLevel)return 'Water or unsupported ground';
    min=Math.min(min,g.y);max=Math.max(max,g.y);
  }
  if(max-min>1.2)return 'Parcel is too steep; level the land first';
  return null;
}
const densityNumber=(e:CatalogEntry)=>e.zoning?.density==='high'?3:e.zoning?.density==='medium'?2:1;
function hash(value:string){let n=2166136261;for(let i=0;i<value.length;i++)n=Math.imul(n^value.charCodeAt(i),16777619);return n>>>0;}
export function zoningAssets(catalog:EditorCatalog,kind:BuildingZone,density:1|2|3){
  return catalog.entries.filter(e=>e.source.kind==='model'&&e.zoning?.kind===kind&&densityNumber(e)<=density&&
    !/clubhouse|motel-(room-run|main-wing)|tank-farm/.test(e.id)&&
    e.placementProfiles.some(p=>p.role==='static'&&p.support==='ground'));
}
function candidateFor(entry:CatalogEntry,lot:Lot,zone:Zone){
  // The local +Z front is the nominal facade when no specific orientation is
  // registered; actual anchor and frontYaw metadata take precedence.
  const yaw=Math.atan2(-lot.outward.x,-lot.outward.z)-(entry.frontYaw??0);
  const wrapped=Math.atan2(Math.sin(yaw),Math.cos(yaw));
  const desired=zone.kind==='industrial'?(zone.density===1?6.3:zone.density===2?9.2:11):zone.kind==='residential'?(zone.density===1?5.2:zone.density===2?6.7:8.5):(zone.density===1?5.2:zone.density===2?8.6:9.3);
  const setback=Math.max(1.3,Math.min(desired,lot.depth-entry.dimensions[2]-1.3));
  const center=plus(lot.front,lot.outward,setback+entry.dimensions[2]/2),x=(entry.footprint.minX+entry.footprint.maxX)/2,z=(entry.footprint.minZ+entry.footprint.maxZ)/2;
  return {assetId:entry.id,point:{x:center.x-x*Math.cos(wrapped)-z*Math.sin(wrapped),z:center.z+x*Math.sin(wrapped)-z*Math.cos(wrapped)},yaw:wrapped,scale:1,role:'static'};
}
function chooseBuilding(doc:CityDocument,catalog:EditorCatalog,lot:Lot,zone:Zone,parcelId:string,groundAt:GroundAt){
  const pool=zoningAssets(catalog,zone.kind as BuildingZone,zone.density)
    .filter(e=>e.dimensions[0]<=lot.width-1.6&&e.dimensions[2]<=lot.depth-2.6)
    .sort((a,b)=>densityNumber(b)-densityNumber(a)||Number(b.id.startsWith('zoning-'))-Number(a.id.startsWith('zoning-'))||hash(doc.seed+':'+parcelId+':'+a.id)-hash(doc.seed+':'+parcelId+':'+b.id)||a.id.localeCompare(b.id));
  let reason='No approved building fits this density and lot size';
  // Do not generate over any manual asset, even interior/soft props or
  // a manually assigned spawn: zoning ownership is strictly separate.
  if(doc.placements.some(p=>p.origin==='manual'&&overlap(lot.points,footprintCorners(catalog,p))))return {reason:'Manual object occupies the parcel'};
  for(const e of pool){
    const c=candidateFor(e,lot,zone),corners=footprintCorners(catalog,c);
    if(!corners.every(p=>pointInLot(p,lot.points)))continue;
    const check=validatePlacement(doc,catalog,c,undefined,groundAt);
    if(!check.ok){reason=check.errors[0]!;continue;}
    const road=doc.roadEdges.find(r=>r.id===lot.edgeId);
    if(!road)continue;
    const facing=project(edgePath(road),lot.front);
    if(!facing)continue;
    const anchors=e.access.map(([x,,z])=>{const lx=x-e.origin[0],lz=z-e.origin[2];return {x:c.point.x+lx*Math.cos(c.yaw)+lz*Math.sin(c.yaw),z:c.point.z-lx*Math.sin(c.yaw)+lz*Math.cos(c.yaw)};});
    const entrance=anchors.sort((a,b)=>(project(edgePath(road),a)?.d??Infinity)-(project(edgePath(road),b)?.d??Infinity))[0]??plus(lot.front,lot.outward,1.3);
    const nearest=project(edgePath(road),entrance)??facing,accessStart=plus(nearest.point,lot.outward,roadHalf(roadProfile(road.profile)!)-.1);
    // Keep the short access strip clear of parked/manual props and water.
    const accessLength=distance(accessStart,entrance),direction={x:(entrance.x-accessStart.x)/Math.max(.001,accessLength),z:(entrance.z-accessStart.z)/Math.max(.001,accessLength)};
    const access=rectangle(accessStart,{x:direction.z,z:-direction.x},direction,1.25,accessLength);
    if(doc.placements.some(p=>overlap(access,footprintCorners(catalog,p)))){reason='Frontage access is obstructed';continue;}
    if(Array.from({length:Math.ceil(accessLength)+1},(_,i)=>plus(accessStart,direction,Math.min(i,accessLength))).some(p=>groundAt(p).surface==='water')){reason='Frontage access crosses water';continue;}
    // Sample the complete building base, rather than only nine contact points.
    let low=Infinity,high=-Infinity,wet=false;
    const nx=Math.ceil(e.dimensions[0]/2),nz=Math.ceil(e.dimensions[2]/2);
    for(let x=0;x<=nx;x++)for(let z=0;z<=nz;z++){
      const u=e.footprint.minX+(e.footprint.maxX-e.footprint.minX)*x/nx,v=e.footprint.minZ+(e.footprint.maxZ-e.footprint.minZ)*z/nz;
      const p={x:c.point.x+u*Math.cos(c.yaw)+v*Math.sin(c.yaw),z:c.point.z-u*Math.sin(c.yaw)+v*Math.cos(c.yaw)},g=groundAt(p);
      wet||=g.surface==='water'||g.y<=doc.settings.waterLevel;low=Math.min(low,g.y);high=Math.max(high,g.y);
    }
    if(wet||high-low>.45){reason='Building base requires level dry support';continue;}
    return {candidate:c,reason:null};
  }
  return {reason};
}
export function zoneAt(doc:CityDocument,p:Point){
  return doc.parcels.find(l=>pointInLot(p,l.points));
}
function existingLot(parcel:Parcel,routes:Routes):Lot|null{
  const r=routes.find(o=>o.edge.id===parcel.accessEdgeId);
  if(!r||!r.p.frontage||parcel.points.length!==4)return null;
  const [a,b,c,d]=parcel.points as [Point,Point,Point,Point],front={x:(a.x+b.x)/2,z:(a.z+b.z)/2},back={x:(c.x+d.x)/2,z:(c.z+d.z)/2};
  const width=distance(a,b),depth=distance(front,back);
  if(width<1||depth<1)return null;
  const outward={x:(back.x-front.x)/depth,z:(back.z-front.z)/depth},hit=project(r.points,front);
  if(!hit)return null;
  return {points:parcel.points,edgeId:r.edge.id,side:Math.sign(-hit.dz*outward.x+hit.dx*outward.z),station:hit.s,index:-1,center:plus(front,outward,depth/2),front,outward,width,depth};
}
function selectionLots(doc:CityDocument,s:ZoneSelection,routes:Routes,issue:(lot:Lot)=>string|null){
  if(s.parcelId)return {existing:doc.parcels.filter(p=>p.id===s.parcelId),lots:[] as Lot[]};
  let existing=doc.parcels.filter(p=>doc.zones.some(z=>z.id===p.zoneId&&z.kind!=='vegetation')&&selected(s,p.points));
  let lots=s.mode==='zone-erase'?[]:frontageLots(doc,s,routes).filter(l=>s.mode==='zone-fill'||selected(s,l.points));
  if(s.mode==='zone-fill'){
    // Click a side of one road, flood the consecutive available lots on that
    // side, stopping at an incompatible zone or structural obstacle.
    const anchor=s.points[0]!,old=zoneAt(doc,anchor),oldLot=old&&existingLot(old,routes);
    const nearest=lots.filter(l=>polyDistance(l.points,anchor)<=Math.max(12,s.radius)).sort((a,b)=>polyDistance(a.points,anchor)-polyDistance(b.points,anchor)||distance(a.center,anchor)-distance(b.center,anchor))[0];
    const edge=oldLot?.edgeId??nearest?.edgeId,side=oldLot?.side??nearest?.side;
    if(!edge||!side)return {existing:[],lots:[]};
    const row=lots.filter(l=>l.edgeId===edge&&l.side===side).sort((a,b)=>a.station-b.station);
    const at=row.reduce((best,l,i)=>Math.abs(l.station-(oldLot?.station??nearest!.station))<Math.abs(row[best]!.station-(oldLot?.station??nearest!.station))?i:best,0);
    if(!row.length)return {existing:old?[old]:[],lots:[]};
    const allow=(l:Lot)=>!issue(l)&&!doc.parcels.some(p=>{
      if(!overlap(l.points,p.points))return false;
      const z=doc.zones.find(z=>z.id===p.zoneId);
      return p.pinned||z?.kind!==s.kind||z.density!==s.density;
    });
    let lo=at,hi=at;
    if(allow(row[at]!)){while(lo>0&&allow(row[lo-1]!))lo--;while(hi<row.length-1&&allow(row[hi+1]!))hi++;}
    lots=row.slice(lo,hi+1);
    existing=doc.parcels.filter(p=>lots.some(l=>overlap(l.points,p.points))||p===old);
  }
  return {existing,lots};
}
/** Lightweight hover/drag preview: no candidate model fitting or document writes. */
function prepareLots(doc:CityDocument){
  const routes=routeData(doc),groundAt=createCityGroundSampler(doc),cache=new Map<Lot,string|null>();
  const issue=(lot:Lot)=>{if(!cache.has(lot))cache.set(lot,lotIssue(doc,lot,routes,groundAt));return cache.get(lot)??null;};
  return {routes,groundAt,issue};
}
export function previewZoning(doc:CityDocument,s:ZoneSelection):ZonePreview[]{
  if(checkBudget(doc))return [];
  const {routes,issue}=prepareLots(doc),{existing,lots}=selectionLots(doc,s,routes,issue),color=ZONE_COLORS[s.kind];
  return [...existing.slice(0,MAX_LOTS).map(p=>({points:p.points,color:p.pinned||s.mode==='zone-erase'?'#ff8b79':color,invalid:p.pinned})),
    ...lots.filter(l=>!doc.parcels.some(p=>overlap(l.points,p.points))).slice(0,MAX_LOTS).map(l=>({points:l.points,color,invalid:!!issue(l)}))].slice(0,MAX_LOTS);
}
export function planZoning(doc:CityDocument,catalog:EditorCatalog,s:ZoneSelection):ZonePlan{
  const result:ZonePlan={ops:[],nextId:doc.nextId,error:null,preview:[],built:0,vacant:0,removed:0,locked:0,fallback:0,reasons:[],growthIds:[]};
  const fail=(message:string)=>({...result,ops:[],error:message,growthIds:[],nextId:doc.nextId});
  const budget=checkBudget(doc);if(budget)return fail(budget);
  if(!s.points.length||s.points.length>512)return fail('Zoning stroke is empty or too long');
  const {routes,groundAt,issue}=prepareLots(doc),selection=selectionLots(doc,s,routes,issue),existing=selection.existing;
  const lots=selection.lots.filter(l=>!doc.parcels.some(p=>overlap(p.points,l.points)));
  if(existing.length+lots.length>MAX_LOTS)return fail('Select at most 96 lots per edit');
  const standalone=doc.zones.filter(z=>z.kind!=='vegetation'&&!doc.parcels.some(p=>p.zoneId===z.id));
  if(doc.placements.some(p=>!p.authored?.detail&&!objectEntry(catalog,p.assetId)))return fail('Resolve unknown imported assets before zoning');
  const working={...doc,placements:[...doc.placements],parcels:[...doc.parcels],zones:[...doc.zones]};
  // Cache conservative AABBs for this transaction, then use exact local
  // footprint checks in the shared placement validator. No scan of every
  // building or distant road for each candidate model.
  const occupied=new Map(working.placements.map(p=>[p.id,{p,box:bounds(footprintCorners(catalog,p))}]));
  const localDocument=(lot:Lot)=>{
    const box=bounds(lot.points);
    return {...working,placements:[...occupied.values()].filter(o=>touches(o.box,box,16)).map(o=>o.p),
      roadEdges:routes.filter(r=>touches(r.box,box,roadHalf(r.p)+35)).map(r=>r.edge)};
  };
  const ids=new Set([...doc.roadNodes,...doc.roadEdges,...doc.placements,...doc.parcels,...doc.zones].map(o=>o.id));
  const id=(prefix:string)=>{let key=mintId(working,prefix);while(ids.has(key))key=mintId(working,prefix);ids.add(key);return key;};
  const removeBuilding=(p:Parcel)=>{
    if(!p.placementId)return;
    const building=working.placements.find(o=>o.id===p.placementId);
    if(building?.origin==='generated'&&building.parcelId===p.id){
      working.placements=working.placements.filter(o=>o.id!==building.id);occupied.delete(building.id);result.ops.push({kind:'placement',id:building.id,value:null});result.removed++;
    }
  };
  const setParcel=(p:Parcel)=>{working.parcels=working.parcels.filter(o=>o.id!==p.id);working.parcels.push(p);result.ops.push({kind:'parcel',id:p.id,value:p});};
  const setZone=(zone:Zone)=>{working.zones=working.zones.filter(z=>z.id!==zone.id);working.zones.push(zone);result.ops.push({kind:'zone',id:zone.id,value:zone});};
  const grow=(p:Parcel,zone:Zone,lot:Lot)=>{
    const reason=issue(lot),fit=reason?{reason}:chooseBuilding(localDocument(lot),catalog,lot,zone,p.id,groundAt);
    if(fit.candidate){
      if(working.placements.length>=MAX_OBJECTS)return false;
      const building:Placement={...fit.candidate,id:id('building'),origin:'generated',parcelId:p.id};
      working.placements.push(building);occupied.set(building.id,{p:building,box:bounds(footprintCorners(catalog,building))});result.ops.push({kind:'placement',id:building.id,value:building});
      const {vacancy:_,...occupiedParcel}=p;setParcel({...occupiedParcel,placementId:building.id,dressing:1});
      const entry=objectEntry(catalog,building.assetId);if(entry&&densityNumber(entry)<zone.density)result.fallback++;result.growthIds.push(building.id);result.built++;
    }else{
      const reason=fit.reason??'No eligible building';
      if(p.placementId!==null||p.vacancy!==reason||!working.parcels.some(o=>o.id===p.id&&o.zoneId===p.zoneId))setParcel({...p,placementId:null,vacancy:reason});result.vacant++;result.reasons.push(reason);
    }
    return true;
  };
  for(const p of existing){
    const z=working.zones.find(z=>z.id===p.zoneId);
    if(!z)continue;
    const building=working.placements.find(o=>o.id===p.placementId);
    if(p.pinned||building?.origin==='manual'||(p.placementId&&building?.parcelId!==p.id)){
      result.locked++;result.preview.push({points:p.points,color:'#ff8b79',invalid:true});continue;
    }
    if(s.mode==='zone-erase'){
      removeBuilding(p);working.parcels=working.parcels.filter(o=>o.id!==p.id);result.ops.push({kind:'parcel',id:p.id,value:null});
      if(!working.parcels.some(o=>o.zoneId===z.id)){working.zones=working.zones.filter(o=>o.id!==z.id);result.ops.push({kind:'zone',id:z.id,value:null});}
      result.preview.push({points:p.points,color:'#ff8b79'});continue;
    }
    if(z.kind===s.kind&&z.density===s.density&&building&&!s.parcelId)continue;
    const lot=existingLot(p,routes);
    if(!lot){result.reasons.push('Resolve imported or inaccessible parcel before rezoning');continue;}
    // A native zone owns exactly one parcel; imported shared polygons are
    // split by allocating a new zone for this one, never rewriting neighbours.
    removeBuilding(p);
    const zone:Zone={id:working.parcels.some(o=>o.id!==p.id&&o.zoneId===z.id)?id('zone'):z.id,kind:s.kind,density:s.density,points:p.points};
    if(zone.id!==z.id||zone.kind!==z.kind||zone.density!==z.density)setZone(zone);
    if(!grow({...p,zoneId:zone.id,placementId:null},zone,lot))return fail('Placement budget reached');
    result.preview.push({points:p.points,color:ZONE_COLORS[s.kind]});
  }
  for(const lot of lots){
    if(working.parcels.some(p=>overlap(p.points,lot.points)))continue;
    if(standalone.some(z=>overlap(z.points,lot.points))){result.reasons.push('Unresolved imported zoning polygon');continue;}
    const invalid=issue(lot);
    if(invalid){result.preview.push({points:lot.points,color:'#ff8b79',invalid:true});result.reasons.push(invalid);continue;}
    if(working.parcels.length>=MAX_PARCELS||working.zones.length>=Math.min(MAX_PARCELS,CITY_LIMITS.zones))return fail('Parcel budget reached');
    const zone:Zone={id:id('zone'),kind:s.kind,density:s.density,points:lot.points};
    const parcel:Parcel={id:id('parcel'),zoneId:zone.id,points:lot.points,accessEdgeId:lot.edgeId,placementId:null,pinned:false};
    setZone(zone);
    if(!grow(parcel,zone,lot))return fail('Placement budget reached');
    result.preview.push({points:lot.points,color:ZONE_COLORS[s.kind]});
  }
  result.nextId=working.nextId;result.reasons=[...new Set(result.reasons)];
  return result;
}
export function planParcelOwnership(doc:CityDocument,parcelId:string,action:'pin'|'manual'):CityOp[]{
  const parcel=doc.parcels.find(p=>p.id===parcelId);if(!parcel)return [];
  if(action==='pin')return [{kind:'parcel',id:parcel.id,value:{...parcel,pinned:!parcel.pinned}}];
  const p=doc.placements.find(p=>p.id===parcel.placementId&&p.parcelId===parcel.id);
  if(!p)return [];
  const ops:CityOp[]=[{kind:'placement',id:p.id,value:{...p,origin:'manual',parcelId:null}},{kind:'parcel',id:parcel.id,value:null}];
  if(!doc.parcels.some(o=>o.id!==parcel.id&&o.zoneId===parcel.zoneId))ops.push({kind:'zone',id:parcel.zoneId,value:null});
  return ops;
}

/** Refit an unlocked rectangular frontage lot against the proposed network.
 * An existing legal lot is retained. Otherwise use the same normalized road
 * station/side and dimensions, with bounded outward clearance. All geometry,
 * access and building choices use the ordinary zoning validators. */
export function refitRoadParcel(before:CityDocument,after:CityDocument,catalog:EditorCatalog,parcel:Parcel,accessEdgeId=parcel.accessEdgeId,split=false){
  const originalParcel=parcel;
  const routes=routeData(after),oldRoutes=routeData(before),oldLot=existingLot(parcel,oldRoutes);
  const old=oldRoutes.find(r=>r.edge.id===parcel.accessEdgeId),route=routes.find(r=>r.edge.id===accessEdgeId);
  if(accessEdgeId!==parcel.accessEdgeId)parcel={...parcel,accessEdgeId};
  const zone=before.zones.find(z=>z.id===parcel.zoneId);
  if(!oldLot||!old||!route||!route.p.frontage||!zone||zone.kind==='vegetation')return {error:'Parcel has no compatible frontage: '+parcel.id};
  const groundAt=createCityGroundSampler(after),building=before.placements.find(p=>p.id===parcel.placementId);
  const issue=(lot:Lot)=>lotIssue(after,lot,routes,groundAt)??(after.parcels.some(p=>p.id!==parcel.id&&overlap(lot.points,p.points))?'Other parcel occupies frontage':null);
  const existing=existingLot(parcel,routes),existingError=existing?issue(existing):'No usable frontage';
  // Pinned/manual parcels are checked without moving them or their building.
  if(parcel.pinned||building?.origin==='manual'||(parcel.placementId&&building?.parcelId!==parcel.id)){
    if(existingError||!existing||!existing.side||building&&!validatePlacement(after,catalog,building,building.id,groundAt).ok)return {error:'Protected parcel '+parcel.id+': '+(existingError??'access or clearance would change')};
    return {parcel,zone,building,error:null};
  }
  const station=split?(project(route.points,oldLot.front)?.s??0):oldLot.station/Math.max(.001,old.total)*route.total,a=along(route.points,route.at,station);
  const side=split?Math.sign(-a.dz*oldLot.outward.x+a.dx*oldLot.outward.z)||oldLot.side:oldLot.side;
  const outward={x:-a.dz*side,z:a.dx*side};
  if(existing&&!existingError&&split&&building&&validatePlacement(after,catalog,building,building.id,groundAt).ok)return {parcel,zone,building,error:null};
  const candidates:Lot[]=[];
  if(existing&&!existingError&&building&&validatePlacement(after,catalog,building,building.id,groundAt).ok){
    // Retain facing only if the frontage stayed in the same orientation.
    const delta=distance(existing.front,offset(a.point,a.dx,a.dz,side*(roadHalf(route.p)+1.4)));
    if(delta<1.6&&existing.outward.x*outward.x+existing.outward.z*outward.z>.97)return {parcel,zone,building,error:null};
  }
  for(const delta of [0,-oldLot.width/2,oldLot.width/2,-oldLot.width,oldLot.width]){
    const s=Math.max(oldLot.width/2,Math.min(route.total-oldLot.width/2,station+delta)),mid=along(route.points,route.at,s),dir={x:-mid.dz*side,z:mid.dx*side},tangent={x:mid.dx,z:mid.dz};
    for(let shift=0;shift<=5;shift++){
      const front=offset(mid.point,mid.dx,mid.dz,side*(roadHalf(route.p)+1.4+shift));
      candidates.push({...oldLot,edgeId:route.edge.id,side,station:s,front,outward:dir,center:plus(front,dir,oldLot.depth/2),points:rectangle(front,tangent,dir,oldLot.width,oldLot.depth)});
    }
  }
  if(existing&&!existingError)candidates.push(existing);
  const lot=candidates.find(l=>!issue(l));
  if(!lot)return {error:'No safe replacement frontage for parcel '+parcel.id};
  const changed=JSON.stringify(lot.points)!==JSON.stringify(originalParcel.points);
  if(changed&&before.parcels.some(p=>p.id!==parcel.id&&p.zoneId===zone.id))return {error:'Resolve shared imported zone '+zone.id+' before moving its parcel.'};
  const nextZone=changed?{...zone,points:lot.points}:zone;
  const fit=chooseBuilding(after,catalog,lot,nextZone,parcel.id,groundAt);
  const {vacancy:_,...base}=parcel;
  let nextBuilding:Placement|undefined;
  if(fit.candidate){
    let id=building?.id;
    if(!id){const used=new Set([...after.roadNodes,...after.roadEdges,...after.placements,...after.parcels,...after.zones,...before.placements].map(o=>o.id));do{id=mintId(after,'building');}while(used.has(id));}
    nextBuilding={...fit.candidate,id,origin:'generated',parcelId:parcel.id};
  }
  return {parcel:{...base,points:lot.points,placementId:nextBuilding?.id??null,...(nextBuilding?{dressing:1 as const}:{vacancy:fit.reason??'No eligible building'})},
    zone:nextZone,building:nextBuilding,error:null};
}
