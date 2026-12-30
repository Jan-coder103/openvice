import type { IslandMesh, Point } from '../world/island.ts';
import { COLORS, CELL_SIZE, EDGE, MAP_CELLS, SURFACES, clearGround, gridIndex, heightOnLand, vertexHeight } from './map.ts';
import type { IslandDraft, MapProp, Region } from './map.ts';
import { ROAD_WIDTH } from './roads.ts';
import type { RoadNetwork } from './roads.ts';
import { VEGETATION_MODELS } from '../world/vegetation.ts';
import type { Planting } from '../world/vegetation.ts';
import { FINISH } from '../world/surface-finish.ts';

const color = (hex: string) => [1,3,5].map(i=>{
  const c=parseInt(hex.slice(i,i+2),16)/255;
  return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
});
const colors=Object.fromEntries(SURFACES.map(s=>[s,color(COLORS[s])]));
const coordinate=(i:number)=> i*CELL_SIZE-EDGE;
type Vector = readonly [x:number,y:number,z:number];

export function buildCustomTerrain(map: IslandDraft, network?: RoadNetwork): IslandMesh {
  const pos:number[] = [], rgb:number[] = [], finish:number[] = [], vertices:number[] = [], indices:number[] = [];
  const barriers:number[]=[], barrierIndices:number[]=[];
  const count=MAP_CELLS+1;
  for(let z=0;z<count;z++)for(let x=0;x<count;x++)vertices.push(coordinate(x),vertexHeight(map,x,z),coordinate(z));
  const triangle=(a:Vector,b:Vector,c:Vector,shade:readonly number[],kind: number = FINISH.plain)=>{
    pos.push(...a,...b,...c);rgb.push(...shade,...shade,...shade);finish.push(kind,kind,kind);
  };
  const geometry=(i:number):Vector=>[vertices[i*3]!,vertices[i*3+1]!,vertices[i*3+2]!];
  const wall=(a:number,b:number)=>{
    const start=barriers.length/3, A=geometry(a), B=geometry(b);
    barriers.push(A[0],-.15,A[2],B[0],-.15,B[2],A[0],A[1]+1.65,A[2],B[0],B[1]+1.65,B[2]);
    barrierIndices.push(start,start+1,start+2,start+1,start+3,start+2);
  };
  const e=EDGE+180;const A=[-e,-.08,-e] as const,B=[e,-.08,-e] as const,C=[-e,-.08,e] as const,D=[e,-.08,e] as const;
  triangle(A,C,B,colors.water!);triangle(B,C,D,colors.water!);
  const wet=(x:number,z:number)=>x<0||x>=MAP_CELLS||z<0||z>=MAP_CELLS||map.land[gridIndex(x,z)]===0;
  for(let z=0;z<MAP_CELLS;z++)for(let x=0;x<MAP_CELLS;x++){
    const s=SURFACES[map.land[gridIndex(x,z)]!]!;
    const a=z*count+x,b=a+1,c=a+count,d=c+1;
    if(s==='water')continue;
    const points=[a,b,c,d].map(geometry);
    const [A,B,C,D]=points as [Vector,Vector,Vector,Vector], shade=colors[s]!;
    const kind=s==='grass'?FINISH.grass:s==='sand'?FINISH.sand:s==='dirt'?FINISH.dirt:s==='asphalt'?FINISH.asphalt:FINISH.concrete;
    triangle(A,C,B,shade,kind);triangle(B,C,D,shade,kind);
    indices.push(a,c,b,b,c,d);
    if(wet(x,z-1))wall(a,b);
    if(wet(x+1,z))wall(b,d);
    if(wet(x,z+1))wall(d,c);
    if(wet(x-1,z))wall(c,a);
  }
  appendRoadRibbons(network?.roads??[], p=>heightOnLand(map,p), triangle);
  return {positions:Float32Array.from(pos),colors:Float32Array.from(rgb),finish:Float32Array.from(finish),
    ...(barrierIndices.length ? {vehicleBarrier:{vertices:Float32Array.from(barriers),indices:Uint32Array.from(barrierIndices)}} : {}),
    collider:indices.length?{vertices:Float32Array.from(vertices),indices:Uint32Array.from(indices)}:null};
}

/** Shared road appearance; F136 will add the expanded profile catalog. */
export function appendRoadRibbons(roads:RoadNetwork['roads'],groundAt:(p:Point)=>number|null,
  triangle:(a:Vector,b:Vector,c:Vector,shade:readonly number[],kind?:number)=>void) {
  // Draw conforming road ribbons over the same collision triangles.
  for(const road of roads){
    if(road.error)continue;
    const shade=color(road.kind==='main'?'#46515b':'#59616a');
    const stripe=color('#e1cfa0');
    const half=ROAD_WIDTH[road.kind]/2;
    const ps=road.points;
    const at=(i:number,side:number,height:number):Vector|null=>{
      const p=ps[i]!, a=ps[Math.max(0,i-1)]!, b=ps[Math.min(ps.length-1,i+1)]!;
      const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz)||1;
      const x=p.x-dz/d*side,z=p.z+dx/d*side,y=groundAt({x,z});
      return y===null?null:[x,y+height,z];
    };
    const ribbon=(i:number,lo:number,hi:number,up:number,c:readonly number[])=>{
      const a=at(i,lo,up),b=at(i,hi,up),d=at(i+1,lo,up),e=at(i+1,hi,up);
      if(a&&b&&d&&e){const kind=c===shade?FINISH.asphalt:FINISH.plain;triangle(a,b,d,c,kind);triangle(b,e,d,c,kind);}
    };
    for(let i=0;i<ps.length-1;i++){
      for(let j=0;j<6;j++)ribbon(i,-half+2*half*j/6,-half+2*half*(j+1)/6,road.kind==='main'?.046:.032,shade);
      if(i%4<2)ribbon(i,-.058,.058,.068,stripe);
    }
  }
}

