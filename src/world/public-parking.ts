import type { Vertex } from './building-art.ts';
import { DOWNTOWN } from './downtown.ts';
import type { Point } from './island.ts';
import { FINISH } from './surface-finish.ts';

const parcel = DOWNTOWN.blocks.find(b => b.id === DOWNTOWN.reservations.parkingDeck)!;
const x = parcel.min.x, n = parcel.min.z + 7, s = parcel.max.z - 1;
const l = x + 1, r = parcel.max.x - 1, join = n + 21, height = 3.65;
const carL = r - 7, walkR = l + 2.75;
const concrete = '#b7b3a5', fascia = '#f2deaf', teal = '#275b5f', ink = '#233e42';
const yellow = '#f8c963', white = '#efe3cb';
const rect = (l:number,r:number,n:number,s:number) => [{x:l,z:n},{x:r,z:n},{x:r,z:s},{x:l,z:s}];
const within = (p:Point,l:number,r:number,n:number,s:number) => p.x>=l&&p.x<=r&&p.z>=n&&p.z<=s;
export const PUBLIC_PARKING = {
  bounds: {min:{x:l,z:n-6},max:{x:r,z:s+.22}},
  deck: {min:{x:l,z:join},max:{x:r,z:s}},
  car: {x:(carL+r)/2,z:n-3,yaw:0},
  walk: {x:(l+walkR)/2,z:n-1},
  approach: rect(l,r,-121.7,n+.1),
  courtyard: rect(l,r,n,s),
  height,n,join,carL,walkR,
} as const;

/** The lower storey is independent. A car below the upper slab never
 * teleports onto it; only the seamed vehicular slope admits the upper route. */
export function parkingDriveSupport(p:Point, previous:number):number|null {
  if (within(p,carL,r,n,join)) return height*(p.z-n)/(join-n);
  if (previous>height-.55 && within(p,l,r,join,s)) return height;
  return null;
}

/** Upper exit probes use the car's storey, never the grade directly below. */
export function parkingUpperSupport(p:Point, current:number):number|null {
  if (current < .35) return null;
  if (within(p,carL,r,n,join)) {
    const y = height*(p.z-n)/(join-n);
    return Math.abs(y-current)<.7 ? y : null;
  }
  return Math.abs(current-height)<.7 && within(p,l,r,join,s) ? height : null;
}

