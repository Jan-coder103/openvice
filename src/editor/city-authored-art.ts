import { decodeOriginalDetail } from './city-detail-codec.ts';
import { emitBuilding, buildingSolids } from '../world/building-art.ts';
import type { Vertex } from '../world/building-art.ts';
import { FINISH, wallFinish } from '../world/surface-finish.ts';
import type { Placement } from './city.ts';

/** Native variable-lot art, not a rescaled sample GLB. The stored recipe
 * is independent of the original plot lookup and remains valid after edits. */
export function facadeMesh(p:Placement,world=true){
  const f=p.authored?.facade;if(!f)throw Error('Missing authored facade.');
  const pos:number[]=[],colors:number[]=[],finish:number[]=[],vertices:number[]=[],indices:number[]=[];
  const transform=([x,y,z]:Vertex):Vertex=>{
    if(!world)return [x,y,z];
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw),a=p.scale;
    return [p.point.x+(x*c+z*s)*a,p.authored!.baseY+y*a,p.point.z+(-x*s+z*c)*a];
  };
  const color=(hex:string)=>[1,3,5].map(i=>{const c=parseInt(hex.slice(i,i+2),16)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});
  emitBuilding(f.kind,f.width,f.depth,f.style,(a,b,c,hex,slot,plaster)=>{
    if(f.pumpsSeparate&&slot?.startsWith('pump-'))return;
    if(hex.length!==7)throw Error('Invalid authored palette.');
    pos.push(...transform(a),...transform(b),...transform(c));const rgb=color(hex);colors.push(...rgb,...rgb,...rgb);
    const v=hex==='#408087'||hex==='#326272'?FINISH.windowDark:plaster?wallFinish(a,b,c):FINISH.plain;
    finish.push(v,v,v);
  });
  for(const s of buildingSolids(f.kind,f.style)){
    const corners:[[number,number],[number,number],[number,number],[number,number]]=[[s.left,s.front],[s.right,s.front],[s.right,s.back],[s.left,s.back]];
    const base=vertices.length/3;
    for(const y of [0,s.height])for(const [x,z] of corners)vertices.push(...transform([x*f.width,y,z*f.depth]));
    for(let i=0;i<4;i++){const j=(i+1)%4;indices.push(base+i,base+j,base+i+4,base+j,base+j+4,base+i+4);}
    indices.push(base+4,base+6,base+5,base+4,base+7,base+6);
  }
  return {positions:Float32Array.from(pos),colors:Float32Array.from(colors),finish:Float32Array.from(finish),waterDepth:0,
    collider:{vertices:Float32Array.from(vertices),indices:Uint32Array.from(indices)}};
}

export function originalDetailMesh(p:Placement,world=true){
  if(!p.authored?.detail)throw Error('Missing original site details.');
  const mesh=decodeOriginalDetail(p.authored.detail);
  if(world){
    for(const vertices of [mesh.positions,mesh.collider?.vertices??new Float32Array(0)])for(let i=0;i<vertices.length;i+=3){vertices[i]!+=p.point.x;vertices[i+1]!+=p.authored.baseY;vertices[i+2]!+=p.point.z;}
  }
  return mesh;
}

export function authoredBoxMesh(p:Placement){
  const vertices:number[]=[],indices:number[]=[],boxes=p.authored?.collisionBoxes??[];
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw),a=p.scale;
  for(const box of boxes){
    const base=vertices.length/3;
    for(const y of [box.min[1],box.max[1]])for(const [x,z] of [[box.min[0],box.min[2]],[box.max[0],box.min[2]],[box.max[0],box.max[2]],[box.min[0],box.max[2]]])
      vertices.push(p.point.x+(x!*c+z!*s)*a,p.authored!.baseY+y*a,p.point.z+(-x!*s+z!*c)*a);
    for(let i=0;i<4;i++){const j=(i+1)%4;indices.push(base+i,base+j,base+i+4,base+j,base+j+4,base+i+4);}
    indices.push(base+4,base+6,base+5,base+4,base+7,base+6);
  }
  return {vertices:Float32Array.from(vertices),indices:Uint32Array.from(indices)};
}
