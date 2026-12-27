import { eastSouthShore } from './east-island.ts';
import { FINISH } from './surface-finish.ts';
import type { Vertex } from './building-art.ts';
import type { Bounds, Point } from './island.ts';

type Shade = 'approach' | 'promenade' | 'promenadeEdge' | 'line' | 'meadow' | 'timber' | 'timberSeam';
type Surface = { polygon: readonly Point[]; shade: Shade; y:number; ground?:true };
type Solid = { corners: readonly Point[]; height:number; base?:number };
type Emit = (a:Vertex,b:Vertex,c:Vertex,color:string,finish?:number)=>void;
const p=(x:number,z:number):Point=>({x,z});
const rect=(l:number,r:number,n:number,s:number)=>[p(l,n),p(r,n),p(r,s),p(l,s)];
const at=(x:number,offset:number)=>p(x,eastSouthShore(x)+offset);
const cx=1184; // F104's fountain, south crossing and park axis.
const crossingZ=-57, pathStart=-53.6, plazaZ=eastSouthShore(cx)-7;
const promenadeXs=[1126,1138,1152,1166,1183,1197,1211,1225,1231,1240];
const join=116.8, tip=128.2, neckHalf=3.0;
const head=[
  p(cx-6.8,join),p(cx+6.8,join),p(cx+8.5,join+2),p(cx+8.5,tip-2.2),
  p(cx+6.4,tip),p(cx-6.4,tip),p(cx-8.5,tip-2.2),p(cx-8.5,join+2),
];
const spine=[p(cx,pathStart),p(cx,-44),p(cx+1,-30),p(cx+4,-13),p(cx+4,3),
  p(cx+1,19),p(cx-2,36),p(cx-2,54),p(cx,71),p(cx,plazaZ)];
const surfaces:Surface[]=[];
const solids:Solid[]=[];
type Edge=readonly [Point,Point];
const rails:Edge[]=[];
const cyan='#266068', slate='#3e5459', ivory='#f3dfb2', brass='#eac278', orange='#a66657';
const lantern='#ffe3a2';
const clipPieces = (xs:readonly number[], near:number, far:number) => xs.slice(1).map((b,i)=>{
  const a=xs[i]!;
  return [at(a,near),at(b,near),at(b,far),at(a,far)];
});
function add(polygon:readonly Point[],shade:Shade,y:number,ground?:true):void{
  surfaces.push({polygon,shade,y,...(ground?{ground}:{})});
}
const ribbon=(points:readonly Point[],half:number,offset=0)=>{
  const axes=points.map((pos,i)=>{
    const a=points[Math.max(0,i-1)]!,b=points[Math.min(points.length-1,i+1)]!;
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz);
    return [p(pos.x-dz/n*(offset+half),pos.z+dx/n*(offset+half)),
      p(pos.x-dz/n*(offset-half),pos.z+dx/n*(offset-half))] as const;
  });
  return axes.slice(1).map(([l,r],i)=>[axes[i]![0],axes[i]![1],r,l]);
};
for(const quad of ribbon(spine,2.4))add(quad,'promenade',.023);
for(const side of [-1,1]) for(const quad of ribbon(spine,.11,side*1.94))add(quad,'promenadeEdge',.024);
for(const [a,b] of [[-62.95,-60.68],[-53.32,-50.82]] as const) add(rect(cx-2.33,cx+2.33,a,b),'approach',.043);
// Keep the actual traffic surface asphalt. Only striping crosses the lanes.
for(let z=-60.4;z+.38<=-53.6;z+=.75)add(rect(cx-1.6,cx+1.6,z,z+.38),'line',.058);

