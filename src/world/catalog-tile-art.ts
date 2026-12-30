import { publicAssetUrl } from '../assets/public-url.ts';
import metadata from '../assets/catalog-prefab-bounds.json' with { type: 'json' };
import placements from './catalog-placement-data.json' with { type: 'json' };
import type { Vertex } from './building-art.ts';
import type { Bounds } from './island.ts';

// The reviewed exporter produces static, non-indexed Float32 triangle lists.
// This CPU-only reader keeps the existing tile clipping, TSL finish, rain-cover
// and cutaway paths, without a second Three renderer or a generated-art fallback.
export type CatalogMeshPart = { name: string; positions: Float32Array; colors: Float32Array; normals: Float32Array };
type Slot = CatalogMeshPart;
type Placement = { id: string; path: string; family: string; position: number[];
  finishRuns?: Record<string, number[][]> };
export type CatalogFace = { verts: readonly Vertex[]; color: readonly number[]; finish: number; slot?: string };
export type CatalogTileArt = readonly CatalogFace[];
const registry = metadata as Record<string, { min: number[]; max: number[]; bytes: number; category: string }>;
const sources = placements as Placement[];
const intersects = (bounds: Bounds, placement: Placement) => {
  const {min,max}=registry[placement.id]!;
  const [x,,z]=placement.position as [number,number,number];
  // Include exact seam contacts; the existing triangle clipper owns boundaries.
  return x+max[0]!>=bounds.min.x && x+min[0]!<=bounds.max.x && z+max[2]!>=bounds.min.z && z+min[2]!<=bounds.max.z;
};
const MAGIC=0x46546c67, JSON_CHUNK=0x4e4f534a, BIN_CHUNK=0x004e4942;
type Gltf = { nodes: {name?: string; mesh?: number; translation?: unknown; rotation?: unknown; scale?: unknown; matrix?: unknown}[];
  meshes: {primitives: {mode: number; attributes: {POSITION: number; COLOR_0: number; NORMAL: number}; indices?: number}[]}[];
  accessors: {bufferView: number; componentType: number; count: number; type: string; byteOffset?: number; sparse?: unknown}[];
  bufferViews: {buffer: number; byteOffset?: number; byteLength: number; byteStride?: number}[] };
export function decodeCatalogTriangles(bytes: ArrayBuffer): readonly Slot[] {
  const view=new DataView(bytes);
  if(bytes.byteLength<28||view.getUint32(0,true)!==MAGIC||view.getUint32(4,true)!==2||view.getUint32(8,true)!==bytes.byteLength||view.getUint32(16,true)!==JSON_CHUNK) throw new Error('Invalid catalog GLB header');
  const jsonLength=view.getUint32(12,true), binary=20+jsonLength+8;
  if(binary>bytes.byteLength||view.getUint32(binary-4,true)!==BIN_CHUNK||binary+view.getUint32(binary-8,true)!==bytes.byteLength) throw new Error('Invalid catalog GLB chunks');
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,jsonLength))) as Gltf;
  const attribute=(index: number) => {
    const a=doc.accessors[index]!, b=doc.bufferViews[a.bufferView]!;
    const offset=(b.byteOffset??0)+(a.byteOffset??0),length=a.count*12;
    if(a.componentType!==5126||a.type!=='VEC3'||a.sparse||b.buffer!==0||(b.byteStride??12)!==12||offset<0||length<0||offset+length>bytes.byteLength-binary||(a.byteOffset??0)+length>b.byteLength||offset%4!==0) throw new Error('Unsupported reviewed catalog attribute');
    return new Float32Array(bytes,binary+offset,a.count*3);
  };
  const result: Slot[]=[];
  for(const node of doc.nodes) {
    if(node.mesh===undefined)continue;
    if(!node.name||node.translation||node.rotation||node.scale||node.matrix)throw new Error('Unexpected catalog mesh transform');
    const primitives=doc.meshes[node.mesh]!.primitives;
    if(primitives.length!==1)throw new Error('Unexpected catalog primitive count');
    const p=primitives[0]!;
    if(p.mode!==4||p.indices!==undefined)throw new Error('Unexpected catalog topology');
    const positions=attribute(p.attributes.POSITION),colors=attribute(p.attributes.COLOR_0),normals=attribute(p.attributes.NORMAL);
    if(positions.length!==colors.length||positions.length!==normals.length||positions.length%9!==0)throw new Error('Invalid catalog triangle list');
    result.push({name:node.name,positions,colors,normals});
  }
  if(!result.length)throw new Error('Empty catalog GLB');
  return result;
}

