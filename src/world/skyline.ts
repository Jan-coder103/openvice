import { DOWNTOWN } from './downtown.ts';
import { eastRoadCenter } from './east-island.ts';
import type { Bounds, Point } from './island.ts';

type Footprint = { l:number; r:number; n:number; s:number };
type FinishPalette = { wall:string; trim:string; roof:string; metal:string; glass:string };
type Building = Footprint & { id:string; height:number; sign:string; palette:FinishPalette; tower?:true; arcade?:true; upperHeight?:number; corner:number };
const ivory = {wall:'#e4ccb0',trim:'#f1e0c3',roof:'#8f9790',metal:'#857458',glass:'#38636b'};
const coral = {wall:'#dd9c87',trim:'#f2cdb1',roof:'#9f786a',metal:'#a16558',glass:'#456a70'};
const mint = {wall:'#99b9a2',trim:'#dce4ca',roof:'#6c9088',metal:'#437e78',glass:'#355c67'};
const sand = {wall:'#d7b283',trim:'#f1d8ae',roof:'#a58d76',metal:'#746052',glass:'#405d67'};
const blue = {wall:'#a0b7bc',trim:'#e2e4d7',roof:'#66878e',metal:'#416a79',glass:'#375c70'};
const parcels = DOWNTOWN.reservations.skyline.map(id=>DOWNTOWN.blocks.find(b=>b.id===id)!);
const [west,center,east] = parcels as [typeof parcels[number],typeof parcels[number],typeof parcels[number]];

const rect=(l:number,r:number,n:number,s:number)=>[{x:l,z:n},{x:r,z:n},{x:r,z:s},{x:l,z:s}];
const middle=(b:Footprint)=> (b.l+b.r)/2;
const expand=(f:Footprint,w:number):Footprint=>({ l:f.l-w,r:f.r+w,n:f.n-w,s:f.s+w });
const inset=(f:Footprint,w:number)=>expand(f,-w);
function rim({l,r,n,s}:Footprint,c:number):Point[]{
  if(c===0) return rect(l,r,n,s);
  return [{x:l+c,z:n},{x:r-c,z:n},{x:r,z:n+c},{x:r,z:s-c},
    {x:r-c,z:s},{x:l+c,z:s},{x:l,z:s-c},{x:l,z:n+c}];
}
const fromParcel=(p:Bounds,l:number,r:number,n:number,s:number):Footprint=>
  ({l:p.min.x+l,r:p.min.x+r,n:p.max.z+n,s:p.max.z+s});

const buildings: readonly Building[] = [
  {...fromParcel(west,1,13,-24,-4.7),id:'tide',height:14.3,upperHeight:28.3,sign:'TIDE',palette:coral,arcade:true,corner:.8},
  {...fromParcel(west,14,27,-20,-4.4),id:'palms',height:10.8,upperHeight:21.3,sign:'PALM',palette:mint,arcade:true,corner:1.15},
  {...fromParcel(west,5,21,-33,-25.5),id:'tide-annex',height:11.2,sign:'',palette:sand,corner:.36},
  {...fromParcel(center,1.7,26.3,-29,-4.3),id:'marlin-tower',height:10.7,sign:'MARLIN',palette:ivory,arcade:true,tower:true,corner:1.65},
  {...fromParcel(east,1,13.2,-23.8,-4.6),id:'bay',height:12.9,upperHeight:24.9,sign:'BAY',palette:sand,arcade:true,corner:1.05},
  {...fromParcel(east,14.4,27,-21.5,-4.2),id:'vista',height:17.2,upperHeight:31.7,sign:'VISTA',palette:blue,arcade:true,corner:1.3},
  {...fromParcel(east,6,23,-34,-25.1),id:'vista-annex',height:12.6,sign:'',palette:mint,corner:.4},
];
const anchor=buildings.find(b=>b.tower)!;
const tier=(width:number,depth:number,shift:number,height:number)=>{
  const x=middle(anchor), z=(anchor.n+anchor.s)/2+shift;
  return {l:x-width/2,r:x+width/2,n:z-depth/2,s:z+depth/2,height};
};
const crown = [tier(20.8,21.1,-.35,32.0),tier(15.8,16.3,-.6,49.5),
  tier(10.3,10.9,-1.15,61.6),tier(6.6,6.8,-1.15,70.2)];
