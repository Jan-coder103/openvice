import type { PoiRole } from '../gameplay/poi-roles.ts';
import { encodeOriginalDetail } from './city-detail-codec.ts';
import { createCity, mintId, readCityDocument, CITY_TILE_CELLS, cityTilesPerSide } from './city.ts';
import type { CityDocument, AuthoredPlacement } from './city.ts';
import { SURFACES } from './map.ts';
import { DISTRICT_BUILDINGS, getTrafficLanePaths, ISLAND_BOUNDS, ISLAND_SPAWN, surfaceInfoAt, originalCityDetailGroups, originalCourtPaths } from '../world/island.ts';
import type { Point } from '../world/island.ts';
import { buildingSolids } from '../world/building-art.ts';
import { createSceneryPlan } from '../world/scenery.ts';
import { createVegetationPlanner, PLANT_BASE_Y, getPlantTrunks } from '../world/vegetation.ts';
import { createParkingPlan } from '../world/parking.ts';
import { createStreetLightSites } from '../world/street-lights.ts';
import { createPropSites } from '../world/props.ts';
import { createPropRegistry } from '../props/index.ts';
import { createEditorCatalog } from '../assets/catalog.ts';
import type { AssetRegistry } from '../assets/index.ts';
import authoredTiles from '../world/catalog-placement-data.json' with {type:'json'};
import { PUBLIC_BOAT, CHARTER_BOAT, JET_SKI_SITE, PATROL_BOAT } from '../world/boating.ts';
import { HELICOPTER, HELICOPTER_ID, HELICOPTER_SCALE, HELICOPTER_SPAWN, HELIPAD_MARKINGS } from '../world/helipad.ts';
import { PLANE, PLANE_ID, PLANE_SCALE, PLANE_SPAWN, RUNWAY_MARKINGS } from '../world/runway.ts';
import { AIRPORT, AIRPORT_MARKINGS } from '../world/airport.ts';
import { COAST_GUARD } from '../world/coast-guard.ts';
import { AMBULANCE } from '../world/parking.ts';
import { AMBULANCE_HOME } from '../world/emergency.ts';
import { DEALER_DISPLAYS, DEALER_SHOWROOM_BOXES } from '../world/dealership.ts';
import { CHARTER_BOXES } from '../world/charter-pier.ts';
import { WORKSHOP_BOXES } from '../world/workshop.ts';
import { MARKET, MARKET_STALLS, MARKET_TRUCKS } from '../world/market.ts';
import { createLaneGraph } from '../traffic/lanes.ts';
import { createJunctionPlans } from '../traffic/junctions.ts';
import { createSignalHeads } from '../traffic/signals.ts';
import { WIND_FARM, ROTOR_RADIUS } from '../world/wind-farm.ts';
import { BEACH_LIFE_SITES } from '../world/beach-life.ts';
import { CAFE_PATIO, ROADSIDE_FIXTURES } from '../world/retail-fixtures.ts';
import { catalogBoxOrigin } from '../world/catalog-box-art.ts';
import { distance, project, roadHalf, roadProfile, simplifyPath } from './city-road-profiles.ts';
import { joinedRoadView } from './city-road-network.ts';

const SEED='island-v1';
export const ORIGINAL_COPY_LIMITS = [
  'Terrain uses the editable 4 m grid (shorelines, quay, quarry and surface markings are approximate).',
  'Roads use sampled authored centre lines and v2 junctions; lane offsets, markings, turning circles, driveways, sidewalks and signals are regenerated, not exact.',
  'Fixed GLBs, seeded vegetation, authored variable facade dimensions, lamps, parking and outdoor fixtures are copied. Docks and special sites retain supported objects, including detached dock/bridge rails and site trim/decks. Quarry shell and some independent ground detail/collision differ.',
  'Wind turbines keep static blades and towers; rotor animation, roof/interior portals, missions, schedules, pedestrians, police, boats and aircraft operation are not copied.',
  'F139 play limits apply: footprint collision for most GLBs, no swimming, frozen daytime, bounded traffic and local object residency.',
] as const;
const FACADE_IDS={house:'procedural-house',shop:'procedural-shop','fuel-station':'procedural-fuel-station',supermarket:'procedural-supermarket',marina:'procedural-marina-office'} as const;
const encode=(values:number[])=>{const out:number[]=[];for(const value of values)if(out.at(-2)===value)out[out.length-1]!++;else out.push(value,1);return out;};

