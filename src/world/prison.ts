import type { Vertex } from './building-art.ts';
import { ruralRoadCenter } from './east-island.ts';
import type { Bounds, Point } from './island.ts';
import { FINISH } from './surface-finish.ts';

/** F100. Local coordinates keep the art, solid footprints and gates aligned. */
const cx = 906, cz = -367;
const pt = (x: number, z: number): Point => ({ x: cx + x, z: cz + z });
const rect = (l: number, r: number, n: number, s: number) => [pt(l,n),pt(r,n),pt(r,s),pt(l,s)];
const boundsOf = (pts: readonly Point[]): Bounds => ({
  min: { x: Math.min(...pts.map(p=>p.x)), z: Math.min(...pts.map(p=>p.z)) },
  max: { x: Math.max(...pts.map(p=>p.x)), z: Math.max(...pts.map(p=>p.z)) },
});
const outer = [pt(-43,40),pt(43,40),pt(46,-8),pt(0,-39),pt(-46,-8)];
const inner = [pt(-36,33),pt(36,33),pt(39,-4.5),pt(0,-31),pt(-39,-4.5)];
const fences = [outer,inner].flatMap((ring,index)=>ring.flatMap((a,i)=>{
  const b = ring[(i+1)%ring.length]!;
  const gate = index ? 3 : 3.5;
  return (i===0 ? [[a,pt(-gate,a.z-cz)],[pt(gate,a.z-cz),b]] : [[a,b]])
    .map(([u,v])=>({a:u!,b:v!,height:index ? 2.45 : 3.1}));
}));
const between=(a:Point,b:Point,t:number):Point=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
// A narrower inspection strip leaves grass visible on both sides.
const perimeterPath=outer.map((a,i)=>{
  const next=(i+1)%outer.length,b=outer[next]!,c=inner[next]!,d=inner[i]!;
  return [between(a,d,.28),between(b,c,.28),between(b,c,.74),between(a,d,.74)];
});
const roadEnd = Math.max(...[-4,0,4].map(dx=>ruralRoadCenter(cx+dx,-1)))+.2;
const lane = rect(-3.7,3.7,19,roadEnd-cz);
const aprons = [rect(-39,39,42,50),rect(-11,11,30,46),rect(-4,4,-7,22),
  rect(-31,-7,-5,22),rect(19,34,6,24),rect(5,17,7,23),
  rect(-34,34,-1,3),rect(-32,-22,-9,0),rect(22,32,-9,0)];
const buildings = [
  { l:-15,r:15,n:-17,s:-6,h:6.4, trim:'#507d7d' },
  { l:-34,r:-20,n:-15,s:-6,h:3.4, trim:'#ad7956' },
  { l:20,r:34,n:-15,s:-6,h:3.4, trim:'#ad7956' },
  { l:-7,r:7,n:-26,s:-20,h:3.6, trim:'#ad7956' },
];
const benches = [[8,12],[14,12],[8,19],[14,19]] as const;
const gym = [[23,11],[30,11],[23,19],[30,19]] as const;
const fenceFootprint = (a: Point,b: Point,w: number): readonly Point[] => {
  const scale=w/Math.hypot(b.x-a.x,b.z-a.z), dx = -(b.z-a.z)*scale, dz = (b.x-a.x)*scale;
  return [{x:a.x+dx,z:a.z+dz},{x:a.x-dx,z:a.z-dz},
    {x:b.x-dx,z:b.z-dz},{x:b.x+dx,z:b.z+dz}];
};
const solids = [
  ...fences.map(({a,b,height})=>({corners:fenceFootprint(a,b,.12),height})),
  ...buildings.map(({l,r,n,s,h})=>({corners:rect(l,r,n,s),height:h})),
  ...outer.map(({x,z})=>({corners:rect(x-cx-1.6,x-cx+1.6,z-cz-1.6,z-cz+1.6),height:6.6})),
  ...benches.map(([x,z])=>({corners:rect(x-1.25,x+1.25,z-.88,z+.88),height:.85})),
  ...gym.map(([x,z])=>({corners:rect(x-.95,x+.95,z-1.2,z+1.2),height:1.15})),
  ...[-1,1].map(side=>({corners:rect(-19.28,-18.72,8.5+side*12-.28,8.5+side*12+.28),height:3.4})),
  {corners:rect(6,10,34.4,38.2),height:3},
  {corners:rect(-6.3,-4.5,51.25,51.90),height:2.1},
  ...[[-12,26],[15,26],[-18,-2],[18,-2]].map(([x,z])=>
    ({corners:rect(x!-.16,x!+.16,z!-.16,z!+.16),height:5.8})),
];
export const PRISON = {
  name:'Heron Key Correctional Center',
  center:pt(0,0), entry:pt(0,45), yard:pt(0,14), outer,inner,fences,lane,aprons,
  gateCenters:[pt(0,40),pt(0,33)], perimeterPath, buildings, solids,
  viewBounds:{ min:pt(-53,-46),max:pt(53,59) },
  bounds:boundsOf([...lane,pt(-50,-43),pt(50,53)]),
} as const;

