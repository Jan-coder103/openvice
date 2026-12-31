import type { CityDocument, Parcel } from './city.ts';
import { CITY_TILE_CELLS, cityTilesPerSide, tileKey } from './city.ts';
import type { EditorCatalog } from '../assets/catalog.ts';
import type { Planting, VegetationModelId } from '../world/vegetation.ts';
import type { Point } from '../world/island.ts';
import { FINISH } from '../world/surface-finish.ts';
import { createCityGroundSampler } from './city-view-data.ts';
import type { CompiledChunk } from './city-compiler.ts';
import { distance, edgePath, project, roadHalf, roadProfile, roadSupported } from './city-road-profiles.ts';
import { footprintCorners, footprintsOverlap, objectEntry } from './city-objects.ts';
import { cityLegacyPlants } from './legacy-plants.ts';
import { roadDistance } from './city-zoning.ts';

/** F143: versioned derived lot art. A saved parcel owns its dressing (not
 * extra free-standing placements). Replan deterministically against current
 * support and obstructions, index by render/collision chunk. Ground patches
 * are flush finish/paint over actual terrain; only real palms have trunks. */
const palette={
  lawn:{color:'#91af77',finish:FINISH.grass,lift:.019},
  soil:{color:'#9b7955',finish:FINISH.dirt,lift:.022},
  walk:{color:'#cbc3ad',finish:FINISH.concrete,lift:.024},
  drive:{color:'#596169',finish:FINISH.asphalt,lift:.024},
  parking:{color:'#596169',finish:FINISH.asphalt,lift:.024},
  marking:{color:'#ece7ca',finish:FINISH.plain,lift:.034},
} as const;
type Kind=keyof typeof palette;
export type LotPatch={owner:string;kind:Kind;points:Point[]};
export type LotTile={patches:LotPatch[];plants:Planting[];signature:string};
type LotRecord={signature:string;patches:LotPatch[];plants:Planting[];parkedBays:number};
export type LotDressing={documentId:string;seed:number;byParcel:Map<string,LotRecord>;tiles:Map<string,LotTile>;patches:LotPatch[];plants:Planting[];parkedBays:number;dressedLots:number};
type Bounds={minX:number;maxX:number;minZ:number;maxZ:number};
const bounds=(ps:readonly Point[]):Bounds=>({minX:Math.min(...ps.map(p=>p.x)),maxX:Math.max(...ps.map(p=>p.x)),minZ:Math.min(...ps.map(p=>p.z)),maxZ:Math.max(...ps.map(p=>p.z))});
const touches=(a:Bounds,b:Bounds,pad=0)=>a.minX<=b.maxX+pad&&a.maxX>=b.minX-pad&&a.minZ<=b.maxZ+pad&&a.maxZ>=b.minZ-pad;
const dot=(a:Point,b:Point)=>a.x*b.x+a.z*b.z;
const sub=(a:Point,b:Point)=>({x:a.x-b.x,z:a.z-b.z});
const add=(a:Point,b:Point,n=1)=>({x:a.x+b.x*n,z:a.z+b.z*n});
const unit=(p:Point)=>{const n=Math.hypot(p.x,p.z)||1;return{x:p.x/n,z:p.z/n};};
const midpoint=(a:Point,b:Point)=>({x:(a.x+b.x)/2,z:(a.z+b.z)/2});
const signed=(a:Point,b:Point,p:Point)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
const center=(p:Point[])=>p.reduce((r,q)=>({x:r.x+q.x/p.length,z:r.z+q.z/p.length}),{x:0,z:0});
function hash(value:string){let n=2166136261;for(let i=0;i<value.length;i++)n=Math.imul(n^value.charCodeAt(i),16777619);return n>>>0;}
function corridor(a:Point,b:Point,width:number){
  const t=unit(sub(b,a)),n={x:-t.z,z:t.x};return [add(a,n,-width/2),add(a,n,width/2),add(b,n,width/2),add(b,n,-width/2)];
}
function clip(poly:Point[],a:Point,b:Point){ // inside on left of directed edge
  const out:Point[]=[];
  for(let i=0;i<poly.length;i++){
    const p=poly[i]!,q=poly[(i+1)%poly.length]!,dp=signed(a,b,p),dq=signed(a,b,q),inside=dp>=-1e-8,next=dq>=-1e-8;
    if(inside)out.push(p);
    if(inside!==next){const t=dp/(dp-dq);out.push({x:p.x+(q.x-p.x)*t,z:p.z+(q.z-p.z)*t});}
  }
  return out;
}
function clipConvex(poly:Point[],region:Point[]){
  let result=poly;
  for(let i=0;i<region.length&&result.length>=3;i++)result=clip(result,region[i]!,region[(i+1)%region.length]!);
  return result.length>=3?result:[];
}
const rect=(x0:number,z0:number,x1:number,z1:number)=>[{x:x0,z:z0},{x:x1,z:z0},{x:x1,z:z1},{x:x0,z:z1}];
function area(poly:Point[]){let a=0;for(let i=0;i<poly.length;i++){const p=poly[i]!,q=poly[(i+1)%poly.length]!;a+=p.x*q.z-p.z*q.x;}return a/2;}
function cellRange(doc:CityDocument,poly:Point[]){
  const b=bounds(poly),half=doc.extent/2,c=doc.cellSize,n=doc.extent/c;
  return {x0:Math.max(0,Math.floor((b.minX+half)/c)),z0:Math.max(0,Math.floor((b.minZ+half)/c)),
    x1:Math.min(n-1,Math.floor((b.maxX+half)/c)),z1:Math.min(n-1,Math.floor((b.maxZ+half)/c))};
}
function tileKeys(doc:CityDocument,p:Point[]){
  const b=bounds(p),s=doc.cellSize*CITY_TILE_CELLS,h=doc.extent/2,n=cityTilesPerSide(doc),out:string[]=[];
  for(let z=Math.max(0,Math.floor((b.minZ+h)/s));z<=Math.min(n-1,Math.floor((b.maxZ+h)/s));z++)
    for(let x=Math.max(0,Math.floor((b.minX+h)/s));x<=Math.min(n-1,Math.floor((b.maxX+h)/s));x++)out.push(tileKey(x,z));
  return out;
}
function parcelFrame(p:Parcel){
  if(p.points.length!==4)return null;
  const [a,b,c,d]=p.points as [Point,Point,Point,Point],front=midpoint(a,b),back=midpoint(c,d),t=unit(sub(b,a)),o=unit(sub(back,front)),width=distance(a,b),depth=distance(front,back);
  if(width<4||depth<4||Math.abs(dot(t,o))>.04)return null;
  const world=(u:number,v:number)=>add(add(front,t,u),o,v);
  const local=(p:Point)=>({u:dot(sub(p,front),t),v:dot(sub(p,front),o)});
  const square=(a:number,b:number,c:number,d:number)=>[world(a,b),world(c,b),world(c,d),world(a,d)];
  return{front,t,o,width,depth,world,local,square};
}

