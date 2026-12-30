import { CITY_TILE_CELLS, cityCells, expandRle, tileAt, tileKey } from './city.ts';
import type { CityDocument, CityTile } from './city.ts';
import type { RasterCoastData } from '../rendering/raster-coasts.ts';

/** Direct bounded RLE lookup for one-off point queries. */
export function citySurfaceId(doc:CityDocument,cx:number,cz:number,lookup:(tx:number,tz:number)=>CityTile|undefined):number{
  const side=cityCells(doc);
  if(cx<0||cz<0||cx>=side||cz>=side)return 0;
  const tile=lookup(Math.floor(cx/CITY_TILE_CELLS),Math.floor(cz/CITY_TILE_CELLS));
  if(!tile)return 0;
  let index=(cz%CITY_TILE_CELLS)*CITY_TILE_CELLS+cx%CITY_TILE_CELLS;
  for(let i=0;i<tile.surfaces.length;i+=2){
    const count=tile.surfaces[i+1]!;if(index<count)return tile.surfaces[i]!;index-=count;
  }
  return 0;
}

/** Local immutable cell index used by the compiler and height queries. Missing
 * cells (including outside the map) are the same open water as the document. */
export function citySurfaceIndex(doc:CityDocument,lookup:(tx:number,tz:number)=>CityTile|undefined=(tx,tz)=>tileAt(doc,tx,tz)){
  const side=cityCells(doc),cache=new Map<string,number[]|null>();
  return (cx:number,cz:number):number=>{
    if(cx<0||cz<0||cx>=side||cz>=side)return 0;
    const tx=Math.floor(cx/CITY_TILE_CELLS),tz=Math.floor(cz/CITY_TILE_CELLS),key=tileKey(tx,tz);
    let grid=cache.get(key);
    if(grid===undefined){const t=lookup(tx,tz);grid=t?expandRle(t.surfaces,CITY_TILE_CELLS**2):null;cache.set(key,grid);}
    return grid?.[(cz%CITY_TILE_CELLS)*CITY_TILE_CELLS+cx%CITY_TILE_CELLS]??0;
  };
}

/** A low natural sand coast has a shallow bank instead of a vertical cell
 * wall. Only seam vertices incident to sand AND water, with no other dry
 * material, are tapered. Do not silently flatten high ground, paved quays or
 * the legacy 3m height contract. This is derived art + collision, not a save
 * mutation. Both the compiler and point sampler call this exact rule. */
export function coastVertexY(doc:CityDocument,vx:number,vz:number,y:number,cell:(x:number,z:number)=>number):number{
  const w=doc.settings.waterLevel, height=y-w;
  if(doc.migratedFrom===1||height<=.02||height>.75)return y;
  const a=cell(vx-1,vz-1),b=cell(vx,vz-1),c=cell(vx-1,vz),d=cell(vx,vz);
  const min=Math.min(a,b,c,d),max=Math.max(a,b,c,d);
  return min===0&&max===1?w+.02:y;
}

/** Terrain cell has an extra centre fan precisely when one of its original
 * corners was lowered by the shared bevel rule. */
export function cityCoastFanAt(doc:CityDocument,cx:number,cz:number,cell:(x:number,z:number)=>number,lookup:(tx:number,tz:number)=>CityTile|undefined):boolean{
  if(doc.migratedFrom===1||cell(cx,cz)!==1)return false;
  const tile=lookup(Math.floor(cx/CITY_TILE_CELLS),Math.floor(cz/CITY_TILE_CELLS));
  if(!tile)return false;
  const side=CITY_TILE_CELLS+1,base=(cz%CITY_TILE_CELLS)*side+cx%CITY_TILE_CELLS;
  return [[0,0],[1,0],[0,1],[1,1]].some(([x,z])=>{
    const y=tile.heights[base+x!+z!*side]!;
    return coastVertexY(doc,cx+x!,cz+z!,y,cell)!==y;
  });
}

/** Interpolate the exact compiled cell. A coast fan preserves the original
 * centre elevation even when the perimeter descends toward the water. */