type Emit = (a:Vertex,b:Vertex,c:Vertex,color:string,finish?:number)=>void;
type Collision = (a:Vertex,b:Vertex,c:Vertex)=>void;
export function emitPublicParking(send:Emit, collide?:Collision, cutaway?:Emit):void {
  let emit=send;
  const v=(x:number,y:number,z:number):Vertex=>[x,y,z];
  const quad=(a:Vertex,b:Vertex,c:Vertex,d:Vertex,color:string,solid=false,finish?:number)=>{
    emit(a,b,c,color,finish); emit(a,c,d,color,finish);
    if(solid){collide?.(a,b,c);collide?.(a,c,d);}
  };
  const top=(l:number,r:number,n:number,s:number,yn:number,ys:number,color:string,solid=false,finish?:number)=>
    quad(v(l,yn,n),v(l,ys,s),v(r,ys,s),v(r,yn,n),color,solid,finish);
  const box=(l:number,r:number,n:number,s:number,base:number,y:number,color:string,solid=false,tint=color)=>{
    top(l,r,n,s,y,y,tint,solid);
    quad(v(l,base,n),v(l,y,n),v(r,y,n),v(r,base,n),color,solid);
    quad(v(r,base,n),v(r,y,n),v(r,y,s),v(r,base,s),color,solid);
    quad(v(r,base,s),v(r,y,s),v(l,y,s),v(l,base,s),color,solid);
    quad(v(l,base,s),v(l,y,s),v(l,y,n),v(l,base,n),color,solid);
    if(base>.3) quad(v(l,base,n),v(r,base,n),v(r,base,s),v(l,base,s),color,solid);
  };
  const railX=(x:number,n:number,s:number,yn:number,ys:number)=>{
    quad(v(x,yn-.23,n),v(x,ys-.23,s),v(x,ys+.28,s),v(x,yn+.28,n),teal,true);
    quad(v(x,yn+.28,n),v(x,ys+.28,s),v(x,ys-.23,s),v(x,yn-.23,n),teal,true);
    for(let z=n+.35;z<s;z+=1.55){
      const y=yn+(ys-yn)*(z-n)/(s-n);
      box(x-.053,x+.053,z-.05,z+.05,y+.24,y+.98,ink);
    }
    quad(v(x-.045,yn+.91,n),v(x-.045,ys+.91,s),v(x+.045,ys+.91,s),v(x+.045,yn+.91,n),yellow);

  };
  // Lower floor panels and the full-width open roof deck. Three visual
  // color blocks distinguish the public aisle, ramps and pedestrian strip.
  emit=cutaway??send;
  box(l,r,join,s,height-.36,height,concrete,true,'#aca89a');
  emit=send;
  for(const z of [join+.4,s-.4]) for(const px of [l+.4,l+8.2,carL-.7,r-.45]){
    box(px-.28,px+.28,z-.28,z+.28,0,height-.32,concrete,true);
    box(px-.31,px+.31,z-.31,z+.31,0,.62,teal);
    box(px-.32,px+.32,z-.32,z+.32,.53,.62,yellow);
  }
  for(const [a,b,color] of [[carL,r,'#8e9187'],[l,walkR,'#bea17f']] as const){
    top(a,b,n,join,0,height,color,true);
    const endA=v(a,0,join), endB=v(b,0,join), endC=v(b,height,join), endD=v(a,height,join);
    quad(endA,endB,endC,endD,concrete,true);
    // Closed ramp flanks prevent entry and undercut from the adjacent
    // level. The ascent surfaces themselves keep a single upward normal.
    for(const xx of [a,b]){
      const A=v(xx,0,n),B=v(xx,0,join),C=v(xx,height,join);
      emit(A,B,C,concrete);
      collide?.(A,B,C); collide?.(A,C,B);
      railX(xx,n,join,0,height);
    }
  }
  // Drain channels, demarcated lanes and half-kerb bump strips.
  for(let i=1;i<=13;i++){
    const z=n+i*1.45,y=height*(z-n)/(join-n)+.018;
    top(carL+.14,carL+.30,z,z+.43,y,y+.074,yellow);
    top(r-.30,r-.14,z,z+.43,y,y+.074,yellow);
    top(l+.41,walkR-.41,z,z+.055,y,y+.01,white);
  }
  for(let i=0;i<8;i++){
    const bx=l+1.15+i*2.35;
    for(const y of [.04,height+.014]){
      emit=y>1?(cutaway??send):send;
      top(bx,bx+.08,s-4.9,s-.6,y,y,white);
      top(bx+.25,bx+2.10,s-1.11,s-.98,y,y,yellow);
      box(bx+.29,bx+2.02,s-.95,s-.73,y,y+.10,ink);
    }
  }
  emit=cutaway??send;
  top(l+.1,carL-.6,s-5,s-4.91,height+.012,height+.012,white);
  top(l+.35,l+2.35,join+.02,s-6,height+.016,height+.016,'#b89d75');
  for(let i=0;i<9;i++){
    const z=join+2+i*.9;
    top(l+.55,l+2.10,z,z+.10,height+.019,height+.019,white);
  }
  // Raised perimeter stops cars and people; rail above it leaves an
  // uninterrupted view of the Art Deco skyline from street and deck.
  box(l,r,s-.20,s,height,height+.72,teal,true);
  box(l,l+.20,join,s,height,height+.72,teal,true);
  box(r-.20,r,join,s,height,height+.72,teal,true);
  box(walkR,carL,join,join+.21,height,height+.72,teal,true);
  for(const [a,b,z] of [[l,r,s-.11],[walkR,carL,join+.09]] as const){
    box(a,b,z-.05,z+.05,height+.86,height+.94,yellow);
    for(let px=a+.35;px<b;px+=1.4)box(px-.04,px+.04,z-.04,z+.04,height+.68,height+.92,ink);
  }
  for(const xx of [l+.10,r-.10]){
    box(xx-.05,xx+.05,join,s,height+.86,height+.94,yellow);
    for(let z=join+.55;z<s;z+=1.4)box(xx-.04,xx+.04,z-.04,z+.04,height+.68,height+.92,ink);
  }
  // Streamed original motifs: Art Deco steps, rounded sign impression,
  // inset lamps and cream/turquoise banding. No runtime light is added.
  for(const z of [join+.08,s-.08]){
    box(l,r,z-.083,z+.083,height-.35,height-.26,teal);
    box(l,r,z-.083,z+.083,height-.22,height-.13,fascia);
    for(const px of [l+2,l+8,l+14,l+20,r-2]){
      box(px-.28,px+.28,z-.075,z+.075,height-.41,height-.20,ink);
      const side=z<join+.2?z-.076:z+.076;
      quad(v(px-.20,height-.38,side),v(px+.20,height-.38,side),
        v(px+.20,height-.28,side),v(px-.20,height-.28,side),white,false,FINISH.windowLit);
    }
  }
  emit=send;
  const glyph:Record<string,string[]>={P:['110','101','110','100','100'],A:['010','101','111','101','101'],
    R:['110','101','110','101','101'],K:['101','101','110','101','101'],
    I:['111','010','010','010','111'],N:['101','111','111','111','101'],G:['011','100','101','101','011'],
    U:['101','101','101','101','111'],B:['110','101','110','101','110'],L:['100','100','100','100','111'],C:['011','100','100','100','011']};
  const text=(message:string,cx:number,y:number,z:number,scale:number,front=true)=>{
    const dir=front?-1:1, start=cx-dir*message.length*2*scale;
    [...message].forEach((letter,i)=>glyph[letter]?.forEach((line,j)=>[...line].forEach((on,k)=>{
      if(on!=='1')return;
      const X=start+dir*(i*4+k)*scale,Y=y-j*scale;
      quad(v(X,Y-scale,z),v(X+dir*scale,Y-scale,z),v(X+dir*scale,Y,z),v(X,Y,z),white,false,FINISH.windowLit);
    })));
  };
  const mid=(walkR+carL)/2;
  for(const px of [walkR+1.15,carL-1.15]){
    box(px-.30,px+.30,n+.15,n+1.0,0,4.57,teal,true);
    box(px-.42,px+.42,n+.05,n+1.1,4.23,4.5,fascia);
    box(px-.53,px+.53,n-.05,n+1.2,4.55,4.7,yellow);
  }
  box(walkR+.75,carL-.75,n+.28,n+.85,3.54,4.51,teal);
  text('PUBLIC',mid,4.39,n+.276,.075);
  text('PARKING',mid,4.00,n+.275,.080);
  emit=cutaway??send;
  box(mid-3.75,mid+3.75,s-.25,s+.11,height+.15,height+.64,teal);
  text('PUBLIC PARKING',mid,height+.53,s+.116,.072,false);
  emit=send;
  // Apron striping and low drought-tolerant tubs sit clear of both ramps.
  for(let i=0;i<6;i++) {
    const z=n-5.8+i*.85;
    top(carL+3.45,carL+3.55,z,z+.43,.04,.04,yellow);
  }
  for(const px of [walkR+.62,carL-.62]){
    box(px-.58,px+.58,n-3.68,n-1.42,.035,.51,fascia,true);
    box(px-.60,px+.60,n-3.70,n-1.40,.48,.56,teal);
    for(let i=0;i<6;i++){
      const z=n-3.50+i*.36,y=.87+(i%3)*.10;
      box(px-.26,px+.26,z-.18,z+.19,.55,y,'#486f54',false,'#648454');
      box(px-.2,px+.2,z-.14,z+.13,y-.07,y+.13,'#6f8c56');
    }
  }
  for(let i=0;i<6;i++){
    const px=walkR+.65+i*.62;
    box(px-.09,px+.09,n+2.2,n+2.38,0,.79,ink,true);
    box(px-.096,px+.096,n+2.195,n+2.385,.57,.67,yellow);
  }
  // Low ticket office with a protected sidewalk, mullions and a terrazzo
  // canopy. The vehicle ramp and the lower-floor opening remain toll-free.
  const officeX=walkR+3.1, officeZ=n+7.3;
  box(officeX-1.42,officeX+1.42,officeZ-1.04,officeZ+1.04,0,2.52,fascia,true);
  box(officeX-1.70,officeX+1.70,officeZ-1.29,officeZ+1.29,2.42,2.68,teal);
  box(officeX-1.79,officeX+1.79,officeZ-1.36,officeZ+1.36,2.68,2.77,yellow);
  for (const z of [officeZ-1.047,officeZ+1.047]) {
    const windows=[[-1.16,-.48],[-.41,.41],[.48,1.16]] as const;
    for(const [a,b] of windows) {
      quad(v(officeX+a,.96,z),v(officeX+b,.96,z),v(officeX+b,2.03,z),v(officeX+a,2.03,z),ink);
    }
    box(officeX-1.25,officeX+1.25,z-.065,z+.065,.90,.97,teal);
  }
  // Southwest corner's stacked fins repeat the visual language of the
  // skyline and make the structure read as a building from the side.
  for(const px of [l+.70,l+6.6,l+12.6,l+18.6,r-.70]){
    box(px-.15,px+.15,s-.35,s+.16,0,3.55,fascia);
    box(px-.21,px+.21,s-.39,s+.21,3.19,3.54,teal);
    box(px-.21,px+.21,s-.39,s+.21,.06,.54,teal);
  }
  const car=(cx:number,cz:number,y:number,body:string,roof:string)=>{
    const y0=y+.22;
    box(cx-.80,cx+.80,cz-1.89,cz+1.89,y0,y0+.62,body,true);
    box(cx-.65,cx+.65,cz-.97,cz+.74,y0+.57,y0+1.20,'#405767',false,roof);
    box(cx-.76,cx+.76,cz-1.99,cz-1.86,y0+.12,y0+.27,'#667579');
    box(cx-.76,cx+.76,cz+1.86,cz+1.99,y0+.12,y0+.27,'#667579');
    for(const d of [-1,1]){
      const xx=cx+d*.70;
      for(const z of [cz-1.13,cz+1.13]){
        box(xx-.15,xx+.15,z-.31,z+.31,y+.028,y+.47,'#293338');
        box(xx+d*.155-.018,xx+d*.155+.018,z-.15,z+.15,y+.15,y+.34,'#a5a9a0');
      }
      box(xx-.12,xx+.12,cz-1.96,cz-1.85,y0+.32,y0+.50,'#fdf1c7');
      box(xx-.13,xx+.13,cz+1.85,cz+1.96,y0+.32,y0+.48,'#bb3938');
    }
    box(cx-.81,cx+.81,cz-.058,cz+.058,y0+.44,y0+.51,'#aeaeb0');
  };
  car(l+7.1,s-3.1,0,'#607e84','#859c9e');
  car(l+14.1,s-3.1,0,'#b36f53','#cf8c68');
  emit=cutaway??send;
  car(l+4.7,s-3.1,height,'#478d87','#70aaa2');
  car(l+11.7,s-3.1,height,'#b06a52','#d28a75');
  car(l+18.7,s-3.1,height,'#ece3cc','#eee9db');
  const arrow=(px:number,pz:number)=>{
    const y=height+.023;
    top(px-.105,px+.105,pz,pz+1.45,y,y,white);
    emit(v(px-.56,y,pz+.30),v(px+.56,y,pz+.30),v(px,y,pz-.48),white);
  };
  arrow(l+10,join+4.1); arrow(l+16,join+4.1); arrow(r-3.2,join+4.1);
  for (let z=join+1.5;z<s-5.3;z+=2.6)
    top(l+3.2,r-.38,z,z+.016,height+.005,height+.005,'#7f827a');
  for(const xx of [l+.65,carL-.91,r-.60]){
    for(const z of [join+2.75,s-2.0]){
      box(xx-.035,xx+.035,z-.035,z+.035,height,height+2.37,ink);
      box(xx-.18,xx+.18,z-.29,z+.29,height+2.32,height+2.49,teal);
    }
  }
}