/** Read-only, deterministic authoring adapter. An independent snapshot in
 * centred city coordinates; source coordinates are recovered by adding origin.
 * No runtime game state, original save slot, or mutable source references. */
export function copyOriginalWorld(assets:AssetRegistry,name:string,scope:'neighborhood'|'both-islands'='both-islands',id?:string):CityDocument{
  // 2048 m contains both islands with margin; 512 m prototype covers the
  // western harbor/neighborhood, not a rescaled world.
  const extent=scope==='both-islands'?2048:512, origin=scope==='both-islands'?{x:480,z:-176}:{x:240,z:-120};
  const doc=createCity(extent,name,0x4f565631,id);
  doc.originalSource={version:1,origin,scope};
  doc.settings.traffic=false;
  const half=extent/2, inMap=(p:Point)=>Math.abs(p.x)<half-.01&&Math.abs(p.z)<half-.01;
  const local=(p:Point):Point=>({x:p.x-origin.x,z:p.z-origin.z});
  const world=(p:Point):Point=>({x:p.x+origin.x,z:p.z+origin.z});
  const catalog=createEditorCatalog(assets);
  // Reverse each opposite directed lane and average its authored samples.
  // This recovers exact source centrelines (not one road per traffic lane).
  const paths=getTrafficLanePaths(),byId=new Map(paths.map(p=>[p.id,p]));
  const raw:{id:string;profile:string;points:Point[]}[]=[];
  for(const path of paths){
    if(path.id==='boulevard:east:1'||!(/:east(?::0)?$|:forward$/.test(path.id)))continue;
    const opposite=byId.get(path.id.replace(':east',':west').replace(':forward',':reverse'));
    if(!opposite||opposite.points.length!==path.points.length)throw Error('Missing authored road pair '+path.id);
    const points=path.points.map((p,i)=>{const q=opposite.points[path.points.length-1-i]!;return local({x:(p.x+q.x)/2,z:(p.z+q.z)/2});});
    const profile=path.kind==='boulevard'?'original-boulevard':path.kind==='connector'?'original-connector':path.id.startsWith('outer-')?'original-outer':'original-local';
    // Neighborhood clips along sampled stations; full export retains all.
    let segment:Point[]=[];let part=0;
    const flush=()=>{if(segment.length>1)raw.push({id:path.id+':'+part++,profile,points:simplifyPath(segment,.10)});segment=[];};
    if(path.kind==='boulevard'){
      const cuts=[-400,400,560].map(x=>x-origin.x);
      for(const x of cuts)for(let i=1;i<points.length;i++){
        const a=points[i-1]!,b=points[i]!;if(a.x<x&&b.x>x){const t=(x-a.x)/(b.x-a.x);points.splice(i,0,{x,z:a.z+(b.z-a.z)*t});break;}
      }
      const append=()=>{if(segment.length>1){
        const x=(segment[0]!.x+segment.at(-1)!.x)/2+origin.x;
        raw.push({id:path.id+':'+part++,profile:x< -400||x>400&&x<560?'original-causeway':x<400?'original-boulevard-west':'original-boulevard',points:simplifyPath(segment,.10)});
      }segment=[];};
      for(const p of points){if(inMap(p)){segment.push(p);if(cuts.some(x=>Math.abs(p.x-x)<1e-8)){append();segment=[p];}}else append();}append();
    }else{for(const p of points){if(inMap(p))segment.push(p);else flush();}flush();}
  }
  for(const [index,points] of originalCourtPaths().entries()){
    const transformed=points.map(local);if(transformed.every(inMap))raw.push({id:'court:'+index,profile:'gravel',points:simplifyPath(transformed,.10)});
  }
  const nodeByPoint=new Map<string,string>();
  function node(p:Point){const key=p.x.toFixed(5)+':'+p.z.toFixed(5);let id=nodeByPoint.get(key);if(!id){id=mintId(doc,'node');doc.roadNodes.push({id,point:p,grade:0});nodeByPoint.set(key,id);}return id;}
  // Exact T endpoints can fall between source longitudinal samples. Project
  // connector ends onto their closest through road before computing X/T cuts.
  for(const r of raw.filter(r=>r.profile==='original-connector'||r.profile==='gravel')){
    for(const index of [0,r.points.length-1]){
      const p=r.points[index]!;let best:{point:Point;d:number;r:typeof r;i:number}|undefined;
      for(const other of raw){if(other===r)continue;const hit=project(other.points,p);if(hit&&hit.d<.4&&(!best||hit.d<best.d))best={point:hit.point,d:hit.d,r:other,i:hit.i};}
      if(best){r.points[index]=best.point;if(distance(best.point,best.r.points[best.i]!)>.0001&&distance(best.point,best.r.points[best.i+1]!)>.0001)best.r.points.splice(best.i+1,0,best.point);}
    }
  }
  for(const r of raw)for(let start=0;start<r.points.length-1;start+=250){
    const points=r.points.slice(start,start+251);
    doc.roadEdges.push({id:mintId(doc,'edge'),from:node(points[0]!),to:node(points.at(-1)!),profile:r.profile,grade:0,geometry:'polyline',points});
  }
  const joined=joinedRoadView(doc);
  // Virtual junction identities are now canonical, so edits affect only the
  // chosen street section. All IDs are persisted independently of main.
  doc.roadNodes=joined.roadNodes;doc.roadEdges=joined.roadEdges;
  const originalGraph=createLaneGraph(), signalHeads=createSignalHeads(originalGraph,createJunctionPlans(originalGraph));
  const signals=new Map<string,Point[]>();
  for(const head of signalHeads){const list=signals.get(head.junction)??[];list.push(...head.stops.map(local));signals.set(head.junction,list);}
  const degree=new Map<string,number>();for(const edge of doc.roadEdges)for(const id of [edge.from,edge.to])degree.set(id,(degree.get(id)??0)+1);
  const controlled=new Set<string>();
  for(const points of signals.values()){
    const center={x:points.reduce((n,p)=>n+p.x,0)/points.length,z:points.reduce((n,p)=>n+p.z,0)/points.length};
    let best=24,id:string|undefined;for(const node of doc.roadNodes){const d=distance(center,node.point);if((degree.get(node.id)??0)>=3&&d<best){best=d;id=node.id;}}
    if(id)controlled.add(id);
  }
  doc.roadNodes=doc.roadNodes.map(n=>({...n,originalSignal:controlled.has(n.id)}));
  const roadBounds=doc.roadEdges.map(e=>{const pad=roadHalf(roadProfile(e.profile)!)+.5;return {points:e.points,pad,minX:Math.min(...e.points.map(p=>p.x))-pad,maxX:Math.max(...e.points.map(p=>p.x))+pad,minZ:Math.min(...e.points.map(p=>p.z))-pad,maxZ:Math.max(...e.points.map(p=>p.z))+pad};});
  const isRoad=(p:Point)=>roadBounds.some(r=>p.x>=r.minX&&p.x<=r.maxX&&p.z>=r.minZ&&p.z<=r.maxZ&&(project(r.points,p)?.d??Infinity)<=r.pad);
  // Rasterize the authored ground surfaces and shared vertices. Water stays
  // sparse; dry surfaces get a tiny positive datum for v2 dry-support checks.
  const N=CITY_TILE_CELLS, side=cityTilesPerSide(doc), cell=doc.cellSize;
  const sample=(x:number,z:number)=>surfaceInfoAt(world({x,z}));
  for(let tz=0;tz<side;tz++)for(let tx=0;tx<side;tx++){
    const x0=tx*N*cell-half,z0=tz*N*cell-half;
    if(scope==='both-islands'&&(x0+origin.x>ISLAND_BOUNDS.max.x||x0+N*cell+origin.x<ISLAND_BOUNDS.min.x||z0+origin.z>ISLAND_BOUNDS.max.z||z0+N*cell+origin.z<ISLAND_BOUNDS.min.z))continue;
    const grid:number[]=[];
    for(let z=0;z<N;z++)for(let x=0;x<N;x++){
      const p={x:x0+(x+.5)*cell,z:z0+(z+.5)*cell},kind=sample(p.x,p.z).kind;
      // The road graph owns the visible carriageway, so deleting a
      // street reveals editable underlying land instead of phantom paint.
      const source=world(p),causeway=source.x< -400||(source.x>400&&source.x<560);
      const surface=!causeway&&(kind==='asphalt'||kind==='concrete')&&isRoad(p)?'grass':kind==='wood'?'concrete':kind;
      grid.push(SURFACES.indexOf(surface));
    }
    if(!grid.some(Boolean))continue;
    const heights:number[]=[];
    for(let z=0;z<=N;z++)for(let x=0;x<=N;x++){
      const v=sample(x0+x*cell,z0+z*cell);
      heights.push(Math.round(Math.max(-4,Math.min(64,v.kind==='water'?.02:v.y<-.1?v.y:Math.max(.02,v.y)))*1000)/1000);
    }
    doc.tiles.push({tx,tz,surfaces:encode(grid),heights});
  }
  // Source transforms use the GLB origin. Convert to the editor's centred
  // catalog pivot so position, yaw and nonuniform scale are exactly retained.
  function originalPoi(asset:string,source:string):PoiRole|undefined{
    const explicit:Record<string,PoiRole>={'procedural-hospital-main':'hospital','procedural-police-hq':'police','procedural-workshop':'workshop','procedural-dealership-showroom':'dealer','procedural-charter-counter':'marina','procedural-motel-reception':'motel','procedural-fuel-station':'fuel','procedural-supermarket':'market','procedural-marina-office':'marina'};
    if(explicit[asset])return explicit[asset];
    if(source==='fuel-station')return 'fuel';if(source==='supermarket')return 'market';if(source==='marina')return 'marina';
    if(asset==='procedural-shop'||asset==='shopfront-house-43d94d')return 'shop';
    return undefined;
  }
  function model(sourceId:string,assetId:string,position:readonly number[],yaw=0,axisScale:readonly number[]=[1,1,1],role='static',solid?:ReadonlyArray<{min:readonly number[];max:readonly number[]}>,trim?:'deck'){
    const entry=catalog.get(assetId);if(!entry||entry.source.kind!=='model')throw Error('Unresolved authored model: '+assetId);
    const [ox,oy,oz]=entry.origin.map((v,i)=>v*axisScale[i]!) as [number,number,number];
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const point=local({x:position[0]!+ox*c+oz*s,z:position[2]!-ox*s+oz*c});
    if(!inMap(point))return;
    const boxes:AuthoredPlacement['collisionBoxes']=solid?solid.map(b=>({min:[b.min[0]!-ox,b.min[1]!-oy,b.min[2]!-oz],max:[b.max[0]!-ox,b.max[1]!-oy,b.max[2]!-oz]})):entry.collision.kind==='authored-boxes'?entry.collision.boxes.map(b=>({min:b.min.map((x,i)=>(x-entry.origin[i]!)*axisScale[i]!) as [number,number,number],max:b.max.map((x,i)=>(x-entry.origin[i]!)*axisScale[i]!) as [number,number,number]})):undefined;
    const poi=originalPoi(assetId,sourceId);
    doc.placements.push({id:mintId(doc,'original'),assetId,point,yaw:Math.atan2(s,c),scale:1,origin:'manual',parcelId:null,role,...(poi?{poi}:{}),
      authored:{sourceId,axisScale:[axisScale[0]!,axisScale[1]!,axisScale[2]!],baseY:position[1]!+oy,...(trim?{trim}:{}),...(boxes?{collisionBoxes:boxes}:{})}});
  }
  const scenery=createSceneryPlan(SEED);
  for(const p of scenery.placements){
    let boxes=p.solids?.map(b=>({min:[b.offset[0]-b.halfExtents[0],b.base,b.offset[1]-b.halfExtents[1]],
      max:[b.offset[0]+b.halfExtents[0],b.base+b.height,b.offset[1]+b.halfExtents[1]]}));
    const plot=DISTRICT_BUILDINGS.find(b=>b.id===p.id);
    // Original plot collision is independent of the replacement GLB.
    if(plot){
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
      boxes=buildingSolids(plot.kind,plot.style).map(b=>{
        const pts=[[b.left,b.front],[b.right,b.back]].map(([x,z])=>{
          const dx=plot.center.x+plot.side*x!*plot.width-p.position[0],dz=plot.center.z+plot.side*z!*plot.depth-p.position[2];return [dx*c-dz*s,dx*s+dz*c];
        });
        return {min:[Math.min(pts[0]![0]!,pts[1]![0]!),-p.position[1],Math.min(pts[0]![1]!,pts[1]![1]!)],max:[Math.max(pts[0]![0]!,pts[1]![0]!),b.height-p.position[1],Math.max(pts[0]![1]!,pts[1]![1]!)]};
      });
    }
    if(p.trim==='deck'){
      const e=catalog.get(p.model)!;
      boxes=[{min:[(e.footprint.minX+e.origin[0])*p.scale[0],0,(e.footprint.minZ+e.origin[2])*p.scale[2]],max:[(e.footprint.maxX+e.origin[0])*p.scale[0],1.2*p.scale[1],(e.footprint.maxZ+e.origin[2])*p.scale[2]]}];
    }
    model(p.id,p.model,p.position,p.yaw,p.scale,'static',boxes,p.trim);
  }
  for(const p of DISTRICT_BUILDINGS){
    if(scenery.changes.has(p.id))continue;
    const point=local(p.center);if(!inMap(point))continue;
    const facade={kind:p.kind,width:p.width,depth:p.depth,style:p.style,...(p.kind==='fuel-station'?{pumpsSeparate:true}:{})};
    doc.placements.push({id:mintId(doc,'original'),assetId:FACADE_IDS[p.kind],point,yaw:p.side===1?0:Math.PI,scale:1,origin:'manual',parcelId:null,role:'static',...(originalPoi(FACADE_IDS[p.kind],p.id)?{poi:originalPoi(FACADE_IDS[p.kind],p.id)!}:{}),
      authored:{sourceId:p.id,axisScale:[1,1,1],baseY:0,facade}});
  }
  for(const [index,p] of authoredTiles.entries())model(p.family+':'+index,p.id,p.position);
  for(const p of createVegetationPlanner(SEED)(ISLAND_BOUNDS)){
    const y=(p.height??0)+PLANT_BASE_Y, c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    const boxes=getPlantTrunks(p).map(t=>{const dx=t.position.x-p.origin.x,dz=t.position.z-p.origin.z,x=dx*c-dz*s,z=dx*s+dz*c;
      return {min:[x-t.radius,t.position.y-t.halfHeight-y,z-t.radius],max:[x+t.radius,t.position.y+t.halfHeight-y,z+t.radius]};});
    model(p.id,p.model,[p.origin.x,y,p.origin.z],p.yaw,[p.scale,p.scale,p.scale],'static',boxes);
  }
  for(const p of createParkingPlan(SEED).sites)model(p.id,p.definition.model,p.pose.position,p.pose.yaw,[p.scale,p.scale,p.scale],'vehicle-spawn');
  for(const boat of [PUBLIC_BOAT,CHARTER_BOAT,JET_SKI_SITE,PATROL_BOAT]){
    const p=boat.placement;model(p.id,p.model,p.position,p.yaw,p.scale,boat===CHARTER_BOAT||boat===JET_SKI_SITE?'vehicle-spawn':'static');
  }
  const air=(id:string,assetId:string,p:{x:number;y:number;z:number;yaw:number},scale:number)=>model(id,assetId,[p.x,p.y,p.z],p.yaw,[scale,scale,scale]);
  air(HELICOPTER_ID,HELICOPTER.model,HELICOPTER_SPAWN,HELICOPTER_SCALE);
  air('air:coast-guard-helicopter',HELICOPTER.model,{...COAST_GUARD.pad,y:HELICOPTER_SPAWN.y,yaw:0},HELICOPTER_SCALE);
  air(PLANE_ID,PLANE.model,PLANE_SPAWN,PLANE_SCALE);
  air('airport:parked-plane',PLANE.model,{...AIRPORT.parkedPlane,y:.08},PLANE_SCALE);
  model(AMBULANCE_HOME.id,AMBULANCE.model,AMBULANCE_HOME.pose.position,AMBULANCE_HOME.pose.yaw,[.84,.84,.84],'vehicle-spawn');
  for(const {placement:p} of DEALER_DISPLAYS)model(p.id,p.model,p.position,p.yaw,p.scale,'vehicle-spawn');
  model('dealer:showroom','procedural-dealership-showroom',catalogBoxOrigin({id:'procedural-dealership-showroom',boxes:DEALER_SHOWROOM_BOXES}));
  model('marina:charter-counter','procedural-charter-counter',catalogBoxOrigin({id:'procedural-charter-counter',boxes:CHARTER_BOXES.filter(b=>b.position.y>.18)}));
  model('workshop:building','procedural-workshop',catalogBoxOrigin({id:'procedural-workshop',boxes:WORKSHOP_BOXES.filter(b=>b.part!=='paint')}));
  // Preserve only the original authored service stock, never lock nearby public cars.
  const stockRole=new Map<string,PoiRole>([[AMBULANCE_HOME.id,'hospital'],[CHARTER_BOAT.placement.id,'marina'],[JET_SKI_SITE.placement.id,'marina'],...DEALER_DISPLAYS.map(({placement:p})=>[p.id,'dealer'] as [string,PoiRole])]);
  for(const p of doc.placements){const role=p.authored?.sourceId?stockRole.get(p.authored.sourceId):undefined;if(!role)continue;const site=doc.placements.filter(s=>s.poi===role).sort((a,b)=>Math.hypot(a.point.x-p.point.x,a.point.z-p.point.z)-Math.hypot(b.point.x-p.point.x,b.point.z-p.point.z))[0];if(site)p.stockFor=site.id;}

  for(const h of signalHeads)model(h.id,'traffic-light-5e5ae6',[h.x,.027,h.z],h.yaw);
  const props=createPropRegistry(assets);
  for(const p of [...createPropSites(SEED,props.get),...createStreetLightSites(props.get)]){
    // Match the source interactive-prop fitted art and collider, instead of
    // assuming the GLB's nominal metre dimensions are the installed pose.
    const definition=p.definition,e=catalog.get(definition.model)!,h=definition.collider.halfExtents,center=definition.collider.center;
    const sy=h[1]*2/e.dimensions[1],sx=definition.id.includes('fence')?h[0]*2/e.dimensions[0]:sy,sz=sy;
    const ox=definition.id.includes('light')?center[0]:center[0]-e.origin[0]*sx;
    const oz=definition.id.includes('light')?center[2]:center[2]-e.origin[2]*sz;
    const oy=center[1]-h[1]-e.origin[1]*sy,c=Math.cos(p.yaw),sin=Math.sin(p.yaw);
    model(p.id,definition.model,[p.position.x+ox*c+oz*sin,p.position.y+oy,p.position.z-ox*sin+oz*c],p.yaw,[sx,sy,sz],'static',
      [{min:[center[0]-h[0]-ox,center[1]-h[1]-oy,center[2]-h[2]-oz],max:[center[0]+h[0]-ox,center[1]+h[1]-oy,center[2]+h[2]-oz]}]);
  }
  for(const [i,p] of MARKET_STALLS.entries())model('market:stall-'+i,'procedural-market-'+p.kind+'-stall',[p.center.x,0,p.center.z]);
  for(const [i,p] of MARKET_TRUCKS.entries())model('market:counter-'+i,'procedural-market-counter',[p.center.x,0,-132.23]);
  model('market:board','procedural-market-schedule-board',[MARKET.sign.x,0,MARKET.sign.z-1.415]);
  for(const p of WIND_FARM.turbines)model(p.id,'procedural-wind-turbine-tower',[p.x,0,p.z],0,[1,p.hub/23,1]);
  for(const site of BEACH_LIFE_SITES)for(const [i,p] of (site.umbrellas??[]).entries())model(site.id+':umbrella-'+i,'procedural-beach-umbrella-'+(p.color==='#277f86'?'teal':p.color==='#cb654d'?'coral':'blue'),[p.x,0,p.z]);
  for(const fixture of [...ROADSIDE_FIXTURES,CAFE_PATIO]){
    const id=fixture.id==='sunset-snacks'?'procedural-roadside-food-stand':fixture.id==='boulevard-food-truck'?'procedural-food-truck-counter':'procedural-cafe-patio';
    model(fixture.id,id,catalogBoxOrigin({id,boxes:fixture.id==='boulevard-food-truck'?fixture.boxes.slice(1,5):fixture.boxes.slice(1)}));
  }
  const markingGroup=(id:string,marks:readonly {x:number;z:number;width:number;length:number;yaw:number;color:string;height:number}[])=>{
    const faces=marks.flatMap(m=>{
      const c=Math.cos(m.yaw),s=Math.sin(m.yaw);
      const vertices=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([x,z])=>[m.x+x!*m.width/2*c+z!*m.length/2*s,.12+Math.round((m.height-.02)*500)/100,m.z-x!*m.width/2*s+z!*m.length/2*c] as const);
      const color=[1,3,5].map(i=>{const x=parseInt(m.color.slice(i,i+2),16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});
      return [{verts:[vertices[0]!,vertices[1]!,vertices[2]!],color},{verts:[vertices[2]!,vertices[1]!,vertices[3]!],color}];
    });
    return {id,faces,collision:undefined};
  };
  const turbineGroups=WIND_FARM.turbines.map(t=>{
    const faces:{verts:readonly (readonly [number,number,number])[];color:number[]}[]=[];
    const rgb=(hex:string)=>[1,3,5].map(i=>{const x=parseInt(hex.slice(i,i+2),16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});
    for(let i=0;i<3;i++){
      const angle=t.phase+i*Math.PI*2/3,c=Math.cos(angle),s=Math.sin(angle);
      for(const [low,high,r0,r1,depth,color] of [[.4,ROTOR_RADIUS,.34,.03,.22,'#eef1ee'],[ROTOR_RADIUS-1.4,ROTOR_RADIUS-.1,.11,.055,.3,'#c8543c']] as const){
        const ring=(y:number,r:number)=>Array.from({length:4},(_,j)=>{
          const a=j*Math.PI/2,x=Math.sin(a)*r,z=Math.cos(a)*r*depth;return [t.x+x*c-y*s,t.hub+x*s+y*c,t.z+1.75+z] as const;
        });
        const a=ring(low,r0),b=ring(high,r1),shade=rgb(color);
        for(let j=0;j<4;j++){const k=(j+1)%4;faces.push({verts:[a[j]!,a[k]!,b[j]!],color:shade},{verts:[a[k]!,b[k]!,b[j]!],color:shade});}
        faces.push({verts:[b[0]!,b[1]!,b[2]!],color:shade},{verts:[b[0]!,b[2]!,b[3]!],color:shade});
      }
    }
    return {id:t.id+':static-rotor',faces,collision:undefined};
  });
  const siteGroups=[...originalCityDetailGroups(),...turbineGroups,
    markingGroup('airport-runway-markings',[...RUNWAY_MARKINGS,...AIRPORT_MARKINGS]),
    ...[0,1].map(i=>markingGroup('helipad-markings-'+i,HELIPAD_MARKINGS.slice(i*4,i*4+4)))];
  // Preserve specialised static source faces as independent typed site
  // groups with no runtime pointer back to the original island. Quantised
  // centimetres and linear RGB bytes keep the portable JSON bounded.
  for(const group of siteGroups){
    const points=group.faces.flatMap(f=>f.verts);
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(const [x,,z] of points){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);}
    const center={x:(minX+maxX)/2,z:(minZ+maxZ)/2},point=local(center);
    if(!inMap(local({x:minX,z:minZ}))||!inMap(local({x:maxX,z:maxZ})))continue;
    const relative=([x,y,z]:readonly number[])=>[x!-center.x,y!,z!-center.z];
    const xyz:number[]=[],rgb:number[]=[],finish:number[]=[],collider:number[]=[];
    for(const f of group.faces){for(const v of f.verts)xyz.push(...relative(v));rgb.push(...f.color);finish.push(Math.max(0,Math.min(255,Math.round('finish' in f?f.finish??0:0))));}
    for(const face of group.collision??[])for(const v of face)collider.push(...relative(v));
    const detail=encodeOriginalDetail(xyz,rgb,finish,collider);
    doc.placements.push({id:mintId(doc,'original'),assetId:'original-detail',point,yaw:0,scale:1,origin:'manual',parcelId:null,role:'static',
      authored:{sourceId:group.id,axisScale:[1,1,1],baseY:0,detail}});
  }
  // Sample source spawn; neighborhood prototype chooses a known dry street.
  doc.spawn=local(scope==='both-islands'?ISLAND_SPAWN:{x:240,z:-114});
  return readCityDocument(doc);
}
