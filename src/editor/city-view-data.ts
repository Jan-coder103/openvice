import { CITY_TILE_CELLS, cityCells, expandRle, tileAt, tileKey } from './city.ts';
import type { CityDocument, CityOp, CityTile } from './city.ts';
import type { CompiledChunk } from './city-compiler.ts';
import { EDGE, MAP_CELLS, createIslandDraft, readIslandJSON, SURFACES } from './map.ts';
import type { IslandDraft, PropKind, Surface } from './map.ts';
import type { Point } from '../world/island.ts';
import { FINISH } from '../world/surface-finish.ts';
import { coastVertexY, coastCellY, citySurfaceId, citySurfaceIndex } from './city-coast.ts';

/** Use the exact triangle interpolation of the compiler, including signed heights. */
export function cityGround(doc: CityDocument, p: Point, lookup:(tx:number,tz:number)=>CityTile|undefined=(tx,tz)=>tileAt(doc,tx,tz), cell?:(cx:number,cz:number)=>number): { surface: Surface; y: number } {
  const x = (p.x + doc.extent / 2) / doc.cellSize, z = (p.z + doc.extent / 2) / doc.cellSize;
  const cx = Math.floor(x), cz = Math.floor(z);
  const water = { surface: 'water' as const, y: doc.settings.waterLevel };
  if (cx < 0 || cz < 0 || cx >= cityCells(doc) || cz >= cityCells(doc)) return water;
  const tx = Math.floor(cx / CITY_TILE_CELLS), tz = Math.floor(cz / CITY_TILE_CELLS);
  const tile = lookup(tx,tz);
  if (!tile) return water;
  const lx = cx % CITY_TILE_CELLS, lz = cz % CITY_TILE_CELLS;
  let index=lz*CITY_TILE_CELLS+lx, surface:Surface='water';
  for(let i=0;i<tile.surfaces.length;i+=2){const count=tile.surfaces[i+1]!;if(index<count){surface=SURFACES[tile.surfaces[i]!]!;break;}index-=count;}
  if (surface === 'water') return water;
  const i = lz * (CITY_TILE_CELLS + 1) + lx, u = x - cx, v = z - cz;
  // The compiler applies this same seam-local derived beach bevel.
  const lookupCell=surface==='sand'&&doc.migratedFrom!==1?(cell??((x:number,z:number)=>citySurfaceId(doc,x,z,lookup))):null;
  const height=(vx:number,vz:number,y:number)=>lookupCell?coastVertexY(doc,vx,vz,y,lookupCell):y;
  const A=tile.heights[i]!,B=tile.heights[i+1]!,C=tile.heights[i+CITY_TILE_CELLS+1]!,D=tile.heights[i+CITY_TILE_CELLS+2]!;
  const a=height(cx,cz,A),b=height(cx+1,cz,B),c=height(cx,cz+1,C),d=height(cx+1,cz+1,D);
  if(a===A&&b===B&&c===C&&d===D)return {surface,y:u+v<=1?a+u*(b-a)+v*(c-a):d+(1-u)*(c-d)+(1-v)*(b-d)};
  return {surface,y:coastCellY(u,v,[a,b,c,d],[A,B,C,D])};
}

/** Immutable tile lookup for a bounded editor transaction. */
export function createCityGroundSampler(doc:CityDocument){
  const tiles=new Map(doc.tiles.map(t=>[tileKey(t.tx,t.tz),t]));
  const lookup=(tx:number,tz:number)=>tiles.get(tileKey(tx,tz));
  const cell=citySurfaceIndex(doc,lookup);
  return (p:Point)=>cityGround(doc,p,lookup,cell);
}

const linear = (hex: string) => [1,3,5].map(i => {
  const c = parseInt(hex.slice(i,i+2),16)/255;
  return c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
});
// Match the original game's authored surface palette before its shared shader.
const colors=['#68cfc0','#f0d4a0','#93b177','#b99568','#525c62','#cbc2ae'].map(linear);
const finishes = [FINISH.plain,FINISH.sand,FINISH.grass,FINISH.dirt,FINISH.asphalt,FINISH.concrete];
export function cityChunkSurface(chunk: CompiledChunk) {
  const rgb = new Float32Array(chunk.positions.length), finish = new Float32Array(chunk.positions.length/3);
  for (let i=0;i<chunk.surfaces.length;i++) {
    const s=chunk.surfaces[i]!, c=colors[s]!;
    for(let n=0;n<3;n++) { rgb.set(c,i*9+n*3); finish[i*3+n]=finishes[s]!; }
  }
  return {positions:chunk.positions,colors:rgb,finish,waterDepth:0,collider:chunk.collider};
}

export function cityWater(doc: CityDocument) {
  const e=doc.extent/2+Math.max(180,doc.extent), y=doc.settings.waterLevel;
  return {positions:Float32Array.from([-e,y,-e,-e,y,e,e,y,-e,e,y,-e,-e,y,e,e,y,e]),
    colors:Float32Array.from(Array.from({length:6},()=>colors[0]!).flat()),waterDepth:.53,collider:null};
}