// The original authored tile palette uses the exact IEC transfer, whereas
// Three's exporter uses a close approximation. Recover the original 8-bit
// palette channels before the usual tile shader and packing.
const paletteChannels=new Map<number,number>();
function tileColor(value: number): number {
  const cached=paletteChannels.get(value);if(cached!==undefined)return cached;
  const s=value<=.0031308?12.92*value:1.055*Math.pow(value,1/2.4)-.055;
  const c=Math.round(s*255)/255;
  const result=c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
  if(paletteChannels.size<512)paletteChannels.set(value,result);
  return result;
}
function facesFor(placement: Placement, parts: readonly Slot[], bounds: Bounds, result: CatalogFace[]): void {
  const [x,y,z]=placement.position as [number,number,number];
  for(const part of parts){
    const finish=Number(/(?:^|-)finish-(\d+)$/.exec(part.name)?.[1]??0);
    const upper=part.name.startsWith('upper')?placement.id.replace('procedural-skyline-',''):
      placement.id==='procedural-warehouse-shell'&&part.name==='roof'?'portside-warehouse':undefined;
    const runs=placement.finishRuns?.[part.name];let run=0,remaining=runs?.[0]?.[0]??0;
    const vertex=(i:number):Vertex=>[part.positions[i]!+x,part.positions[i+1]!+y,part.positions[i+2]!+z];
    for(let i=0;i<part.positions.length;i+=9){
      const value=runs?runs[run]![1]!:finish;
      if(runs&&--remaining===0){run++;remaining=runs[run]?.[0]??0;}
      const p=part.positions;
      if(Math.min(p[i]!,p[i+3]!,p[i+6]!)+x>bounds.max.x||Math.max(p[i]!,p[i+3]!,p[i+6]!)+x<bounds.min.x||Math.min(p[i+2]!,p[i+5]!,p[i+8]!)+z>bounds.max.z||Math.max(p[i+2]!,p[i+5]!,p[i+8]!)+z<bounds.min.z)continue;
      const a=vertex(i),b=vertex(i+3),c=vertex(i+6);
      // Authored top faces of the rescue-ship deck and the hangar's north
      // roof slope were wound downward, so single-sided tile material
      // culled them (half-transparent ship, half-missing roof). Flip those
      // down-facing triangles back up at ingestion; the GLBs stay as-is.
      const flipDownTop=(placement.id==='procedural-coast-guard-rescue-ship'
        ||placement.id==='procedural-coast-guard-hangar'
        ||placement.id==='procedural-airport-hangar'
        ||placement.id==='procedural-village-chapel')&&part.normals[i+1]!<-.5;
      // The rescue-ship hull shell below the deck is wound inside-out
      // as a whole, not just its deck: flip hull faces whose stored
      // normal points toward the ship centre line.
      const shipHullInward=placement.id==='procedural-coast-guard-rescue-ship'
        &&Math.max(p[i+1]!,p[i+4]!,p[i+7]!)<2
        &&part.normals[i]!*((p[i]!+p[i+3]!+p[i+6]!)/3)
          +part.normals[i+2]!*((p[i+2]!+p[i+5]!+p[i+8]!)/3)<0;
      // Hangar roof (local y>=7, above the 7 m walls) rides the cutaway
      // slot so it disappears while the player is inside, like the
      // Portside warehouse roof.
      const hangarRoof=placement.id==='procedural-coast-guard-hangar'
        &&Math.min(p[i+1]!,p[i+4]!,p[i+7]!)>=6.9;
      const slot=hangarRoof?'coast-guard-hangar':upper;
      result.push({verts:flipDownTop||shipHullInward?[a,c,b]:[a,b,c],color:[tileColor(part.colors[i]!),tileColor(part.colors[i+1]!),tileColor(part.colors[i+2]!)],finish:value,...(slot?{slot:`skyline-upper:${slot}`}:{})});
    }
    if(runs&&run!==runs.length)throw new Error(`Catalog finish count mismatch: ${placement.id}/${part.name}`);
  }
}