export function insidePrisonSolid(p: Point, padding: number): boolean {
  const {min,max}=PRISON.bounds;
  if (p.x<min.x-padding||p.x>max.x+padding||p.z<min.z-padding||p.z>max.z+padding) return false;
  return solids.some(({corners})=>corners.every((a,i)=>{
    const b=corners[(i+1)%corners.length]!;
    return (b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x)>=-padding*Math.hypot(b.x-a.x,b.z-a.z);
  }));
}

type Face = (a: Vertex,b: Vertex,c: Vertex,color: string,finish?: number)=>void;
type PrisonPrefabPart = 'prison-block' | 'prison-gatehouse';

/** Low-poly original shapes baked into the corresponding terrain tiles. */
export function emitPrison(emitFace: Face, select?: PrisonPrefabPart): void {
  let part: PrisonPrefabPart | undefined;
  const emit: Face = select === undefined ? emitFace : (...face) => {
    if (part === select) emitFace(...face);
  };
  const steel='#52676b', zinc='#a3b2ac', dark='#344950', amber='#dbb35e';
  const world = ([x,y,z]:Vertex):Vertex => [cx+x,y,cz+z];
  const quad = (a:Vertex,b:Vertex,c:Vertex,d:Vertex,color:string,finish?:number)=>{
    emit(world(a),world(b),world(c),color,finish); emit(world(a),world(c),world(d),color,finish);
  };
  const slab=(q:readonly Point[],lo:number,hi:number,c:string,top=c,finish?:number)=>{
    const v=(p:Point,y:number):Vertex=>[p.x-cx,y,p.z-cz];
    for(let i=0;i<4;i++){const a=q[i]!,b=q[(i+1)%4]!;quad(v(a,lo),v(a,hi),v(b,hi),v(b,lo),c,finish);}
    quad(v(q[0]!,hi),v(q[3]!,hi),v(q[2]!,hi),v(q[1]!,hi),top,finish);
  };
  const box=(l:number,r:number,n:number,s:number,lo:number,hi:number,c:string,top=c,finish?:number)=>
    slab(rect(l,r,n,s),lo,hi,c,top,finish);
  const stroke=(x:number,z:number,u:number,v:number,y:number,width:number,color:string)=>
    slab(fenceFootprint(pt(x,z),pt(u,v),width/2),y-.005,y,color);
  const arc=(x:number,z:number,r:number,a:number,b:number,y:number,width:number,color:string,segments:number)=>{
    for(let i=0;i<segments;i++){
      const s=a+(b-a)*i/segments,t=a+(b-a)*(i+1)/segments;
      stroke(x+r*Math.cos(s),z+r*Math.sin(s),x+r*Math.cos(t),z+r*Math.sin(t),y,width,color);
    }
  };

  function fence(a:Point,b:Point,h:number,leaf=false) {
    const length=Math.hypot(b.x-a.x,b.z-a.z), at=(t:number):Point=>({
      x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,
    });
    if(!leaf) slab(fenceFootprint(a,b,.14),.02,.16,'#a0a297','#bab7a4');
    for(const y of [.24,h-.7,h-.12]) slab(fenceFootprint(a,b,.038),y,y+.08,steel,zinc);
    const count=Math.ceil(length/.54);
    for(let i=1;i<count;i++){
      const q=at(i/count);
      const x=q.x-cx,z=q.z-cz;
      box(x-.018,x+.018,z-.018,z+.018,.25,h-.08,zinc);
    }
    const panels=Math.ceil(length/4.2);
    for(let i=0;i<=panels;i++){
      const q=at(i/panels),x=q.x-cx,z=q.z-cz;
      box(x-.079,x+.079,z-.079,z+.079,.04,h,steel,zinc);
    }
  }
  for(const {a,b,height} of fences) fence(a,b,height);
  for(const [i,p] of PRISON.gateCenters.entries()){
    const w=i?3:3.5,z=p.z-cz;
    for(const sign of [-1,1]){
      const x=sign*w;
      fence(pt(x,z),pt(x+sign*.22,z-3.1),i?2.36:2.9,true);
      box(x-.15,x+.15,z-.15,z+.15,.04,i?2.6:3.24,dark,amber);
      for(let j=0;j<4;j++) box(x-.16,x+.16,z-.16,z+.16,.32+j*.29,.44+j*.29,amber);
    }
  }

  for(const [i,p] of outer.entries()){
    const x=p.x-cx,z=p.z-cz;
    box(x-1.6,x+1.6,z-1.6,z+1.6,.02,.4,'#aaa894','#c3bdab');
    box(x-1.27,x+1.27,z-1.27,z+1.27,.4,5.25,'#b7b5a4','#d2cabb');
    box(x-2.05,x+2.05,z-2.05,z+2.05,5.2,5.63,dark,'#789091');
    box(x-1.97,x+1.97,z-1.97,z+1.97,5.63,6.8,'#305960','#436974',FINISH.windowLit);
    for(const d of [-1.96,0,1.96]){
      box(x+d-.05,x+d+.05,z-2,z+2,5.64,5.73,steel);
      for(const side of [-1.98,1.98]){
        box(x+d-.073,x+d+.073,z+side-.035,z+side+.035,5.63,6.83,zinc);
        if(d===0) box(x+side-.035,x+side+.035,z-.073,z+.073,5.63,6.83,zinc);
      }
    }
    box(x-2.23,x+2.23,z-2.23,z+2.23,6.81,7.13,dark,'#47636a');
    box(x+.46,x+.98,z+.38,z+.9,7.13,7.44,steel,zinc);
    if(i===2) box(x-.08,x+.08,z-.08,z+.08,7.13,8.62,steel,amber);
  }

  part = 'prison-block';
  for(const [i,{l,r,n,s,h,trim}] of buildings.entries()){
    if (select && i !== 0) continue;
    box(l,r,n,s,.04,.48,'#98968a');
    box(l,r,n,s,.48,h-.21,i?'#c6b297':'#b9b8a7');
    box(l-.19,r+.19,n-.18,s+.18,h-.23,h,trim,i?'#a58c77':'#798a86');
    for(const x of [l+.11,r-.11]){
      box(x-.07,x+.07,n-.015,s+.015,.48,h-.22,trim);
    }
    box(l+.8,r-.8,s,s+.045,h-1.2,h-1.01,trim);
    for(let x=l+1.4;x<=r-1.4;x+=2.75) {
      for(const y of i?[1.6]:[1.65,3.75]){
        box(x-.67,x+.67,s,s+.073,y,y+.92,dark);
        box(x-.56,x+.56,s+.073,s+.102,y+.1,y+.84,'#42636a','#527780',FINISH.windowDark);
        for(const bar of [-.34,0,.34]) box(x+bar-.027,x+bar+.027,s+.10,s+.15,y+.06,y+.87,zinc);
      }
    }
    const x=(l+r)/2;
    box(x-.88,x+.88,s+.11,s+.22,.04,2.38,dark);
    box(x-.75,x+.75,s+.22,s+.27,.06,2.27,trim);
    box(x-.028,x+.028,s+.26,s+.29,.09,2.26,dark);
    box(x-1.28,x+1.28,s+.01,s+.85,2.46,2.62,trim);
    for(const z of [n+.9,(n+s)/2]){
      box(r,r+.32,z-.46,z+.46,.67,1.56,steel,zinc);
      for(let f=0;f<3;f++) box(r+.32,r+.35,z-.32,z+.32,.83+f*.19,.88+f*.19,dark);
    }
    // Flat roof textures come from parapets, tar seams and vent housings.
    for(const z of [n+.14,s-.14]) box(l,r,z-.11,z+.11,h,h+.28,trim);
    for(const xEdge of [l+.12,r-.12]) box(xEdge-.105,xEdge+.105,n+.25,s-.25,h,h+.28,trim);
    for(let u=l+2;u<r-1;u+=i?4.7:5.1) box(u,u+.06,n+.29,s-.29,h,h+.012,'#657375');
    for(const xOff of i?[0]:[-8,8]){
      box(x+xOff-1,x+xOff+1,n+1.4,n+2.8,h,h+.62,steel,zinc);
      for(let v=0;v<4;v++) box(x+xOff-.74,x+xOff+.74,n+1.59+v*.24,n+1.65+v*.24,h+.62,h+.66,dark);
    }
  }
  part = 'prison-gatehouse';
  box(6,10,34.4,38.2,.04,3,'#b9bdb1');
  box(5.8,10.2,34.2,38.4,2.83,3.13,steel,'#789499');
  box(5.97,6,34.65,37.9,1.22,2.36,'#37646b','#457683',FINISH.windowLit);
  box(6.32,9.68,38.2,38.24,1.22,2.36,'#37646b','#457683',FINISH.windowLit);

  part = undefined;
  // Two short court ends, painted keys and arcs, plus physical hoop posts.
  box(-31,-7,-5,22,.036,.049,'#487a70');
  box(-21.55,-16.45,17.1,21,.049,.051,'#a86c53');
  box(-21.55,-16.45,-4,-.1,.049,.051,'#a86c53');
  const paint='#eee7d2';
  for(const z of [-4,8.5,21]) stroke(-30,z,-8,z,.055,.10,paint);
  for(const x of [-30,-8]) stroke(x,-4,x,21,.055,.10,paint);
  arc(-19,8.5,2.0,0,Math.PI*2,.056,.10,paint,24);
  for(const sign of [-1,1]){
    const z=8.5+sign*12.5,key=8.5+sign*8.6;
    for(const x of [-21.55,-16.45]) stroke(x,z,x,key,.057,.10,paint);
    stroke(-21.55,key,-16.45,key,.057,.10,paint);
    const a=sign>0 ? Math.PI : 0;
    arc(-19,key,2.15,a,a+Math.PI,.058,.10,paint,15);
    const hoop=8.5+sign*10.4,post=8.5+sign*12;
    box(-19.18,-18.82,post-.18,post+.18,.05,3.65,steel);
    box(-19.12,-18.88,Math.min(hoop,post),Math.max(hoop,post),3.12,3.25,steel);
    const back=hoop+sign*.42;
    box(-19.98,-18.02,back-.08,back+.08,3.07,4.27,paint);
    box(-19.42,-18.58,back-sign*.102-.025,back-sign*.102+.025,3.2,3.65,'#bf7150');
    arc(-19,hoop-sign*.07,.30,0,Math.PI*2,3.09,.048,'#df854b',12);
  }

  for(const [x,z] of benches){
    for(const d of [-.94,.94]) box(x+d-.09,x+d+.09,z-.70,z+.70,.05,.79,steel);
    for(const d of [-.26,0,.26]) box(x-1.25,x+1.25,z+d-.118,z+d+.118,.78,.88,'#9b7958','#bb9160');
    for(const s of [-1,1]) box(x-1.25,x+1.25,z+s*.73-.17,z+s*.73+.17,.43,.54,'#987454','#ba945f');
  }
  box(19,34,6,24,.035,.046,'#706c68');
  for(const [x,z] of gym){
    box(x-.43,x+.43,z-1.1,z+1.1,.07,.17,steel);
    for(const d of [-.77,.78]) box(x-.09,x+.09,z+d-.12,z+d+.12,.16,.53,steel);
    box(x-.38,x+.38,z-1.08,z+1.08,.51,.63,dark,'#3e5b65');
    for(const d of [-.69,.69]) box(x+d-.055,x+d+.055,z+.52,z+.65,.12,1.29,zinc);
    box(x-1.0,x+1.0,z+.55,z+.61,1.11,1.18,zinc);
    for(const d of [-.83,.83]) box(x+d-.08,x+d+.08,z+.37,z+.78,.94,1.35,dark);
  }

  // Wayfinding and painted hatch marks at the vehicle entrance.
  for(const x of [-35,-32,-29,-26,-23,-20,20,23,26,29,32,35])
    stroke(x,46.6,x,49.5,.047,.075,paint);
  for(const x of [-17,17]){
    stroke(x-1.6,44.4,x+1.6,44.4,.048,.095,paint);
    const dir=Math.sign(x);
    stroke(x+dir*1.6,44.4,x+dir*.74,43.76,.048,.095,paint);
    stroke(x+dir*1.6,44.4,x+dir*.74,45.04,.048,.095,paint);
  }
  box(-6.30,-4.5,51.25,51.90,.06,.37,'#a5a290');
  box(-6.17,-6.02,51.47,51.68,.36,2.11,steel);
  box(-4.81,-4.66,51.47,51.68,.36,2.11,steel);
  box(-6.32,-4.5,51.42,51.78,1.23,2.15,'#2d565b','#426968');
  // Pixel glyphs are geometry, not an external font/texture.
  const glyphs:Record<string,readonly string[]> = {
    H:['101','101','111','101','101'], K:['101','101','110','101','101'],
    C:['111','100','100','100','111'], O:['111','101','101','101','111'],
    R:['110','101','110','101','101'], E:['111','100','110','100','111'],
    T:['111','010','010','010','010'], I:['111','010','010','010','111'],
    N:['101','111','111','111','101'], Y:['101','101','010','010','010'], ' ':['000','000','000','000','000'],
  };
  const sign=(str:string,x:number,z:number,y:number,cell:number)=>{
    [...str].forEach((letter,i)=>glyphs[letter]?.forEach((row,j)=>[...row].forEach((v,k)=>{
      if(v!=='1')return;
      const xx=x+(i*4+k)*cell, yy=y-j*cell;
      box(xx,xx+cell*.85,z,z+.016,yy,yy+cell*.85,paint);
    })));
  };
  sign('HERON KEY',-6.20,51.783,1.81,.046);
  sign('CORRECTION',-2.55,-5.994,5.55,.137);
  for(const z of [30.5,41.7]){
    for(let i=-3;i<=3;i++) stroke(i-.39,z,i+.39,z+.63,.050,.13,amber);
  }
  for(const [x,z] of [[-12,26],[15,26],[-18,-2],[18,-2]] as const){
    box(x-.16,x+.16,z-.16,z+.16,.04,.35,'#9c9f96');
    box(x-.075,x+.075,z-.075,z+.075,.35,5.68,steel);
    box(x-.34,x+.34,z-.18,z+.18,5.55,5.85,dark);
    box(x-.28,x+.28,z+.18,z+.22,5.60,5.77,'#d7c795','#d7c795',FINISH.windowLit);
  }
}
