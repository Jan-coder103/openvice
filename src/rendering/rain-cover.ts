import { DataTexture, FloatType, RedFormat, Vector2 } from 'three/webgpu';
import { Fn, If, float, positionWorld, renderGroup, texture, uniform } from 'three/tsl';

const size = 96, shift = 8;
// Float heights with a +128 offset: 0 stays the no-cover sentinel and
// city roofs above 64 m terrain keep exact heights (a byte at 4/m
// capped at 63.75 m and quantized shelter decisions).
const encode = (y: number) => y + 128;
type Point = { x: number; z: number };
type Raster = Map<number, Map<number, number>>;

/** Project elevated, non-vertical static triangles onto a metre grid. No raycasts or GPU readback. */
export function rasterRainCover(parts: readonly Float32Array[]): Raster {
  const rows: Raster = new Map();
  for (const p of parts) for (let i=0; i+8<p.length; i+=9) {
    const ay=p[i+1]!, by=p[i+4]!, cy=p[i+7]!;
    if (Math.min(ay,by,cy)<1.65) continue;
    const ax=p[i]!, az=p[i+2]!, bx=p[i+3]!-ax, bz=p[i+5]!-az, cx=p[i+6]!-ax, cz=p[i+8]!-az;
    const det=bx*cz-cx*bz;
    if (Math.abs(det)<.01) continue;
    for (let z=Math.floor(az+Math.min(0,bz,cz)); z<=az+Math.max(0,bz,cz); z++)
      for (let x=Math.floor(ax+Math.min(0,bx,cx)); x<=ax+Math.max(0,bx,cx); x++) {
        const dx=x+.5-ax, dz=z+.5-az, u=(dx*cz-dz*cx)/det, v=(bx*dz-bz*dx)/det;
        if (u<-.00001 || v<-.00001 || u+v>1.00001) continue;
        const height=encode(ay+(by-ay)*u+(cy-ay)*v);
        let row=rows.get(z);
        if (!row) { row=new Map(); rows.set(z,row); }
        row.set(x,Math.max(row.get(x)??0,height));
      }
  }
  return rows;
}

export function createRainCover() {
  const bytes=new Float32Array(size*size);
  const heightMap=new DataTexture(bytes,size,size,RedFormat,FloatType);
  heightMap.needsUpdate=true;
  const origin=uniform(new Vector2()).setGroup(renderGroup);
  const enabled=uniform(0).setGroup(renderGroup);
  const sources=new Map<string,{parts:readonly Float32Array[]; raster?:Raster}>();
  let dirty=true, x0=0, z0=0;
  return {
    add(id:string,parts:readonly Float32Array[]) { sources.set(id,{parts}); dirty=true; },
    remove(id:string) { if (sources.delete(id)) dirty=true; },
    update(point:Point,active:boolean) {
      enabled.value=active ? 1 : 0;
      if (!active) return;
      const x=Math.floor(point.x/shift)*shift-size/2, z=Math.floor(point.z/shift)*shift-size/2;
      if (!dirty && x===x0 && z===z0) return;
      x0=x; z0=z; dirty=false;
      for (const source of sources.values()) if (!source.raster) {
        source.raster=rasterRainCover(source.parts);
        dirty=true;
        break;
      }
      bytes.fill(0);
      for (const source of sources.values()) {
        if (!source.raster) continue;
        for (const [j,row] of source.raster) if (j>=z && j<z+size)
          for (const [i,y] of row) if (i>=x && i<x+size) {
            const k=(j-z)*size+i-x;
            bytes[k]=Math.max(bytes[k]!,y);
          }
      }
      origin.value.set(x,z);
      heightMap.needsUpdate=true;
    },
    heightAt(x:number,z:number) {
      const i=Math.floor(x)-x0,j=Math.floor(z)-z0;
      return enabled.value && i>=0 && j>=0 && i<size && j<size && bytes[j*size+i] ? bytes[j*size+i]!-128 : 0;
    },
    exposure() {
      return Fn(() => {
        const open=float(1).toVar();
        const uv=positionWorld.xz.sub(origin).div(size);
        If(enabled.greaterThan(0).and(uv.x.greaterThanEqual(0)).and(uv.y.greaterThanEqual(0))
          .and(uv.x.lessThan(1)).and(uv.y.lessThan(1)),()=>{
          const roof=texture(heightMap,uv).r.sub(128);
          open.assign(roof.greaterThan(positionWorld.y.add(.2)).select(0,1));
        });
        return open;
      })();
    },
    dispose() { sources.clear(); heightMap.dispose(); },
  };
}