for(const band of clipPieces(promenadeXs,-10.0,-2.1))add(band,'promenade',.0242);
for(const band of clipPieces(promenadeXs,-3.02,-2.7))add(band,'promenadeEdge',.0245);
for(const band of clipPieces(promenadeXs,-9.6,-9.32))add(band,'promenadeEdge',.0245);
for(const x of [1144,1160,1207,1223]) for(const band of clipPieces([x-3.0,x+3.0],-12.5,-9.85))add(band,'approach',.026);
// Follow the bent shore with short convex bays; no decorative concrete
// should claim to be walkable above water beyond the real land collider.
const plazaEdge=(x:number)=>Math.min(plazaZ+3.1,eastSouthShore(x)-2.13);
const plazaXs=[cx-10.4,1183,cx,cx+3,cx+10.4];
for(let i=1;i<plazaXs.length;i++){
  const a=plazaXs[i-1]!,b=plazaXs[i]!;
  add([p(a,plazaZ-8.2),p(b,plazaZ-8.2),p(b,plazaEdge(b)),p(a,plazaEdge(a))],'approach',.025);
}
for(const x of [cx-9,cx+9]){
  add(rect(x-.12,x+.12,plazaZ-6.9,plazaEdge(x+.12)-.22),'promenadeEdge',.026);
}
const neckStart=plazaZ+2.28;
add(head,'timber',.058,true);
// Land already supplies collision at the same grade. Start the over-water
// support on the exact shoreline break, not a second double-sided land slab.
for(const [a,b] of [[cx-neckHalf,1183],[1183,cx+neckHalf]] as const){
  add([p(a,neckStart),p(b,neckStart),at(b,0),at(a,0)],'timber',.058);
  add([at(a,0),at(b,0),p(b,join),p(a,join)],'timber',.058,true);
}
for(let z=neckStart+.44;z+.026<join;z+=.46)add(rect(cx-neckHalf,cx+neckHalf,z,z+.025),'timberSeam',.064);
for(let z=join+.34;z+.028<tip;z+=.46){
  const inset=Math.max(0,join+2-z)*.85+(z>tip-2.2?(z-(tip-2.2))*.97:0);
  add(rect(cx-8.5+inset,cx+8.5-inset,z,z+.025),'timberSeam',.064);
}
for(const side of [-1,1]) rails.push([p(cx+side*neckHalf,neckStart),p(cx+side*neckHalf,join)],
  [p(cx+side*neckHalf,join),p(cx+side*6.8,join)]);
for(let i=1;i<head.length;i++)rails.push([head[i]!,head[(i+1)%head.length]!]);
// The promenade edge protects the main walk. At both ends it stops before
// the full path ends so visitors can walk around onto the natural beach.
for(let i=1;i<promenadeXs.length;i++){
  const a=promenadeXs[i-1]!,b=promenadeXs[i]!;
  for(const [l,r] of [[Math.max(a,1128),Math.min(b,cx-neckHalf)],[Math.max(a,cx+neckHalf),Math.min(b,1238)]] as const)
    if(r>l)rails.push([at(l,-2.19),at(r,-2.19)]);
}

const planterCenters=[p(cx-7.5,plazaZ-6),p(cx+7.5,plazaZ-6),p(cx-5.0,-40),p(cx+5.0,-40),
  p(cx-7.4,-5),p(cx+9.4,-5),p(cx-7.7,51),p(cx+4.4,51)];
const benchCenters=[...([1144,1160,1207,1223].map(x=>at(x,-10.8))),
  p(cx-6,plazaZ-2.7),p(cx+6,plazaZ-2.7),p(cx-5.4,tip-2.42),p(cx+5.4,tip-2.42)];
const shelters=[p(cx-6.2,plazaZ-2.9),p(cx+6.2,plazaZ-2.9)];
const bollards=[-3.15,-1.69,1.69,3.15].map(d=>p(cx+d,neckStart-.82));
const pathLights=[p(cx-3.15,-35),p(cx+6.9,-12),p(cx-3.25,12),p(cx+1.19,40),p(cx+2.85,66),
  at(1135,-8.6),at(1167,-8.65),at(1200,-8.65),at(1235,-8.65)];
// Lamps and planters at the parkway sit on small paved pads.
for(const at of [...planterCenters,...pathLights]){
  add(rect(at.x-1.52,at.x+1.52,at.z-1.22,at.z+1.22),'approach',.026);
}
for(const at of planterCenters)solids.push({corners:rect(at.x-1.32,at.x+1.32,at.z-.92,at.z+.92),height:.59});
for(const at of benchCenters)solids.push({corners:rect(at.x-1.2,at.x+1.2,at.z-.3,at.z+.3),height:.72});
for(const at of bollards)solids.push({corners:rect(at.x-.14,at.x+.14,at.z-.14,at.z+.14),height:.86});
for(const sh of shelters)for(const d of [-1,1])for(const f of [-1,1]){
  const x=sh.x+d*2.7,z=sh.z+f*1.2;
  solids.push({corners:rect(x-.12,x+.12,z-.12,z+.12),height:2.9});
}
for(const at of pathLights)solids.push({corners:rect(at.x-.13,at.x+.13,at.z-.13,at.z+.13),height:3.1});

export const WATERFRONT={
  surfaces,solids,rails,head,spine,neckStart,join,tip,crossingZ,
  center:p(cx,plazaZ),lookout:p(cx,tip-1.3),
  bounds:{min:p(1125,-63),max:p(1242,tip+.2)} satisfies Bounds,
  viewBounds:{min:p(1136,70),max:p(1230,140)} satisfies Bounds,
  preview:{ shore:p(cx,plazaZ-5), pier:p(cx,join+6.1), path:p(cx,-61.8) },
} as const;

