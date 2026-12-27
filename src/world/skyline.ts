import type { Vertex } from './building-art.ts';
import { DOWNTOWN } from './downtown.ts';
import { eastRoadCenter } from './east-island.ts';
import type { Bounds, Point } from './island.ts';
import { FINISH, wallFinish, windowLitAt } from './surface-finish.ts';

type Footprint = { l:number; r:number; n:number; s:number };
type FinishPalette = { wall:string; trim:string; roof:string; metal:string; glass:string };
type Building = Footprint & { id:string; height:number; sign:string; palette:FinishPalette; tower?:true; arcade?:true; upperHeight?:number; corner:number };
const ivory = {wall:'#e4ccb0',trim:'#f1e0c3',roof:'#8f9790',metal:'#857458',glass:'#38636b'};
const coral = {wall:'#dd9c87',trim:'#f2cdb1',roof:'#9f786a',metal:'#a16558',glass:'#456a70'};
const mint = {wall:'#99b9a2',trim:'#dce4ca',roof:'#6c9088',metal:'#437e78',glass:'#355c67'};
const sand = {wall:'#d7b283',trim:'#f1d8ae',roof:'#a58d76',metal:'#746052',glass:'#405d67'};
const blue = {wall:'#a0b7bc',trim:'#e2e4d7',roof:'#66878e',metal:'#416a79',glass:'#375c70'};
const cream = '#fff0cd', bronze = '#bc965f', dark = '#344b53';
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

type Emit=(a:Vertex,b:Vertex,c:Vertex,color:string,finish?:number,upperId?:string)=>void;
const glyphs: Readonly<Record<string,readonly string[]>> = {
  A:['010','101','111','101','101'], B:['110','101','110','101','110'],
  D:['110','101','101','101','110'], E:['111','100','110','100','111'],
  I:['111','010','010','010','111'], L:['100','100','100','100','111'],
  M:['10001','11011','10101','10001','10001'], N:['1001','1101','1011','1001','1001'],
  P:['110','101','110','100','100'], R:['110','101','110','101','101'],
  S:['111','100','111','001','111'], T:['111','010','010','010','010'],
  V:['101','101','101','101','010'], Y:['101','101','010','010','010'],
};