export function createCityLotDressing(doc:CityDocument,catalog:EditorCatalog,previous?:LotDressing,dirtyKeys?:readonly string[]):LotDressing{
  const result:LotDressing={documentId:doc.id,seed:doc.seed,byParcel:new Map(),tiles:new Map(),patches:[],plants:[],parkedBays:0,dressedLots:0};
  const owned=doc.parcels.filter(p=>p.dressing===1&&p.placementId).sort((a,b)=>a.id.localeCompare(b.id));
  if(!owned.length)return result;
  const ground=createCityGroundSampler(doc),zones=new Map(doc.zones.map(z=>[z.id,z])),buildings=new Map(doc.placements.map(p=>[p.id,p]));
  const obstacles=doc.placements.map(p=>{const points=footprintCorners(catalog,p);return{points,box:bounds(points),vehicle:objectEntry(catalog,p.assetId)?.category==='vehicles/land'};});
  for(const p of cityLegacyPlants(doc,catalog)){const points=rect(p.clearance.min.x,p.clearance.min.z,p.clearance.max.x,p.clearance.max.z);obstacles.push({points,box:bounds(points),vehicle:false});}
  const parcels=doc.parcels.map(p=>({p,box:bounds(p.points)}));
  const roads=doc.roadEdges.filter(roadSupported).map(e=>{const path=edgePath(e),profile=roadProfile(e.profile)!;return{e,path,profile,half:roadHalf(profile),box:bounds(path)};});
  const roadById=new Map(roads.map(r=>[r.e.id,r]));
  const routeSignatures=new Map(roads.map(r=>[r.e.id,JSON.stringify(r.e)]));
  // Dirty keys already include the old and new placement/road/parcel.
  // A full extra tile reaches every placeable native footprint (including
  // max prop scale) and the access/yard margin. Legacy seeded lassos are
  // deliberately rederived as a whole on their small 192 m maps.
  let dirty: Set<string>|undefined;
  if(previous?.documentId===doc.id&&previous.seed===doc.seed&&dirtyKeys&&!doc.migratedFrom){
    dirty=new Set();const n=cityTilesPerSide(doc);
    for(const key of dirtyKeys){const [tx,tz]=key.split(':').map(Number) as [number,number];
      for(let z=Math.max(0,tz-1);z<=Math.min(n-1,tz+1);z++)for(let x=Math.max(0,tx-1);x<=Math.min(n-1,tx+1);x++)dirty.add(tileKey(x,z));
    }
  }
  const half=doc.extent/2,cell=doc.cellSize;
  const bucket=(key:string)=>{let item=result.tiles.get(key);if(!item){item={patches:[],plants:[],signature:''};result.tiles.set(key,item);}return item;};
  function register(owner:string,record:LotRecord){
    result.byParcel.set(owner,record);
    if(record.patches.length)result.dressedLots++;
    result.parkedBays+=record.parkedBays;
    for(const p of record.patches){result.patches.push(p);for(const key of tileKeys(doc,p.points))bucket(key).patches.push(p);}
    for(const plant of record.plants){result.plants.push(plant);const p=plant.origin;
      const key=tileKeys(doc,rect(p.x,p.z,p.x+.00001,p.z+.00001))[0];if(key)bucket(key).plants.push(plant);}
  }
  for(const parcel of owned){
    const building=buildings.get(parcel.placementId!),zone=zones.get(parcel.zoneId),route=parcel.accessEdgeId?roadById.get(parcel.accessEdgeId):undefined,frame=parcelFrame(parcel);
    if(!building||building.parcelId!==parcel.id||building.origin!=='generated'||!zone||zone.kind==='vegetation'||!route||!route.profile.frontage||route.profile.bridge||!frame)continue;
    const entry=objectEntry(catalog,building.assetId);if(!entry)continue;
    const {o,width,depth,world,local,square}=frame;
    const footprint=footprintCorners(catalog,building).map(local),minV=Math.min(...footprint.map(p=>p.v)),maxV=Math.max(...footprint.map(p=>p.v));
    if(minV<.5||maxV>depth+.02)continue;
    const box=bounds(parcel.points),signature=JSON.stringify([parcel,zone.kind,zone.density,building,routeSignatures.get(route.e.id)]),prior=previous?.byParcel.get(parcel.id);
    if(dirty&&prior?.signature===signature&&!tileKeys(doc,rect(box.minX-10,box.minZ-10,box.maxX+10,box.maxZ+10)).some(k=>dirty!.has(k))){register(parcel.id,prior);continue;}
    const nearObjects=obstacles.filter(x=>touches(x.box,box,8)),nearLots=parcels.filter(x=>x.p.id!==parcel.id&&touches(x.box,box,8)),nearRoads=roads.filter(r=>touches(r.box,box,r.half+10));
    const own:LotPatch[]=[],plantFootprints:Point[][]=[],ownedPlants:Planting[]=[];let parkedBays=0;
    function supported(poly:Point[]){
      if(Math.abs(area(poly))<.04||poly.some(p=>Math.abs(p.x)>=half||Math.abs(p.z)>=half))return false;
      let min=Infinity,max=-Infinity;
      const range=cellRange(doc,poly);
      for(let z=range.z0;z<=range.z1;z++)for(let x=range.x0;x<=range.x1;x++){
        const wx=x*cell-half,wz=z*cell-half,part=clipConvex(poly,rect(wx,wz,wx+cell,wz+cell));if(Math.abs(area(part))<1e-5)continue;
        for(const q of [...part,center(part)]){const g=ground(q);if(g.surface==='water'||g.y<=doc.settings.waterLevel+.01)return false;min=Math.min(min,g.y);max=Math.max(max,g.y);}
      }
      return min!==Infinity&&max-min<=1.25;
    }
    function clear(poly:Point[],inside=true,vehicleSurface=false,allowLawn=false){
      const b=bounds(poly);
      if(inside&&poly.some(q=>{const p=local(q);return Math.abs(p.u)>width/2-.07||p.v<.07||p.v>depth-.07;}))return false;
      if(nearObjects.some(x=>!(vehicleSurface&&x.vehicle)&&touches(x.box,b,.07)&&footprintsOverlap(poly,x.points,.01)))return false;
      if(nearLots.some(x=>touches(x.box,b)&&footprintsOverlap(poly,x.p.points,.01)))return false;
      if(!vehicleSurface&&doc.spawn&&footprintsOverlap(poly,rect(doc.spawn.x-.6,doc.spawn.z-.6,doc.spawn.x+.6,doc.spawn.z+.6),.01))return false;
      if(nearRoads.some(r=>touches(r.box,b,r.half+.06)&&roadDistance(poly,r.path)<r.half+.03))return false;
      if(plantFootprints.some(p=>footprintsOverlap(poly,p,.01)))return false;
      if(own.some(p=>p.kind!=='marking'&&!(allowLawn&&p.kind==='lawn')&&footprintsOverlap(poly,p.points,.01)))return false;
      return supported(poly);
    }
    const patch=(kind:Kind,points:Point[])=>{own.push({owner:parcel.id,kind,points});};
    // An actual clear connection to the outside of the existing sidewalk.
    // Extend only over the setback; the road/curb itself remains untouched.
    function connection(u:number,endV:number,w:number,vehicleSurface=false){
      const start=world(u,0),hit=project(route!.path,start);if(!hit)return null;
      const outward=unit(sub(start,hit.point)),road=add(hit.point,outward,route!.half+.035);
      if(dot(outward,o)<.72||distance(start,road)>7)return null;
      const poly=corridor(road,world(u,endV),w);
      if(poly.some(q=>Math.abs(local(q).u)>width/2-.18)||!clear(poly,false,vehicleSurface))return null;
      return poly;
    }
    const seed=hash(doc.seed+':'+parcel.id),sign=seed%2===0?1:-1;
    const anchors=entry.access.map(([x,,z])=>{const lx=x-entry.origin[0],lz=z-entry.origin[2];return{x:building.point.x+lx*Math.cos(building.yaw)+lz*Math.sin(building.yaw),z:building.point.z-lx*Math.sin(building.yaw)+lz*Math.cos(building.yaw)};});
    const door=anchors.sort((a,b)=>local(a).v-local(b).v)[0]??world(local(building.point).u,minV);
    const u=Math.max(-width/2+1.1,Math.min(width/2-1.1,local(door).u));
    const frontSpace=minV-.19;
    let connected=false;
    // Industrial apron: truck-accessible hardstand, not residential
    // parking drawn beneath dock doors. No extra parked actors.
    if(zone.kind==='industrial'&&frontSpace>=3.3){
      const apron=square(-width/2+.65,.12,width/2-.65,frontSpace),drive=connection(Math.max(-width/2+3,Math.min(width/2-3,u)),.12,5.2,true);
      if(drive&&clear(apron,true,true)&&!footprintsOverlap(drive,apron,.08)){patch('drive',drive);patch('walk',apron);connected=true;}
    }
    if(!connected&&frontSpace>.25){
      const walk=connection(u,frontSpace,1.55);
      if(walk){patch('walk',walk);connected=true;}
    }
    // A residential driveway or a connected bank of full-length marked
    // bays with a front aisle. Never clip a stall or overlap the door path.
    if(connected&&zone.kind!=='industrial'){
      for(const s of [sign,-sign]){
        const left=s<0?-width/2+.55:u+1.05,right=s<0?u-1.05:width/2-.55,space=right-left;
        const home=zone.kind==='residential'&&zone.density<=2;
        const single=home||zone.density===1,padDepth=single?4.8:7.85,stallWidth=single?3.05:2.65,count=single?1:Math.min(3,Math.floor((space-.32)/stallWidth));
        if(space<stallWidth+.32||frontSpace<padDepth+.15||count<1)continue;
        const w=count*stallWidth+.30,mid=s<0?left+w/2:right-w/2;
        const pad=square(mid-w/2,.12,mid+w/2,padDepth),drive=connection(mid,.12,Math.min(w-.2,3.2),true);
        if(!drive||!clear(pad,true,true)||footprintsOverlap(pad,drive,.08))continue;
        patch('drive',drive);patch('parking',pad);parkedBays+=count;
        if(!home){
          const l=mid-w/2+.15,r=mid+w/2-.15,v0=single?.22:3.0,v1=padDepth-.12;
          for(let i=0;i<=count;i++){const x=l+stallWidth*i;patch('marking',square(x-.025,v0,x+.025,v1));}
          patch('marking',square(l,v1-.035,r,v1+.035));
        }
        break;
      }
    }
    if(zone.kind==='residential'&&frontSpace>=2){
      for(const s of [-1,1]){
        const left=s<0?-width/2+.38:Math.max(u+1.05,width/2-4.8),right=s<0?Math.min(u-1.05,-width/2+4.8):width/2-.38;
        if(right-left<1.6)continue;
        const lawn=square(left,.22,right,Math.min(frontSpace,5.0));
        if(clear(lawn))patch('lawn',lawn);
      }
    }
    // Side/rear planting is seeded and limited. It is not a new independent
    // object, so it disappears/refits with its owning plot and never blocks
    // a later manual placement. Full canopy clearance prevents clipping.
    const candidates=[[-width/2+1.45,Math.max(1.15,minV*.53)],[width/2-1.45,Math.max(1.15,minV*.53)],
      [-width/2+1.45,depth-1.45],[width/2-1.45,depth-1.45],
      [-width/2+1.5,(minV+maxV)/2],[width/2-1.5,(minV+maxV)/2]];
    if(sign<0)candidates.reverse();
    let planted=0;
    for(const [x,z] of candidates){
      if(planted===2)break;
      const model:VegetationModelId=width>=26&&planted===0&&zone.kind!=='industrial'&&seed%3===0?'palm-tree-a307da':(seed+planted)%2===0?'bush-8bb596':'tropical-fern-bush-c70147';
      const def=catalog.get(model);if(!def)continue;
      const scale=model==='palm-tree-a307da'?.68:1.04+(seed%7)*.08,r=Math.hypot(def.dimensions[0],def.dimensions[2])*scale/2+.20;
      const u1=Math.max(-width/2+r+.12,Math.min(width/2-r-.12,x!)),v1=Math.max(r+.12,Math.min(depth-r-.12,z!)),p=world(u1,v1),shape=square(u1-r,v1-r,u1+r,v1+r);
      if(!clear(shape,true,false,true))continue;
      const height=ground(p).y,plant:Planting={id:'city-lot:'+parcel.id+':'+planted,model,origin:p,height,scale,yaw:(seed%360)*Math.PI/180,clearance:{min:{x:p.x-r,z:p.z-r},max:{x:p.x+r,z:p.z+r}}};
      if(!own.some(p=>p.kind==='lawn'&&footprintsOverlap(shape,p.points,.01)))patch(zone.kind==='residential'?'lawn':'soil',shape);plantFootprints.push(shape);ownedPlants.push(plant);
      planted++;
    }
    register(parcel.id,{signature,patches:own,plants:ownedPlants,parkedBays});
  }
  for(const tile of result.tiles.values())tile.signature=JSON.stringify([tile.patches,tile.plants]);
  return result;
}