export function insideWaterfrontSolid(point:Point,pad:number):boolean {
  if(point.x<WATERFRONT.bounds.min.x-pad||point.x>WATERFRONT.bounds.max.x+pad||
    point.z<WATERFRONT.bounds.min.z-pad||point.z>WATERFRONT.bounds.max.z+pad)return false;
  return solids.some(({corners:[a,,b]})=>a&&b&&point.x>=a.x-pad&&point.x<=b.x+pad&&point.z>=a.z-pad&&point.z<=b.z+pad);
}

type WaterfrontPrefabPart = 'waterfront-shelter' | 'waterfront-path-light';

/** Tile art: timber rim/piles, Art Deco pergolas, slatted benches, sunset medallion and capped guardrails. */
export function emitWaterfront(emitFace: Emit, select?: WaterfrontPrefabPart): void {
  let part: WaterfrontPrefabPart | undefined;
  const emit: Emit = select === undefined ? emitFace : (...face) => {
    if (part === select) emitFace(...face);
  };
  const quad=(a:Vertex,b:Vertex,c:Vertex,d:Vertex,col:string,finish?:number)=>{
    emit(a,b,c,col,finish);emit(a,c,d,col,finish);
  };
  function box(x:number,z:number,dx:number,dz:number,low:number,high:number,sides:string,top=sides,finish?:number) {
    const l=x-dx/2,r=x+dx/2,n=z-dz/2,s=z+dz/2;
    quad([l,high,n],[l,high,s],[r,high,s],[r,high,n],top,finish);
    quad([l,low,n],[l,high,n],[r,high,n],[r,low,n],sides,finish);
    quad([r,low,s],[r,high,s],[l,high,s],[l,low,s],sides,finish);
    quad([l,low,s],[l,high,s],[l,high,n],[l,low,n],sides,finish);
    quad([r,low,n],[r,high,n],[r,high,s],[r,low,s],sides,finish);
  }
  function beam(a:Point,b:Point,width:number,low:number,high:number,color:string,top=color,finish?:number){
    const len=Math.hypot(b.x-a.x,b.z-a.z),u=width*(b.z-a.z)/2/len,v=-width*(b.x-a.x)/2/len;
    const c=p(a.x+u,a.z+v),d=p(a.x-u,a.z-v),e=p(b.x-u,b.z-v),f=p(b.x+u,b.z+v);
    quad([c.x,high,c.z],[d.x,high,d.z],[e.x,high,e.z],[f.x,high,f.z],top,finish);
    for(const [j,k] of [[c,d],[d,e],[e,f],[f,c]] as const)
      quad([k.x,low,k.z],[k.x,high,k.z],[j.x,high,j.z],[j.x,low,j.z],color,finish);
  }
  for(const [a,b] of rails){
    const len=Math.hypot(b.x-a.x,b.z-a.z),pieces=Math.ceil(len/1.82);
    beam(a,b,.12,.87,.984,cyan,brass);
    beam(a,b,.055,.34,.405,cyan);
    beam(a,b,.055,.59,.65,cyan);
    for(let i=0;i<pieces;i++){
      const t=i/pieces,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
      box(x,z,.128,.128,.053,.99,cyan);
      box(x,z,.168,.168,.983,1.017,brass);
    }
  }
  for(let i=1;i<head.length;i++){
    const a=head[i]!,b=head[(i+1)%head.length]!;
    beam(a,b,.24,-.24,.048,'#784d40','#b98764');
  }
  for(const d of [-1,1]){
    beam(p(cx+d*neckHalf,neckStart),p(cx+d*neckHalf,join),.24,-.28,.048,'#775443','#ba916b');
    for(let z=105;z<=join;z+=3.8)box(cx+d*2.66,z,.36,.36,-1.06,.008,'#68544a');
    for(const z of [119.2,124.5])box(cx+d*7.69,z,.42,.42,-1.18,.008,'#68544a');
  }

  for(const [i,at] of planterCenters.entries()){
    box(at.x,at.z,2.64,1.84,.025,.52,orange,slate);
    box(at.x,at.z,2.72,1.91,.51,.59,ivory,'#635943');
    box(at.x,at.z,.22,.21,.56,3.53,'#9b7955','#75624d');
    for(let k=0;k<8;k++){
      const a=(k+.21)*Math.PI/4, ux=Math.cos(a),uz=Math.sin(a);
      const root:Vertex=[at.x,3.55,at.z],mid:Vertex=[at.x+ux*.85,3.66,at.z+uz*.85];
      const tip:Vertex=[at.x+ux*1.76,3.1+(k%2)*.12,at.z+uz*1.76];
      const l:Vertex=[mid[0]-uz*.35,3.44,mid[2]+ux*.35],r:Vertex=[mid[0]+uz*.35,3.43,mid[2]-ux*.35];
      for(const [a,b,c,color] of [[root,l,mid,'#307153'],[root,mid,r,'#6f9c51'],
        [l,tip,mid,'#47875b'],[mid,tip,r,'#80a95d']] as const){
        emit(a,b,c,color);emit(c,b,a,color);
      }
    }
    for(let j=0;j<6;j++){
      const x=at.x+(j-2.5)*.37,z=at.z+(j%2?.36:-.36);
      box(x,z,.29,.26,.56,.72,j%2?'#537e52':'#708b48');
      box(x,z,.08,.08,.72,.78,(j+i)%2?'#f7cf71':'#db8670');
    }
  }
  for(const at of benchCenters){
    const base=at.z>=join?.058:.025;
    for(const s of [-1,1])box(at.x+s*.96,at.z,.12,.57,base,base+.43,cyan);
    for(let i=0;i<4;i++)box(at.x,at.z+i*.13-.20,2.4,.11,base+.43,base+.49,'#99624e','#cc986f');
    for(let i=0;i<3;i++)box(at.x,at.z-.31,2.39,.075,base+.55+i*.115,base+.624+i*.115,'#a7735f','#dfac83');
    for(const s of [-1,1])box(at.x+s*.96,at.z-.31,.095,.095,base+.43,base+.9,cyan);
  }
  for(const at of bollards){
    box(at.x,at.z,.28,.28,.025,.77,cyan);
    box(at.x,at.z,.30,.30,.72,.84,brass,ivory);
  }
  part = 'waterfront-shelter';
  for(const at of shelters){
    if (select && at !== shelters[0]) continue;
    for(const d of [-1,1])for(const f of [-1,1]){
      const x=at.x+d*2.7,z=at.z+f*1.2;
      box(x,z,.24,.24,.025,2.91,cyan);
      box(x,z,.34,.34,.025,.42,ivory);
      box(x,z,.31,.31,2.69,2.92,ivory);
    }
    for(const f of [-1,1]){
      box(at.x,at.z+f*1.25,6.12,.29,2.93,3.12,cyan,ivory);
      box(at.x,at.z+f*1.411,5.86,.068,3.01,3.075,brass);
    }
    for(let i=0;i<11;i++)box(at.x+(i-5)*.525,at.z,.22,2.94,3.14,3.28,'#b17f62','#d6b18c');
    for(const d of [-1,1]) box(at.x+d*1.88,at.z,.53,.42,2.69,2.80,lantern,lantern,FINISH.windowLit);
  }
  part = 'waterfront-path-light';
  for(const at of pathLights){
    if (select && at !== pathLights[0]) continue;
    box(at.x,at.z,.26,.26,.027,.41,cyan);
    box(at.x,at.z,.10,.10,.41,2.95,cyan);
    box(at.x,at.z,.39,.39,2.78,2.96,lantern,ivory,FINISH.windowLit);
    box(at.x,at.z,.44,.44,2.96,3.08,cyan);
    box(at.x,at.z,.23,.23,3.08,3.15,brass);
  }
  part = undefined;
  // An inlaid compass/sun centered on the widened deck, with warm rail lanterns.
  for(let j=0;j<24;j++){
    const a=j*Math.PI/12,b=(j+1)*Math.PI/12;
    const point=(k:number,r:number):Vertex=>[cx+Math.cos(k)*r,.073,tip-5.7+Math.sin(k)*r];
    quad(point(a,1.81),point(a,1.70),point(b,1.70),point(b,1.81),brass);
    if(j%3===0)emit(point(a,1.55),point(a-.12,.49),point(a+.12,.49),j%2?ivory:cyan);
  }
  for(const x of [cx-7.92,cx+7.92])for(const z of [join+3.0,tip-3.6]){
    box(x,z,.18,.18,.058,1.33,cyan);
    box(x,z,.31,.31,1.23,1.48,lantern,ivory,FINISH.windowLit);
    box(x,z,.34,.34,1.48,1.55,cyan);
  }
  // Public-route wayfinding without changing NPC routes or adding services.
  for(const z of [-49.4,42,plazaZ-7.5]){
    const x=cx+3.45;
    box(x,z,.10,.10,.025,1.51,cyan);
    box(x,z,.92,.17,1.25,1.68,cyan);
    box(x,z-.088,.55,.033,1.43,1.50,ivory);
    box(x+.25,z-.11,.082,.026,1.36,1.59,ivory);
  }
}