/** Original low-poly, vertex-colored art; opaque panes use the existing F078 window finishes. */
export function emitSkyline(emit:Emit, select?: string):void {
  let upper:string|undefined;
  const face:Emit=(a,b,c,color,finish)=>emit(a,b,c,color,finish,upper);
  const quad=(a:Vertex,b:Vertex,c:Vertex,d:Vertex,color:string,finish?:number)=>{
    face(a,b,c,color,finish);face(a,c,d,color,finish);
  };
  const at=(p:Point,y:number):Vertex=>[p.x,y,p.z];
  function prism(f:Footprint,y0:number,y1:number,color:string,top=color,cut=0,plaster=false) {
    const points=rim(f,cut);
    for(const [i,p] of points.entries()){
      const q=points[(i+1)%points.length]!;
      const a=at(p,y0),b=at(p,y1),c=at(q,y1);
      quad(a,b,c,at(q,y0),color,plaster?wallFinish(a,b,c):undefined);
    }
    for(let i=2;i<points.length;i++){
      face(at(points[0]!,y1),at(points[i]!,y1),at(points[i-1]!,y1),top);
      if(y0>.1) face(at(points[0]!,y0),at(points[i-1]!,y0),at(points[i]!,y0),color);
    }
  }
  const box=(l:number,r:number,n:number,s:number,lo:number,hi:number,c:string,top=c)=>
    prism({l,r,n,s},lo,hi,c,top);

  function pane(side:'south'|'north'|'west'|'east',u:number,w:number,y:number,h:number,b:Footprint,color:string,alwaysLit=false) {
    const edge=side==='south'?b.s:side==='north'?b.n:side==='west'?b.l:b.r;
    const sign=side==='south'||side==='east'?1:-1;
    const northSouth=side==='south'||side==='north';
    const point=(v:number,by:number,off:number):Vertex=>northSouth?[v,by,edge+off*sign]:[edge+off*sign,by,v];
    const panel=(width:number,lo:number,hi:number,offset:number,hex:string,finish?:number)=>{
      const a=point(u-width/2,lo,offset), b1=point(u+width/2,lo,offset);
      const c=point(u+width/2,hi,offset),d=point(u-width/2,hi,offset);
      if(side==='south'||side==='west') quad(a,b1,c,d,hex,finish);
      else quad(d,c,b1,a,hex,finish);
    };
    panel(w+.13,y-.07,y+h+.07,.018,dark);
    const [x0,,z0]=point(u,y,.03);
    panel(w,y,y+h,.03,color,(alwaysLit||windowLitAt(x0,y+h/2,z0))?FINISH.windowLit:FINISH.windowDark);
    // Flat mullions add a legible window grid without another mesh/material.
    if(w>1.3) panel(.07,y,y+h,.039,dark);
  }

  function floors(f:Footprint,y0:number,y1:number,cut:number,p:FinishPalette,spacing=2.75) {
    for(let base=y0;base+1.66<y1-.48;base+=2.95){
      for(const side of ['south','north','west','east'] as const){
        const across=side==='south'||side==='north';
        const min=across?f.l:f.n,max=across?f.r:f.s;
        const bays=Math.floor((max-min-2*cut)/spacing);
        for(let i=0;i<bays;i++){
          const u=min+cut+(i+.5)*(max-min-2*cut)/bays;
          pane(side,u,spacing*.52,base,1.48,f,p.glass);
        }
      }
    }
  }
  function letters(text:string,z:number,y:number,x:number,cell:number){
    const widths=[...text].map(ch=>glyphs[ch]?.[0]?.length??3);
    const width=widths.reduce((a,b)=>a+b+1,0)-1;
    let left=x-(width*cell)/2;
    for(const [i,ch] of [...text].entries()){
      glyphs[ch]?.forEach((row,r)=>[...row].forEach((v,c)=>{
        if(v!=='1') return;
        const a=left+c*cell,b=y-r*cell;
        quad([a,b,z],[a+cell*.85,b,z],[a+cell*.85,b+cell*.85,z],[a,b+cell*.85,z],cream,FINISH.windowLit);
      }));
      left+=(widths[i]!+1)*cell;
    }
  }
  function fins(f:Footprint,base:number,top:number,p:FinishPalette,count:number,depth=.22){
    for(let i=0;i<count;i++){
      const x=f.l+1.25+(f.r-f.l-2.5)*i/(count-1);
      box(x-.135,x+.135,f.s-.025,f.s+depth,base,top,p.trim,p.metal);
    }
  }

  for(const b of buildings){
    if (select && b.id !== select) continue;
    const p=b.palette;
    prism(b,.0,.58,p.metal,p.metal,b.corner);
    prism(b,.58,b.height,p.wall,p.roof,b.corner,true);
    prism(expand(b,.115),b.height-.45,b.height+.12,p.trim,p.roof,b.corner);
    prism(expand(b,.19),b.height-.13,b.height+.24,p.trim,p.roof,b.corner);
    if(b.arcade){
      const a=arcadeFor(b);
      // The mezzanine overhang floats above the exterior arcade. Only the
      // columns and the recessed storefront are solid at walking height.
      const slab={l:a.lo,r:a.hi,n:b.s-.15,s:b.s+corniceDepth};
      prism(slab,canopyBase,3.83,p.metal,p.roof,.15);
      prism(expand(slab,.10),3.80,4.05,p.trim,p.trim,.18);
      prism(expand(slab,.07),3.63,3.72,p.trim,p.trim,.18);
      for(const c of a.xs){
        box(c-.23,c+.23,a.z-.23,a.z+.23,.04,canopyBase,p.trim);
        box(c-.28,c+.28,a.z-.28,a.z+.28,.02,.29,p.metal,p.trim);
        box(c-.28,c+.28,a.z-.28,a.z+.28,3.1,3.42,p.metal,p.trim);
        box(c-.031,c+.031,a.z+.231,a.z+.252,.58,2.93,bronze);
      }
      const bays=b.tower?5:3;
      for(let i=0;i<bays;i++){
        const span=(b.r-b.l-2*b.corner-1)/bays,u=b.l+b.corner+.5+(i+.5)*span;
        pane('south',u,span*.7,i===Math.floor(bays/2)?.19:.82,i===Math.floor(bays/2)?2.63:1.92,b,p.glass,true);
      }
      const z=slab.s+.112,m=middle(b),signWidth=b.tower?5.4:3.3;
      box(m-signWidth/2,m+signWidth/2,z-.03,z+.022,3.84,4.62,p.metal);
      letters(b.sign,z+.026,4.48,m,b.tower?.15:.123);
    }
    floors(b,b.arcade?5.03:2.1,b.height,b.corner,p);
    if(b.arcade) fins(b,4.75,b.height-.51,p,b.tower?8:4,.19);
    if(b.upperHeight){
      upper=b.id;
      for(const [i,t] of (upperByBuilding.get(b.id)??[]).entries()){
        prism(t,t.base,t.height,p.wall,p.roof,t.corner,true);
        prism(expand(t,.14),t.height-.21,t.height+.16,p.trim,p.roof,t.corner);
        floors(t,t.base+.71,t.height,t.corner,p,i?2.45:2.55);
        fins(t,t.base+.37,t.height-.23,p,i?3:4,.19);
      }
      const top=upperByBuilding.get(b.id)!.at(-1)!;
      const roof=inset(top,1.12);
      box(roof.l,roof.r,roof.n,roof.n+1.6,top.height+.16,top.height+.85,p.metal,p.roof);
      upper=undefined;
    }else if(!b.tower){
      // Low parapet, two roof vents, and a contrasting rooftop service core.
      for(const z of [b.n+.36,b.s-.36])box(b.l+b.corner,b.r-b.corner,z-.08,z+.08,b.height+.24,b.height+.61,p.trim);
      const r=inset(b,(b.r-b.l)*.25);
      box(r.l,r.r,b.n+1.8,b.n+4.4,b.height+.25,b.height+.77,p.metal,p.roof);
      for(const dx of [-1,1]) {
        const c=middle(b)+dx*.76;
        box(c-.41,c+.41,b.n+2.35,b.n+3.45,b.height+.77,b.height+1.12,dark,p.roof);
      }
    }
  }
  if (select && select !== anchor.id) return;
  upper=anchor.id;
  let base=anchor.height;
  for(const [level,t] of crown.entries()){
    const p=anchor.palette;
    prism(t,base,t.height,p.wall,p.roof,.7,true);
    prism(expand(t,.21),t.height-.32,t.height+.16,p.trim,p.roof,.78);
    prism(expand(t,.13),base+.30,base+.52,p.metal,p.trim,.76);
    floors(t,base+1.35,t.height,.71,p,level>=2?1.95:2.64);
    fins(t,base+.7,t.height+.14,p,level>=2?3:5,level>=2?.29:.37);
    for(const side of [-1,1]){
      const u=side<0?t.l+.28:t.r-.28;
      box(u-.18,u+.18,t.n+.58,t.s-.6,t.height+.16,t.height+.49,p.metal,p.trim);
    }
    base=t.height;
  }
  const c=crown.at(-1)!;
  const z=(c.n+c.s)/2;
  for(const step of [{w:4.2,h:71.4},{w:2.8,h:72.65},{w:1.4,h:73.8}]){
    prism({l:x-step.w/2,r:x+step.w/2,n:z-step.w/2,s:z+step.w/2},base,step.h,bronze,cream,.21);
    base=step.h;
  }
  box(x-.085,x+.085,z-.085,z+.085,base,tops.crown,bronze,cream);
}
