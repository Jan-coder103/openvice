import type { EditorCatalog } from '../assets/catalog.ts';
import type { StaticTriangleMesh } from '../core/index.ts';
import type { CityDocument, Placement } from './city.ts';
import { CITY_TILE_CELLS } from './city.ts';
import { cityGround } from './city-view-data.ts';
import { footprintCorners, objectEntry, objectSourceScale } from './city-objects.ts';
import { authoredBoxMesh, facadeMesh, originalDetailMesh } from './city-authored-art.ts';
import { playPlacementKind } from './city-traffic.ts';
import type { Point } from '../world/island.ts';

/** The editor's actual source pivot and fitted legacy alias transform. */
export function cityPlacementPose(doc:CityDocument,catalog:EditorCatalog,p:Placement){
  const entry=objectEntry(catalog,p.assetId)!;
  const ground=cityGround(doc,p.point);
  const draft=ground.surface==='water'?Math.min(.4,entry.dimensions[1]*.16):0;
  const y=p.authored?.baseY??(ground.y-draft+(p.role==='road-fixture'?.195:.025));
  const sourceScale=objectSourceScale(p.assetId),axis=p.authored?.axisScale??[1,1,1];
  const scale:[number,number,number]=[sourceScale[0]*axis[0]*p.scale,sourceScale[1]*axis[1]*p.scale,sourceScale[2]*axis[2]*p.scale];
  const origin=p.assetId.startsWith('legacy:')?[0,0,0]:entry.origin;
  const ox=-origin[0]!*scale[0],oy=-origin[1]!*scale[1],oz=-origin[2]!*scale[2],c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  return {entry,y,scale,position:[p.point.x+ox*c+oz*s,y+oy,p.point.z-ox*s+oz*c] as [number,number,number]};
}

/** Keep all placements overlapping the resident five-by-five terrain neighborhood.
 * Unlike a nearest-N cap this cannot silently discard nearby art in dense streets. */
export function cityPlayPlacements(doc:CityDocument,catalog:EditorCatalog,center:Point){
  const span=CITY_TILE_CELLS*doc.cellSize,half=doc.extent/2;
  const x=Math.floor((center.x+half)/span),z=Math.floor((center.z+half)/span);
  const minX=(x-2)*span-half-32,maxX=(x+3)*span-half+32,minZ=(z-2)*span-half-32,maxZ=(z+3)*span-half+32;
  return doc.placements.flatMap(p=>{
    const entry=objectEntry(catalog,p.assetId),b=p.authored?.detail?.bounds;
    if(!b&&!p.authored?.facade&&entry?.source.kind!=='model')return [];
    const corners=b?[
      {x:p.point.x+b[0],z:p.point.z+b[2]},{x:p.point.x+b[1],z:p.point.z+b[3]}
    ]:footprintCorners(catalog,p);
    const loX=Math.min(...corners.map(v=>v.x)),hiX=Math.max(...corners.map(v=>v.x)),loZ=Math.min(...corners.map(v=>v.z)),hiZ=Math.max(...corners.map(v=>v.z));
    if(hiX<minX||loX>maxX||hiZ<minZ||loZ>maxZ)return [];
    return [{p,d:Math.hypot(Math.max(0,loX-center.x,center.x-hiX),Math.max(0,loZ-center.z,center.z-hiZ))}];
  }).sort((a,b)=>a.d-b.d||a.p.id.localeCompare(b.p.id));
}

function uprightBox(corners:Point[],bottom:number,top:number):StaticTriangleMesh{
  const vertices:number[]=[],indices:number[]=[];
  for(const y of [bottom,top])for(const p of corners)vertices.push(p.x,y,p.z);
  for(let i=0;i<4;i++){const j=(i+1)%4;indices.push(i,j,4+j,i,4+j,4+i);}
  indices.push(4,5,6,4,6,7);
  return {vertices:Float32Array.from(vertices),indices:Uint32Array.from(indices)};
}
/** Same object collision for Play and editor inspection, not art bounding boxes.
 * Drivable actors use a cuboid in Play; the debug preview outlines that cuboid. */
export function cityPlacementCollider(doc:CityDocument,catalog:EditorCatalog,p:Placement,drivable=false):StaticTriangleMesh|null{
  if(p.authored?.detail)return originalDetailMesh(p).collider;
  if(p.authored?.facade)return facadeMesh(p).collider;
  const entry=objectEntry(catalog,p.assetId);if(!entry)return null;
  const kind=playPlacementKind(catalog,p),{y,scale}=cityPlacementPose(doc,catalog,p);
  if(drivable&&kind==='drivable'){
    const w=entry.dimensions[0]*scale[0]/2,l=entry.dimensions[2]*scale[2]/2,h=entry.dimensions[1]*scale[1],c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    const corners=[[-w,-l],[w,-l],[w,l],[-w,l]].map(([x,z])=>({x:p.point.x+x!*c+z!*s,z:p.point.z-x!*s+z!*c}));
    return uprightBox(corners,y+.04,y+h+.04);
  }
  if(p.authored?.collisionBoxes)return authoredBoxMesh(p);
  if(kind!=='solid'&&kind!=='drivable'&&entry.category!=='vegetation')return null;
  const corners=entry.category==='vegetation'&&kind!=='solid'?footprintCorners(catalog,{...p,scale:p.scale*.12}):footprintCorners(catalog,p);
  const height=Math.max(.4,entry.dimensions[1]*scale[1]);
  return uprightBox(corners,y-.1,y+height);
}
export function combineCityColliders(meshes:readonly (StaticTriangleMesh|null)[]):StaticTriangleMesh|null{
  let nv=0,ni=0;for(const m of meshes)if(m){nv+=m.vertices.length;ni+=m.indices.length;}
  if(!ni)return null;
  const vertices=new Float32Array(nv),indices=new Uint32Array(ni);let v=0,i=0;
  for(const m of meshes)if(m){vertices.set(m.vertices,v);for(const n of m.indices)indices[i++]=n+v/3;v+=m.vertices.length;}
  return {vertices,indices};
}
