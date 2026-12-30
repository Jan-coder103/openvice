import { ClampToEdgeWrapping, DataTexture, LinearFilter, RGBAFormat } from 'three/webgpu';
import { float, positionWorld, texture } from 'three/tsl';

/** Engine-neutral coast raster, centred on world origin. R = signed metres
 * [-48,+48], G = beach width [0,16] metres, B = sheltered quay factor,
 * A = painted-sand weight for the shared natural grass/sand blend. */
export type RasterCoastData={size:number;extent:number;pixels:Uint8Array};

/** One scene-owned texture; update in place as authoring commits settle.
 * Explicit LOD avoids implicit derivatives inside coastal shader branches. */
export function createRasterCoast(initial:RasterCoastData){
  const map=new DataTexture(initial.pixels,initial.size,initial.size,RGBAFormat);
  map.name='OpenVice custom city coast distance';
  map.wrapS=map.wrapT=ClampToEdgeWrapping;
  map.magFilter=map.minFilter=LinearFilter;map.generateMipmaps=false;map.needsUpdate=true;
  const nodes=()=>{
    const sample=texture(map,positionWorld.xz.div(initial.extent).add(.5)).level(float(0)).toVar();
    const waterward=sample.r.mul(96).sub(48),beachWidth=sample.g.mul(16);
    return {waterward,beachWidth,beachward:waterward.add(beachWidth),shelfEnd:float(19),harbor:sample.b,paintedSand:sample.a};
  };
  return {nodes,update(next:RasterCoastData){
    if(next.size!==initial.size||next.extent!==initial.extent)throw Error('Custom coast extent changed within a scene');
    map.image.data=next.pixels;map.needsUpdate=true;
  },dispose:()=>map.dispose()};
}

export type RasterCoastNodes=ReturnType<typeof createRasterCoast>['nodes'];