const linear=(hex:string)=>[1,3,5].map(i=>{const c=parseInt(hex.slice(i,i+2),16)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});
/** Clip to the actual terrain cells and triangle diagonals at chunk seams.
 * Paint is part of the existing terrain draw; fixed geometry below is the
 * real original Rapier terrain, no decorative parking-floor collider. */
export function cityLotTileMesh(doc:CityDocument,chunk:CompiledChunk,tile:LotTile|undefined){
  if(!tile?.patches.length)return null;
  const pos:number[]=[],rgb:number[]=[],finish:number[]=[],ground=createCityGroundSampler(doc),half=doc.extent/2,c=doc.cellSize;
  const tx0=chunk.tx*CITY_TILE_CELLS,tz0=chunk.tz*CITY_TILE_CELLS;
  for(const patch of tile.patches){
    const style=palette[patch.kind],color=linear(style.color),range=cellRange(doc,patch.points);
    for(let z=Math.max(tz0,range.z0);z<=Math.min(tz0+CITY_TILE_CELLS-1,range.z1);z++)
      for(let x=Math.max(tx0,range.x0);x<=Math.min(tx0+CITY_TILE_CELLS-1,range.x1);x++){
        const x0=x*c-half,z0=z*c-half;
        const a={x:x0,z:z0},b={x:x0+c,z:z0},d={x:x0+c,z:z0+c},e={x:x0,z:z0+c},m={x:x0+c/2,z:z0+c/2};
        // Four centre fan triangles also cover the natural-sand bevel.
        for(const tri of [[a,b,m],[b,d,m],[d,e,m],[e,a,m]]){
          const poly=clipConvex(patch.points,tri);if(Math.abs(area(poly))<1e-6)continue;
          if(area(poly)>0)poly.reverse(); // upward-facing X/Z winding
          for(let i=1;i<poly.length-1;i++)for(const p of [poly[0]!,poly[i]!,poly[i+1]!]){
            const g=ground(p);pos.push(p.x,g.y+style.lift,p.z);rgb.push(...color);finish.push(style.finish);
          }
        }
      }
  }
  return {positions:Float32Array.from(pos),colors:Float32Array.from(rgb),finish:Float32Array.from(finish)};
}
export function appendLotMesh<T extends {positions:Float32Array;colors:Float32Array;finish:Float32Array}>(terrain:T,mesh:ReturnType<typeof cityLotTileMesh>):T{
  if(!mesh?.positions.length)return terrain;
  function join(a:Float32Array,b:Float32Array){const out=new Float32Array(a.length+b.length);out.set(a);out.set(b,a.length);return out;}
  return {...terrain,positions:join(terrain.positions,mesh.positions),colors:join(terrain.colors,mesh.colors),finish:join(terrain.finish,mesh.finish)};
}

