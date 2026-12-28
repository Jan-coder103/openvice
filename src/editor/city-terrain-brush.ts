import { CITY_TILE_CELLS as N, cityCells, cityTilesPerSide, expandRle, tileKey } from './city.ts';
import type { CityDocument, CityOp, CityTile, Placement } from './city.ts';
import { SURFACES } from './map.ts';
import type { Surface } from './map.ts';
import { roadProfile, roadHalf, edgePath, roadSupported } from './city-road-profiles.ts';
import { PROP_SIZES } from './terrain.ts';
import type { Point } from '../world/island.ts';

export type TerrainMode = 'land' | 'water' | 'raise' | 'lower' | 'smooth' | 'level' | 'slope' | 'paint';
export type Brush = {
  mode: TerrainMode; radius: number; strength: number; falloff: 'soft' | 'hard';
  material: Exclude<Surface,'water'>; target: number; slope: number; direction: number;
};
export type Footprint = { minX: number; minZ: number; maxX: number; maxZ: number };
export type FootprintLookup = (p: Placement) => Footprint | null;
const SIDE=N+1, MAX_TILES=96, MAX_DABS=768;
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const round=(v:number)=>Math.round(v*1000)/1000;
const bounds=(points:readonly Point[],pad=0):Footprint=>({
  minX:Math.min(...points.map(p=>p.x))-pad,maxX:Math.max(...points.map(p=>p.x))+pad,
  minZ:Math.min(...points.map(p=>p.z))-pad,maxZ:Math.max(...points.map(p=>p.z))+pad,
});
const overlaps=(a:Footprint,b:Footprint)=>a.minX<=b.maxX&&a.maxX>=b.minX&&a.minZ<=b.maxZ&&a.maxZ>=b.minZ;
const encode=(grid:readonly number[])=>{
  const pairs:number[]=[];
  for(const n of grid)if(pairs.at(-2)===n)pairs[pairs.length-1]!++;else pairs.push(n,1);
  return pairs;
};
type Edit={tx:number;tz:number;grid:number[];heights:number[];original:CityTile|undefined};
type Support={name:string;box:Footprint};
/** Build support bounds once per stroke, not once per pointer event. Unknown
 * footprints/profiles cannot safely be deformed until F136/F137 resolve them. */
function supportIndex(doc:CityDocument,lookup?:FootprintLookup){
  const half=doc.extent/2, span=N*doc.cellSize, side=cityTilesPerSide(doc);
  const bins=new Map<string,Support[]>();let unknown:string|null=null;let references=0;
  if(doc.roadEdges.length>(doc.originalSource?256:128)||doc.placements.length>(doc.originalSource?2048:512)||doc.parcels.length>512||doc.zones.length>512||doc.roadEdges.reduce((n,r)=>n+r.points.length,0)>4096)
    return {unknown:'large imported infrastructure (full support checks arrive in F136–F138)',at:(_cx:number,_cz:number)=>undefined};
  function add(name:string,box:Footprint){
    if(references>100_000)return;
    const support={name,box};
    for(let z=clamp(Math.floor((box.minZ+half-1e-6)/span),0,side-1);z<=clamp(Math.floor((box.maxZ+half)/span),0,side-1);z++)
      for(let x=clamp(Math.floor((box.minX+half-1e-6)/span),0,side-1);x<=clamp(Math.floor((box.maxX+half)/span),0,side-1);x++){
        if(++references>100_000){unknown='large imported support footprint';return;}
        const key=tileKey(x,z),list=bins.get(key);if(list)list.push(support);else bins.set(key,[support]);
      }
  }
  for(const road of doc.roadEdges){
    if(references>100_000)break;
    if(!roadSupported(road)){unknown='unsupported road '+road.id;continue;}
    const points=edgePath(road),pad=roadHalf(roadProfile(road.profile)!)+.5;
    for(let i=1;i<points.length&&references<=100_000;i++)add('road '+road.id,bounds([points[i-1]!,points[i]!],pad));
  }
  for(const p of doc.placements){
    const legacy=PROP_SIZES[p.assetId.slice(7) as keyof typeof PROP_SIZES];
    const f=lookup?.(p)??(p.assetId.startsWith('legacy:')&&legacy?{minX:-legacy[0]/2,maxX:legacy[0]/2,minZ:-legacy[2]/2,maxZ:legacy[2]/2}:null);
    if(!f){unknown='unknown object '+p.assetId;continue;}
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw),corners:Point[]=[];
    for(const x of [f.minX,f.maxX])for(const z of [f.minZ,f.maxZ])corners.push({x:p.point.x+(x*c+z*s)*p.scale,z:p.point.z+(-x*s+z*c)*p.scale});
    add('object '+p.assetId,bounds(corners,.25));
  }
  for(const p of doc.parcels)add('parcel '+p.id,bounds(p.points,.25));
  for(const z of doc.zones)if(z.kind!=='vegetation')add('zone '+z.id,bounds(z.points,.25));
  if(doc.spawn)add('start point',bounds([doc.spawn],.65));
  return {unknown,at(cx:number,cz:number){
    const x=cx*doc.cellSize-half,z=cz*doc.cellSize-half;
    const box={minX:x,minZ:z,maxX:x+doc.cellSize,maxZ:z+doc.cellSize};
    return bins.get(tileKey(Math.floor(cx/N),Math.floor(cz/N)))?.find(s=>overlaps(s.box,box))?.name;
  }};
}