const cache=new Map<string, {parts: readonly Slot[]; bytes: number}>();
const pending=new Map<string,Promise<readonly Slot[]>>();
const CACHE_BYTES=8*1024*1024;let retainedBytes=0;
function touch(id:string){const entry=cache.get(id);if(entry){cache.delete(id);cache.set(id,entry);}return entry?.parts;}
function retain(id:string,parts:readonly Slot[],bytes:number){
  while(cache.size&&retainedBytes+bytes>CACHE_BYTES){const [key,entry]=cache.entries().next().value!;retainedBytes-=entry.bytes;cache.delete(key);}
  if(bytes<=CACHE_BYTES){cache.set(id,{parts,bytes});retainedBytes+=bytes;}return parts;
}
async function load(placement:Pick<Placement,'id'|'path'>):Promise<readonly Slot[]>{
  const cached=touch(placement.id);if(cached)return cached;
  const previous=pending.get(placement.id);if(previous)return previous;
  const promise=(async()=>{
    const response=await fetch(publicAssetUrl(placement.path));if(!response.ok)throw new Error(`Catalog asset unavailable: ${placement.id}`);
    const bytes=await response.arrayBuffer();if(bytes.byteLength!==registry[placement.id]!.bytes) throw new Error(`Catalog asset size mismatch: ${placement.id}`);
    return retain(placement.id,decodeCatalogTriangles(bytes),bytes.byteLength);
  })().finally(()=>pending.delete(placement.id));
  pending.set(placement.id,promise);return promise;
}
/** Demand-only asset access, outside tile activation; no whole-world preload. */
export async function prepareCatalogTileArt(bounds:Bounds):Promise<CatalogTileArt>{
  const relevant=sources.filter(p=>intersects(bounds,p));
  const lists=await Promise.all(relevant.map(load));const result:CatalogFace[]=[];
  for(const [index,p] of relevant.entries())facesFor(p,lists[index]!,bounds,result);
  return result;
}
// Node-only test reads. Build the path from this module's file path instead of
// a relative asset URL pattern, which Vite would expand into hashed copies of
// every public GLB under dist/assets (the game fetches public/models instead).
function readPublicAssetForTests(relativePath:string):Uint8Array{
  const node=(globalThis as {process?:{getBuiltinModule?(name:string):unknown}}).process;
  const fs=node?.getBuiltinModule?.('node:fs') as {readFileSync(path:string):Uint8Array}|undefined;
  const url=node?.getBuiltinModule?.('node:url') as {fileURLToPath(url:string):string}|undefined;
  const path=node?.getBuiltinModule?.('node:path') as {dirname(path:string):string;join(...parts:string[]):string}|undefined;
  if(!fs||!url||!path)throw new Error('Catalog model has not been prepared');
  return fs.readFileSync(path.join(path.dirname(url.fileURLToPath(import.meta.url)),'..','..','public',relativePath));
}
/** Node geometry fixtures retain the existing synchronous public mesh API. */
export function catalogTileArtForTests(bounds:Bounds, family?: string):CatalogTileArt{
  const result:CatalogFace[]=[];
  for(const placement of sources){if(family && placement.family!==family || !intersects(bounds,placement))continue;
    let parts=touch(placement.id);
    if(!parts){
      const raw=readPublicAssetForTests(placement.path);
      const bytes=Uint8Array.from(raw).buffer;parts=retain(placement.id,decodeCatalogTriangles(bytes),bytes.byteLength);
    }
    facesFor(placement,parts,bounds,result);
  }
  return result;
}

/** Same approved source and bounded cache for non-tile fixture/room art. */
export function loadCatalogMesh(id: string): Promise<readonly CatalogMeshPart[]> {
  const model=registry[id];
  if(!model)throw new Error(`Unknown catalog prefab: ${id}`);
  return load({id,path:`models/${model.category}/${id}.glb`});
}

export function loadCatalogMeshForTests(id:string):readonly CatalogMeshPart[] {
  const cached=touch(id);if(cached)return cached;
  const model=registry[id];if(!model)throw new Error(`Unknown catalog prefab: ${id}`);
  const bytes=Uint8Array.from(readPublicAssetForTests(`models/${model.category}/${id}.glb`)).buffer;
  if(bytes.byteLength!==model.bytes)throw new Error(`Catalog asset size mismatch: ${id}`);
  return retain(id,decodeCatalogTriangles(bytes),bytes.byteLength);
}