/** Ground finish below a custom-map wheel; only the resident tile's small
 * convex patch list, never a full city scan. Markings inherit the pad. */
export function cityLotPatchAt(doc:CityDocument,dressing:LotDressing,q:Point){
  const half=doc.extent/2,span=doc.cellSize*CITY_TILE_CELLS,key=tileKey(Math.floor((q.x+half)/span),Math.floor((q.z+half)/span)),tile=dressing.tiles.get(key);
  if(!tile)return null;
  for(let i=tile.patches.length-1;i>=0;i--){
    const patch=tile.patches[i]!;if(patch.kind==='marking')continue;
    let pos=false,neg=false;
    for(let j=0;j<patch.points.length;j++){const v=signed(patch.points[j]!,patch.points[(j+1)%patch.points.length]!,q);pos||=v>1e-6;neg||=v< -1e-6;if(pos&&neg)break;}
    if(!(pos&&neg))return {surface:(patch.kind==='lawn'?'grass':patch.kind==='soil'?'dirt':patch.kind==='walk'?'concrete':'asphalt') as 'grass'|'dirt'|'concrete'|'asphalt',lift:palette[patch.kind].lift};
  }
  return null;
}
export function cityLotSurfaceAt(doc:CityDocument,dressing:LotDressing,q:Point){
  return cityLotPatchAt(doc,dressing,q)?.surface ?? null;
}