/** Bounded overview geometry, one representative land cell per 4x4 block.
 * Detail replaces these blocks near the camera; never used for collision. */
export function cityOverview(doc:CityDocument, detail:ReadonlySet<string>, step=4) {
  const pos:number[]=[], rgb:number[]=[],finish:number[]=[];
  const lookup=citySurfaceIndex(doc);
  const cell=doc.cellSize, half=doc.extent/2, side=CITY_TILE_CELLS+1;
  for(const tile of doc.tiles) {
    if(detail.has(tileKey(tile.tx,tile.tz)))continue;
    const grid=expandRle(tile.surfaces,CITY_TILE_CELLS**2);
    for(let z=0;z<CITY_TILE_CELLS;z+=step)for(let x=0;x<CITY_TILE_CELLS;x+=step) {
      const counts=new Array<number>(SURFACES.length).fill(0);
      for(let dz=0;dz<step;dz++)for(let dx=0;dx<step;dx++)counts[grid[(z+dz)*CITY_TILE_CELLS+x+dx]!]!++;
      const most=counts.slice(1).reduce((a,b,i)=>b>counts[a]!?i+1:a,1);
      if(!most || counts[most]===0)continue;
      function stamp(x:number,z:number,step:number,material:number){
        const x0=-half+(tile.tx*CITY_TILE_CELLS+x)*cell,z0=-half+(tile.tz*CITY_TILE_CELLS+z)*cell;
        const size=step*cell, raw=(dx:number,dz:number)=>tile.heights[(z+dz)*side+x+dx]!,
          h=(dx:number,dz:number)=>coastVertexY(doc,tile.tx*CITY_TILE_CELLS+x+dx,tile.tz*CITY_TILE_CELLS+z+dz,raw(dx,dz),lookup);
        const a=[x0,h(0,0),z0],b=[x0+size,h(step,0),z0],c=[x0,h(0,step),z0+size],d=[x0+size,h(step,step),z0+size];
        if(step===1&&(a[1]!==raw(0,0)||b[1]!==raw(1,0)||c[1]!==raw(0,1)||d[1]!==raw(1,1))){
          const m=[x0+size/2,(raw(1,0)+raw(0,1))/2,z0+size/2];
          pos.push(...a,...c,...m,...c,...d,...m,...d,...b,...m,...b,...a,...m);
          for(let i=0;i<12;i++){rgb.push(...colors[material]!);finish.push(finishes[material]!);}
        }else{
          pos.push(...a,...c,...b,...b,...c,...d);
          for(let i=0;i<6;i++){rgb.push(...colors[material]!);finish.push(finishes[material]!);}
        }
      }
      // Only mixed shore blocks are emitted at full cell detail; offshore
      // overview cells never cover water just because one neighbour is dry.
      if(counts[0]){for(let dz=0;dz<step;dz++)for(let dx=0;dx<step;dx++){
        const material=grid[(z+dz)*CITY_TILE_CELLS+x+dx]!;if(material)stamp(x+dx,z+dz,1,material);
      }}else stamp(x,z,step,most);
    }
  }
  return {positions:Float32Array.from(pos),colors:Float32Array.from(rgb),finish:Float32Array.from(finish),waterDepth:0,collider:null};
}

export function detailTileKeys(doc:CityDocument,target:Point,limit=25):string[]{
  const span=CITY_TILE_CELLS*doc.cellSize, half=doc.extent/2;
  return doc.tiles.filter(t=>t.surfaces.some((n,i)=>i%2===0&&n!==0))
    .map(t=>({key:tileKey(t.tx,t.tz),d:Math.hypot((t.tx+.5)*span-half-target.x,(t.tz+.5)*span-half-target.z)}))
    .sort((a,b)=>a.d-b.d||a.key.localeCompare(b.key)).slice(0,limit).map(t=>t.key).sort();
}

/** F134 minimal land stamp to make the editing shell usable. Shape brushes,
 * strokes, leveling and infrastructure conflict resolution are F135. */