export type BrushPreview = {positions:Float32Array; blocked:string|null; changedCells:number; tiles:number};
/** Local scratch tiles and a deterministic resampled path. The canonical
 * document is untouched until finish; cancellation simply drops the scratch.
 * All copies of touched seam vertices are written, including water-only tiles. */
export function createTerrainStroke(doc:CityDocument,brush:Brush,anchor:Point,lookup?:FootprintLookup){
  const cells=cityCells(doc),half=doc.extent/2,cell=doc.cellSize,side=cityTilesPerSide(doc);
  const original=new Map(doc.tiles.map(t=>[tileKey(t.tx,t.tz),t]));
  const edits=new Map<string,Edit>(),grids=new Map<string,number[]>(),changed=new Set<number>();
  const support=supportIndex(doc,lookup);
  // v1-compatible migrated cities retain the playable height constraints.
  const floor=Math.max(doc.migratedFrom===1?.08:-4,doc.settings.waterLevel+.08);
  const ceiling=doc.migratedFrom===1?12:64,base=clamp(doc.settings.waterLevel+.25,floor,ceiling);
  const radius=clamp(brush.radius,cell,96),strength=clamp(brush.strength,.05,1);
  const spacing=Math.max(cell*.75,radius*.32);
  let previous:Point|null=null,remaining=spacing,dabs=0,blocked:string|null=null;
  const valid=(x:number,z:number)=>x>=0&&z>=0&&x<cells&&z<cells;
  function surface(cx:number,cz:number){
    if(!valid(cx,cz))return 0;
    const key=tileKey(Math.floor(cx/N),Math.floor(cz/N)),t=original.get(key);
    let g=edits.get(key)?.grid??grids.get(key);
    if(!g&&t){g=expandRle(t.surfaces,N*N);grids.set(key,g);}
    return g?.[(cz%N)*N+cx%N]??0;
  }
  function owners(vx:number,vz:number){
    const result:{tx:number;tz:number;key:string;i:number}[]=[];
    for(const tz of [Math.floor(vz/N),Math.floor((vz-1)/N)])for(const tx of [Math.floor(vx/N),Math.floor((vx-1)/N)]){
      if(tx<0||tz<0||tx>=side||tz>=side)continue;
      const key=tileKey(tx,tz);if(result.some(o=>o.key===key))continue;
      result.push({tx,tz,key,i:(vz-tz*N)*SIDE+vx-tx*N});
    }
    return result;
  }
  function height(vx:number,vz:number){
    if(vx<0||vz<0||vx>cells||vz>cells)return base;
    const tx=Math.min(side-1,Math.floor(vx/N)),tz=Math.min(side-1,Math.floor(vz/N));
    const key=tileKey(tx,tz),t=edits.get(key)??original.get(key);
    if(t)return t.heights[(vz-tz*N)*SIDE+vx-tx*N]!;
    if(vx%N===0||vz%N===0)for(const owner of owners(vx,vz)){
      const other=edits.get(owner.key)??original.get(owner.key);if(other)return other.heights[owner.i]!;
    }
    return base;
  }
  function edit(tx:number,tz:number){
    const key=tileKey(tx,tz);let t=edits.get(key);if(t)return t;
    if(edits.size>=MAX_TILES){blocked='Stroke is too large; use shorter strokes.';return null;}
    const old=original.get(key);
    t={tx,tz,original:old,grid:old?expandRle(old.surfaces,N*N):Array(N*N).fill(0),
      heights:old?[...old.heights]:Array.from({length:SIDE*SIDE},(_,i)=>height(tx*N+i%SIDE,tz*N+Math.floor(i/SIDE)))};
    edits.set(key,t);return t;
  }
  function mark(cx:number,cz:number){
    if(!valid(cx,cz))return;
    changed.add(cz*cells+cx);
    const reason=support.unknown??support.at(cx,cz);
    if(reason)blocked='Protected '+reason+'. Move/remove it before sculpting.';
  }
  function writeSurface(cx:number,cz:number,s:number){
    if(s===surface(cx,cz))return;
    mark(cx,cz);
    if(blocked)return;
    const t=edit(Math.floor(cx/N),Math.floor(cz/N));
    if(t)t.grid[(cz%N)*N+cx%N]=s;
  }
  function dryVertex(x:number,z:number){
    return surface(x-1,z-1)!==0||surface(x,z-1)!==0||surface(x-1,z)!==0||surface(x,z)!==0;
  }
  function writeHeight(x:number,z:number,y:number){
    if(y===height(x,z))return;
    // A changed vertex affects all adjacent dry triangles, not just its
    // containing tile or brush centre. Test support before writing any copy.
    for(const cz of [z-1,z])for(const cx of [x-1,x])if(surface(cx,cz)!==0)mark(cx,cz);
    if(blocked)return;
    for(const o of owners(x,z)){
      // Do not allocate a completely absent water neighbour solely to save
      // a duplicate; on future creation it borrows this seam. Existing
      // water tiles must still get the exact same height.
      if(!original.has(o.key)&&!edits.has(o.key))continue;
      const t=edit(o.tx,o.tz);if(t)t.heights[o.i]=y;
    }
  }
  const weight=(d:number)=>d>radius?0:brush.falloff==='hard'?1:Math.max(0,1-(d/radius)**2)**2;
  const surfaceIndex=SURFACES.indexOf(brush.material);
  function dab(p:Point){
    if(blocked)return;
    if(++dabs>MAX_DABS){blocked='Stroke is too long; use shorter strokes.';return;}
    if(floor>ceiling){blocked='Water level is incompatible with this terrain format.';return;}
    const gx=(p.x+half)/cell,gz=(p.z+half)/cell,r=radius/cell;
    const minX=Math.max(0,Math.floor(gx-r)),maxX=Math.min(cells,Math.ceil(gx+r));
    const minZ=Math.max(0,Math.floor(gz-r)),maxZ=Math.min(cells,Math.ceil(gz+r));
    if(brush.mode==='land'||brush.mode==='water'||brush.mode==='paint'){
      for(let z=minZ;z<maxZ&&!blocked;z++)for(let x=minX;x<maxX&&!blocked;x++){
        if(Math.hypot((x+.5-gx)*cell,(z+.5-gz)*cell)>radius)continue;
        const old=surface(x,z);
        if(brush.mode==='land'&&old===0){
          writeSurface(x,z,surfaceIndex);
          if(blocked)break;
          for(const vz of [z,z+1])for(const vx of [x,x+1])if(height(vx,vz)<floor)writeHeight(vx,vz,base);
        }else if(brush.mode==='water'&&old!==0)writeSurface(x,z,0);
        else if(brush.mode==='paint'&&old!==0)writeSurface(x,z,surfaceIndex);
      }
      return;
    }
    // Read a frozen neighbourhood for this dab: smoothing is simultaneous
    // (not scan-order-dependent). Empty water never contributes a height.
    const writes:{x:number;z:number;y:number}[]=[];
    const angle=brush.direction*Math.PI/180;
    for(let z=minZ;z<=maxZ;z++)for(let x=minX;x<=maxX;x++){
      const w=weight(Math.hypot((x-gx)*cell,(z-gz)*cell));if(!w||!dryVertex(x,z))continue;
      const y=height(x,z);
      let next=y;
      switch(brush.mode){
        case 'raise':next=y+2*strength*w;break;
        case 'lower':next=y-2*strength*w;break;
        case 'level':next=y+(brush.target-y)*strength*w;break;
        case 'slope':{
          const target=brush.target+((x*cell-half-anchor.x)*Math.cos(angle)+(z*cell-half-anchor.z)*Math.sin(angle))*brush.slope/100;
          next=y+(target-y)*strength*w;break;
        }
        case 'smooth':{
          let sum=0,count=0;
          for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
            if(!dryVertex(x+dx,z+dz))continue;sum+=height(x+dx,z+dz);count++;
          }
          if(count)next=y+(sum/count-y)*strength*w;
          break;
        }
      }
      const result=clamp(round(next),floor,ceiling);
      if(result!==y)writes.push({x,z,y:result});
    }
    for(const {x,z,y} of writes){writeHeight(x,z,y);if(blocked)break;}
  }
  function append(p:Point){
    if(blocked)return;
    if(!Number.isFinite(p.x)||!Number.isFinite(p.z))return;
    if(!previous){dab(p);previous={...p};return;}
    const start=previous,dx=p.x-start.x,dz=p.z-start.z,distance=Math.hypot(dx,dz);
    for(let traveled=remaining;traveled<=distance+1e-8&&!blocked;traveled+=spacing){
      dab({x:start.x+dx*traveled/distance,z:start.z+dz*traveled/distance});
    }
    if(distance>0)remaining=((remaining-distance)%spacing+spacing)%spacing||spacing;
    previous={...p};
  }
  function finish():{ops:CityOp[];blocked:string|null;changedCells:number}{
    if(blocked)return {ops:[],blocked,changedCells:changed.size};
    const ops:CityOp[]=[];
    for(const t of edits.values()){
      const surfaces=encode(t.grid);
      if(t.original&&t.original.heights.every((v,i)=>v===t.heights[i])&&expandRle(t.original.surfaces,N*N).every((v,i)=>v===t.grid[i]))continue;
      // Empty newly authored v2 tiles return to implicit water. Keep
      // migrated v1 height data and pre-existing water-only imported tiles.
      if(!t.grid.some(n=>n!==0)){
        if(!t.original)continue;
        if(doc.migratedFrom!==1&&t.original.surfaces.some((n,i)=>i%2===0&&n!==0)){
          ops.push({kind:'tile',tx:t.tx,tz:t.tz,tile:null});continue;
        }
      }
      ops.push({kind:'tile',tx:t.tx,tz:t.tz,tile:{tx:t.tx,tz:t.tz,surfaces,heights:t.heights}});
    }
    return {ops,blocked:null,changedCells:changed.size};
  }
  function preview():BrushPreview{
    // Wire triangles show the proposed surface; removals/blockers are shown
    // on the original plane. Bounded by MAX_TILES and the brush footprint.
    const positions:number[]=[];
    for(const index of changed){
      const x=index%cells,z=Math.floor(index/cells);
      const vertex=(vx:number,vz:number)=>{
        const proposed=height(vx,vz);
        return [vx*cell-half,(surface(x,z)===0?Math.max(proposed,doc.settings.waterLevel):proposed)+.09,vz*cell-half];
      };
      const a=vertex(x,z),b=vertex(x+1,z),c=vertex(x,z+1),d=vertex(x+1,z+1);
      positions.push(...a,...c,...b,...b,...c,...d);
    }
    return {positions:Float32Array.from(positions),blocked,changedCells:changed.size,tiles:edits.size};
  }
  return {append,finish,preview,blocked:()=>blocked};
}