export const PROP_SIZES = { house:[8,3.35,4.85], minivan:[2.03,1.55,4.2], pickup:[1.68,1.60,4.7] } as const;

export function propFootprintClear(map: IslandDraft, prop: MapProp) {
  const size=PROP_SIZES[prop.kind], h=heightOnLand(map,prop.point);
  if(h===null)return false;
  const c=Math.cos(prop.yaw),s=Math.sin(prop.yaw);
  return [-size[0]/2,0,size[0]/2].every(x=>[-size[2]/2,0,size[2]/2].every(z=>{
    const ground=heightOnLand(map,{x:prop.point.x+x*c+z*s,z:prop.point.z-x*s+z*c});
    return ground!==null&&Math.abs(ground-h)<.55;
  }));
}

export function propContains(prop: MapProp, point: Point, margin = 0):boolean {
  const size=PROP_SIZES[prop.kind], c=Math.cos(prop.yaw),s=Math.sin(prop.yaw);
  const x=point.x-prop.point.x,z=point.z-prop.point.z;
  return Math.abs(x*c-z*s)<size[0]/2+margin&&Math.abs(x*s+z*c)<size[2]/2+margin;
}

export function propOutline(prop:MapProp) {
  const size=PROP_SIZES[prop.kind],c=Math.cos(prop.yaw),s=Math.sin(prop.yaw);
  return [[-size[0]/2,-size[2]/2],[size[0]/2,-size[2]/2],[size[0]/2,size[2]/2],[-size[0]/2,size[2]/2]].map(([x,z])=>({
    x:prop.point.x+x!*c+z!*s,z:prop.point.z-x!*s+z!*c,
  }));
}
export function propBox(prop:MapProp,y:number) {
  const corners=propOutline(prop);
  return {vertices:Float32Array.from([y,y+PROP_SIZES[prop.kind][1]].flatMap(h=>corners.flatMap(p=>[p.x,h,p.z]))),
    indices:Uint32Array.from([0,2,1,0,3,2,4,5,6,4,6,7,0,1,4,1,5,4,1,2,5,2,6,5,2,3,6,3,7,6,3,0,7,0,4,7])};
}

export function insideRegion({x,z}:Point, region:Region) {
  let inside=false;
  for(let i=0,j=region.points.length-1;i<region.points.length;j=i++){
    const a=region.points[i]!,b=region.points[j]!;
    if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)inside=!inside;
  }
  return inside;
}

export const customPlantHash = (seed:number,x:number,z:number) => {
  let h=(seed^Math.imul(x,73856093)^Math.imul(z,19349663))|0;
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
};
export function customPlants(map:IslandDraft, network:RoadNetwork): Planting[] {
  if(!map.regions.length)return [];
  const plants:Planting[]=[];
  // Visit cells in a stable order and let the last lasso painted own overlaps.
  for(let z=1;z<MAP_CELLS-1;z+=2)for(let x=1;x<MAP_CELLS-1;x+=2){
    if(plants.length>=180)return plants;
    const a=customPlantHash(map.seed,x,z), b=customPlantHash(map.seed^0x9fabc77,x,z);
    const origin={x:coordinate(x)+a*2.7,z:coordinate(z)+b*2.7};
    let region:Region|undefined;
    for(let i=map.regions.length-1;i>=0;i--) if(insideRegion(origin,map.regions[i]!)){region=map.regions[i];break;}
    if(!region || customPlantHash(map.seed^0x49b931,x,z)>region.density*.27 || !clearGround(map,origin,.65))continue;
    if(map.spawn&&Math.hypot(map.spawn.x-origin.x,map.spawn.z-origin.z)<4)continue;
    if(map.props.some(p=>propContains(p,origin,2.1)))continue;
    if(network.roads.some(r=>!r.error&&r.points.some(p=>Math.hypot(p.x-origin.x,p.z-origin.z)<ROAD_WIDTH[r.kind]/2+2.25)))continue;
    const model=VEGETATION_MODELS[Math.min(2,Math.floor(a*3))]!, h=heightOnLand(map,origin)!;
    plants.push({id:'custom-green:'+x+':'+z,model,origin,height:h,
      scale:.64+b*.30,yaw:a*Math.PI*2,
      clearance:{min:{x:origin.x-1.6,z:origin.z-1.6},max:{x:origin.x+1.6,z:origin.z+1.6}}});
  }
  return plants;
}