export function coastCellY(u:number,v:number,bevel:readonly[number,number,number,number],raw:readonly[number,number,number,number]){
  const [a,b,c,d]=bevel;
  if(bevel.every((y,i)=>y===raw[i]))return u+v<=1?a+u*(b-a)+v*(c-a):d+(1-u)*(c-d)+(1-v)*(b-d);
  const m=(raw[1]+raw[2])*.5;
  if(v<=u&&v<=1-u)return a+(b-a)*u+(2*m-a-b)*v;
  if(u>=v&&u>=1-v)return b+(d-b)*v+(2*m-b-d)*(1-u);
  if(v>=u&&v>=1-u)return c+(d-c)*u+(2*m-c-d)*(1-v);
  return a+(c-a)*v+(2*m-a-c)*u;
}

/** Bounded cell-centred signed-distance field with a wet padding ring; the
 * linear sampled zero contour interpolates the raster coast and rounded
 * corners. Distances are capped at 48m (beyond the ocean/ground shader
 * response), with nearest shore material propagated along the same metric.
 * Two chamfer sweeps are linear in document size, never per rendered tile. */
export function buildCityCoast(doc:CityDocument):RasterCoastData{
  const cellSize=doc.cellSize,side=cityCells(doc),padding=Math.ceil(48/cellSize)+2,n=side+2*padding,size=n*n;
  const material=new Uint8Array(size);
  for(const t of doc.tiles){
    const grid=expandRle(t.surfaces,CITY_TILE_CELLS**2);
    for(let z=0;z<CITY_TILE_CELLS;z++){
      const cz=t.tz*CITY_TILE_CELLS+z;if(cz>=side)break;
      for(let x=0;x<CITY_TILE_CELLS;x++){
        const cx=t.tx*CITY_TILE_CELLS+x;if(cx>=side)break;
        material[(cz+padding)*n+cx+padding]=grid[z*CITY_TILE_CELLS+x]!;
      }
    }
  }
  const d=new Float32Array(size);d.fill(48);
  const shore=new Uint8Array(size);
  for(let z=1;z<n-1;z++)for(let x=1;x<n-1;x++){
    const i=z*n+x,m=material[i]!;
    for(const delta of [-1,1,-n,n]){
      const other=material[i+delta]!;
      if((m===0)===(other===0))continue;
      const land=m||other;
      // Prefer natural sand on an otherwise mixed corner; pavement itself
      // still has a non-sand finish and can never receive the run-up shader.
      d[i]=cellSize*.5;
      if(!shore[i]||land===1)shore[i]=land;
    }
  }
  const diagonal=Math.SQRT2*cellSize;
  function relax(i:number,j:number,cost:number){
    const candidate=d[j]!+cost;
    if(candidate<d[i]!){d[i]=candidate;shore[i]=shore[j]!;}
  }
  for(let z=1;z<n-1;z++)for(let x=1;x<n-1;x++){
    const i=z*n+x;relax(i,i-1,cellSize);relax(i,i-n-1,diagonal);relax(i,i-n,cellSize);relax(i,i-n+1,diagonal);
  }
  for(let z=n-2;z>=1;z--)for(let x=n-2;x>=1;x--){
    const i=z*n+x;relax(i,i+1,cellSize);relax(i,i+n-1,diagonal);relax(i,i+n,cellSize);relax(i,i+n+1,diagonal);
  }
  const pixels=new Uint8Array(size*4);
  for(let i=0;i<size;i++){
    const signed=material[i]===0?d[i]!:-d[i]!;
    pixels[4*i]=Math.round(255*(.5+signed/96));
    pixels[4*i+1]=shore[i]===1?Math.round(255*9/16):0;
    pixels[4*i+2]=shore[i]===4||shore[i]===5?255:0;
    pixels[4*i+3]=material[i]===1||material[i]===0&&shore[i]===1?255:0;
  }
  return {size:n,extent:n*cellSize,pixels};
}
