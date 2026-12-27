import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshStandardMaterial } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import { MARKET, MARKET_STALLS, MARKET_TRUCKS } from '../world/market.ts';
import { loadCatalogMesh, type CatalogMeshPart } from '../world/catalog-tile-art.ts';

const ids=['procedural-market-fruit-stall','procedural-market-fish-stall','procedural-market-counter','procedural-market-schedule-board'] as const;
export type MarketCatalogArt = ReadonlyMap<string,readonly CatalogMeshPart[]>;
export async function prepareMarketArt():Promise<MarketCatalogArt>{
  return new Map(await Promise.all(ids.map(async id=>[id,await loadCatalogMesh(id)] as const)));
}
const produceColors={fruit:['#f39c2c','#e2703a','#d94f4f','#f2d06b'],fish:['#9fc6d8','#6fa8c4','#d8e6ea','#e8a2a2']} as const;
/** Fixed catalog stalls, counters and board; only site-dependent bunting
 * remains generated. Market lease owns the same bodies and actor schedule. */
export function createMarketArt(parent:Object3D, source:MarketCatalogArt){
  const root=new Group();const resources:{dispose():void}[]=[];
  const track=<T extends {dispose():void}>(r:T):T=>{resources.push(r);return r;};
  const material=track(new MeshStandardMaterial({vertexColors:true,roughness:.9}));
  const body=(id:string)=>{const parts=source.get(id);if(parts?.length!==1||parts[0]?.name!=='body')throw new Error(`Unknown market catalog part: ${id}`);return parts[0]!;};
  const mesh=(id:string,part:CatalogMeshPart,position:readonly [number,number,number],first:number,last:number,cast:boolean,receive:boolean,colors=part.colors)=>{
    const geometry=track(new BufferGeometry());
    geometry.setAttribute('position',new BufferAttribute(part.positions.subarray(first*3,last*3),3));
    geometry.setAttribute('color',new BufferAttribute(colors.subarray(first*3,last*3),3));
    geometry.setAttribute('normal',new BufferAttribute(part.normals.subarray(first*3,last*3),3));
    const mesh=new Mesh(geometry,material);mesh.position.set(...position);mesh.castShadow=cast;mesh.receiveShadow=receive;mesh.userData.traceAssetId=id;root.add(mesh);
  };
  for(const [index,stall] of MARKET_STALLS.entries()){
    const id=`procedural-market-${stall.kind}-stall`,part=body(id),split=(stall.kind==='fruit'?17:18)*36;
    const position=[stall.center.x,0,stall.center.z] as const;
    mesh(id,part,position,0,split,true,true);
    // The sample west stall retains the original palette; east stalls shift
    // only produce colours as before, not stripes, poles or ice.
    let colors=part.colors;
    const delta=index-MARKET_STALLS.findIndex(s=>s.kind===stall.kind);
    if(delta){colors=colors.slice();const palette=produceColors[stall.kind].map(c=>new Color(c).toArray().map(Math.fround));
      for(let i=split*3;i<colors.length;i+=3){const k=palette.findIndex(c=>c[0]===colors[i]&&c[1]===colors[i+1]&&c[2]===colors[i+2]);if(k<0)throw new Error('Unknown market produce palette');colors.set(palette[(k+delta)%4]!,i);}}
    mesh(id,part,position,split,part.positions.length/3,true,false,colors);
  }
  const counter=body('procedural-market-counter');
  for(const truck of MARKET_TRUCKS){const p=[truck.center.x,0,-132.23] as const;mesh('procedural-market-counter',counter,p,0,144,true,true);mesh('procedural-market-counter',counter,p,144,counter.positions.length/3,false,false);}
  const board=body('procedural-market-schedule-board');mesh('procedural-market-schedule-board',board,[MARKET.sign.x,0,MARKET.sign.z-1.415],0,board.positions.length/3,true,true);
  // Variable spans and sag are site geometry rather than fixed prefabs.
  const unit=track(new BoxGeometry(1,1,1));const materials=new Map<string,MeshStandardMaterial>();
  const box=(x:number,y:number,z:number,sx:number,sy:number,sz:number,color:string)=>{
    let mat=materials.get(color);if(!mat){mat=track(new MeshStandardMaterial({color,roughness:.9}));materials.set(color,mat);}
    const mesh=new Mesh(unit,mat);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);return mesh;
  };
  const flagColors=['#e2703a','#2e7f8c','#f2d06b','#d94f6a'];
  for(const z of [-153.5,-135.5])for(let i=0;i<=24;i++){
    const flag=box(1173+i*.92,3.1-Math.sin(i/24*Math.PI)*.35,z,.34,.42,.03,flagColors[i%4]!);flag.rotation.z=(i%2?1:-1)*.12;
  }
  for(const x of [1172.6,1195.4])for(const z of [-153.5,-135.5])box(x,1.55,z,.1,3.1,.1,'#6e4a2f');
  parent.add(root);let disposed=false;return {dispose(){if(disposed)return;disposed=true;root.removeFromParent();for(const r of resources)r.dispose();}};
}