type UpperVolume = Footprint & { base:number; height:number; corner:number };
const upperByBuilding = new Map<string,readonly UpperVolume[]>();
for (const b of buildings) {
  if(b.tower) upperByBuilding.set(b.id,crown.map((t,i)=>({
    ...t,base:i?crown[i-1]!.height:b.height,corner:.7,
  })));
  else if(b.upperHeight){
    const first=inset(b,.67),top=inset(b,1.52),ledge=b.upperHeight-4.25;
    upperByBuilding.set(b.id,[
      {...first,base:b.height,height:ledge,corner:Math.max(.35,b.corner*.68)},
      {...top,base:ledge,height:b.upperHeight,corner:.52},
    ]);
  }
}
const corniceDepth=2.28;
const columnSize=.46;
const canopyBase=3.45;
const tops = { lobby:4.05, crown:77.2 };
const arcadeFor=(b:Building)=> {
  const count=b.tower?6:3;
  const z=b.s+1.79;
  const xs=Array.from({length:count},(_,i)=>b.l+b.corner+.42+(b.r-b.l-2*(b.corner+.42))*i/(count-1));
  return { xs,z,lo:b.l+b.corner*.6,hi:b.r-b.corner*.6 };
};
const solid=(f:Footprint,corner:number,height:number,base=0)=>({corners:rim(f,corner),height,base});
const solids=buildings.flatMap(b=>{
  const result=[solid(b,b.corner,b.height)];
  if(b.arcade){
    const a=arcadeFor(b);
    for(const x of a.xs) result.push(solid({l:x-columnSize/2,r:x+columnSize/2,n:a.z-columnSize/2,s:a.z+columnSize/2},0,canopyBase));
    result.push(solid({l:a.lo,r:a.hi,n:b.s-.14,s:b.s+corniceDepth},.15,tops.lobby,canopyBase));
  }
  for(const t of upperByBuilding.get(b.id)??[]) result.push(solid(t,t.corner,t.height,t.base));
  return result;
});
const apronFor=(p:Bounds)=>({ lo:p.min.x+.75, hi:p.max.x-.75, start:p.max.z-6.6 });
const x=middle(anchor);
export const SKYLINE = {
  buildings, solids, parcels, tops,
  walks:parcels.map(apronFor),
  center:{x,z:(anchor.n+anchor.s)/2},
  viewBounds:{min:{x:1118,z:-248},max:{x:1238,z:-149}},
  entry:{x,z:anchor.s+1},
  facadeZ:anchor.s,
  preview:{
    frontage:{x,z:eastRoadCenter(x)-12.3},
    street:{x:x+2,z:eastRoadCenter(x)+18},
    rear:{x,z:-234.0},
    arrival:{x:1120,z:eastRoadCenter(1120)+3},
  },
} as const;

export function insideSkylineSolid(point:Point,padding:number):boolean {
  if(!parcels.some(({min,max})=>point.x>=min.x-padding&&point.x<=max.x+padding&&
    point.z>=min.z-padding&&point.z<=max.z+padding)) return false;
  return solids.some(s=>s.base===0 && s.corners.every((a,i)=>{
    const b=s.corners[(i+1)%s.corners.length]!;
    return (b.x-a.x)*(point.z-a.z)-(b.z-a.z)*(point.x-a.x)>=-padding*Math.hypot(b.x-a.x,b.z-a.z);
  }));
}

type XYZ={x:number;y:number;z:number};
const cutawayBoxes=new Map([...upperByBuilding].map(([id,volumes])=>[id,volumes.map(v=>({
  min:{x:v.l-.35,y:v.base,z:v.n-.35},max:{x:v.r+.35,y:v.height+.35,z:v.s+.35},
}))] as const));
const axes=['x','y','z'] as const;

/** Hide only the upper volumes of buildings actually between player and camera. */
export function skylineUpperOccludes(id:string,eye:XYZ,player:XYZ):boolean {
  const boxes=cutawayBoxes.get(id);
  if(!boxes)return false;
  for(const {min,max} of boxes){
    let lo=0,hi=1;
    for(const axis of axes){
      const a=eye[axis],d=player[axis]-a,l=min[axis],r=max[axis];
      if(Math.abs(d)<1e-8){if(a<l||a>r){hi=-1;break;}continue;}
      const u=(l-a)/d,v=(r-a)/d;
      lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
      if(lo>hi)break;
    }
    if(lo<=hi)return true;
  }
  return false;
}
export const skylineCrownOccludes=(eye:XYZ,player:XYZ)=>skylineUpperOccludes(anchor.id,eye,player);