export function starterLandOps(doc:CityDocument,p:Point,radius:number):CityOp[]{
  const half=doc.extent/2, cells=cityCells(doc), cell=doc.cellSize;
  const edits=new Map<string,{tx:number;tz:number;grid:number[];heights:number[]}>();
  for(let cz=Math.max(0,Math.floor((p.z-radius+half)/cell));cz<Math.min(cells,Math.ceil((p.z+radius+half)/cell));cz++)
    for(let cx=Math.max(0,Math.floor((p.x-radius+half)/cell));cx<Math.min(cells,Math.ceil((p.x+radius+half)/cell));cx++){
      if(Math.hypot((cx+.5)*cell-half-p.x,(cz+.5)*cell-half-p.z)>radius)continue;
      const tx=Math.floor(cx/CITY_TILE_CELLS),tz=Math.floor(cz/CITY_TILE_CELLS),key=tileKey(tx,tz);
      let edit=edits.get(key);
      if(!edit){
        const old=tileAt(doc,tx,tz);
        // Borrow existing neighbouring seam heights rather than introducing discontinuities.
        const heights=old?[...old.heights]:Array.from({length:(CITY_TILE_CELLS+1)**2},(_,i)=>{
          const vx=tx*CITY_TILE_CELLS+i%(CITY_TILE_CELLS+1),vz=tz*CITY_TILE_CELLS+Math.floor(i/(CITY_TILE_CELLS+1));
          for(const [nx,nz] of [[tx-1,tz],[tx+1,tz],[tx,tz-1],[tx,tz+1],[tx-1,tz-1],[tx+1,tz-1],[tx-1,tz+1],[tx+1,tz+1]] as const){
            const lx=vx-nx*CITY_TILE_CELLS,lz=vz-nz*CITY_TILE_CELLS,neighbour=tileAt(doc,nx,nz);
            if(neighbour&&lx>=0&&lx<=CITY_TILE_CELLS&&lz>=0&&lz<=CITY_TILE_CELLS)return neighbour.heights[lz*(CITY_TILE_CELLS+1)+lx]!;
          }
          return Math.max(.25,doc.settings.waterLevel+.25);
        });
        edit={tx,tz,grid:old?expandRle(old.surfaces,CITY_TILE_CELLS**2):Array(CITY_TILE_CELLS**2).fill(0),heights}; edits.set(key,edit);
      }
      const i=(cz%CITY_TILE_CELLS)*CITY_TILE_CELLS+cx%CITY_TILE_CELLS;
      const lx=cx%CITY_TILE_CELLS,lz=cz%CITY_TILE_CELLS,side=CITY_TILE_CELLS+1,j=lz*side+lx;
      if(edit.grid[i]===0&&[j,j+1,j+side,j+side+1].every(v=>edit.heights[v]!>doc.settings.waterLevel))edit.grid[i]=1;
    }
  return [...edits.values()].filter(e=>{
    const old=tileAt(doc,e.tx,e.tz);return !old?e.grid.some(n=>n!==0):expandRle(old.surfaces,CITY_TILE_CELLS**2).some((v,i)=>v!==e.grid[i]);
  }).map(e=>{
    const surfaces:number[]=[];
    for(const n of e.grid)if(surfaces.at(-2)===n)surfaces[surfaces.length-1]!++;else surfaces.push(n,1);
    return {kind:'tile',tx:e.tx,tz:e.tz,tile:{tx:e.tx,tz:e.tz,surfaces,heights:e.heights}};
  });
}

/** Reconstruct an exactly representable v1 city for legacy plant parity and
 * migration checks, never truncate a larger city or silently drop entities. */
export function legacyTestIsland(doc:CityDocument):IslandDraft|null{
  if(doc.extent!==EDGE*2||doc.migratedFrom!==1||doc.settings.waterLevel!==0||!doc.settings.traffic||
    doc.parcels.length||doc.zones.some(z=>z.kind!=='vegetation')||
    doc.roadEdges.some(e=>!['main','side'].includes(e.profile)||e.grade!==0||(e.geometry==='polyline'&&e.points.length!==2))||
    doc.placements.some(p=>!['legacy:house','legacy:minivan','legacy:pickup'].includes(p.assetId)||p.scale!==1||p.origin!=='manual'||p.role!=='static'||p.parcelId!==null))return null;
  const nodes=new Map(doc.roadNodes.map(node=>[node.id,node]));
  const used=new Set<string>();
  for(const edge of doc.roadEdges){
    const from=nodes.get(edge.from),to=nodes.get(edge.to),a=edge.points[0]!,b=edge.points.at(-1)!;
    if(!from||!to||from.grade!==0||to.grade!==0||from.point.x!==a.x||from.point.z!==a.z||to.point.x!==b.x||to.point.z!==b.z)return null;
    used.add(edge.from);used.add(edge.to);
  }
  if(used.size!==nodes.size)return null;
  const map=createIslandDraft(doc.seed);map.name=doc.name;map.spawn=doc.spawn;
  const written=new Set<number>();
  for(const t of doc.tiles){
    const grid=expandRle(t.surfaces,CITY_TILE_CELLS**2);
    for(let z=0;z<CITY_TILE_CELLS;z++)for(let x=0;x<CITY_TILE_CELLS;x++)map.land[(t.tz*CITY_TILE_CELLS+z)*MAP_CELLS+t.tx*CITY_TILE_CELLS+x]=grid[z*CITY_TILE_CELLS+x]!;
    for(let z=0;z<=CITY_TILE_CELLS;z++)for(let x=0;x<=CITY_TILE_CELLS;x++){
      const index=(t.tz*CITY_TILE_CELLS+z)*(MAP_CELLS+1)+t.tx*CITY_TILE_CELLS+x,value=t.heights[z*(CITY_TILE_CELLS+1)+x]!;
      if(written.has(index)&&map.heights[index]!==value)return null;
      written.add(index);map.heights[index]=value;
    }
  }
  map.roads=doc.roadEdges.map(e=>({kind:e.profile as 'main'|'side',points:e.points}));
  map.regions=doc.zones.map(z=>({density:z.density,points:z.points}));
  map.props=doc.placements.map(p=>({kind:p.assetId.slice(7) as PropKind,point:p.point,yaw:p.yaw}));
  try{return readIslandJSON(JSON.stringify(map));}catch{return null;}
}
