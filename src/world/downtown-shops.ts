import { DOWNTOWN } from './downtown.ts';
import { FINISH } from './surface-finish.ts';
import { foodDisplay } from './food-display.ts';
import { box, room } from './room-boxes.ts';
import type { RoomBox, Interior, InteriorDoor } from './interiors.ts';
import type { Point } from './island.ts';
import type { Vertex } from './building-art.ts';

const p = (x: number, z: number): Point => ({ x, z });
const rect = (l: number, r: number, n: number, s: number) => [p(l,n),p(r,n),p(r,s),p(l,s)];
const palette = ['#d94959','#e3ad52','#3b8c81','#5478ae','#8c597e','#f2dbc0','#263b54'];
const cream = '#fff2d6', chrome = '#bad6d3', ink = '#213246', red = '#b92f4c';
const recordGold = '#f4b85c', plum = '#593f70';
const designs = [
  { id: 'sunline-diner', name: 'Sunline Diner', sign: 'SUNLINE DINER', parcel: DOWNTOWN.reservations.diner,
    width: 21, depth: 14, height: 5.3, diner: true },
  { id: 'paradise-records', name: 'Paradise Records', sign: 'PARADISE RECORDS', parcel: DOWNTOWN.reservations.recordShop,
    width: 18, depth: 15.5, height: 6.4, diner: false },
] as const;
export const DOWNTOWN_SHOPS = designs.map(d => {
  const block = DOWNTOWN.blocks.find(b => b.id === d.parcel)!;
  const x = (block.min.x + block.max.x) / 2;
  const frontZ = -129.8;
  const backZ = frontZ - d.depth;
  const entrance = p(x,frontZ+1.23);
  return { ...d,x,frontZ,backZ,door:{id:d.id,name:d.name,entrance} satisfies InteriorDoor,
    bounds:{min:p(x-d.width/2-2,backZ-1),max:p(x+d.width/2+2,-123.9)},
    footprint:rect(x-d.width/2,x+d.width/2,backZ,frontZ),
    planters:[-1,1].map(side=>p(x+side*(d.width/2-1.6),-126.4)),
    approach:rect(x-d.width/2-1.6,x+d.width/2+1.6,frontZ-.2,-123.85) };
});
export const DOWNTOWN_SHOP_DOORS = DOWNTOWN_SHOPS.map(s=>s.door);
export const insideDowntownShopSolid = ({x,z}:Point,padding=0) => DOWNTOWN_SHOPS.some(s=>
  (x>=s.footprint[0]!.x-padding && x<=s.footprint[1]!.x+padding && z>=s.backZ-padding && z<=s.frontZ+padding)
  || s.planters.some(at=>Math.abs(x-at.x)<=1.13+padding && Math.abs(z-at.z)<=.46+padding));
export const shopPlanterFootprint = (at:Point) => rect(at.x-1.13,at.x+1.13,at.z-.46,at.z+.46);

const font: Record<string, string> = {
  A:'010101111101101', C:'111100100100111', D:'110101101101110', E:'111100110100111',
  I:'111010010010111', L:'100100100100111', N:'101111111111101', O:'111101101101111',
  P:'110101110100100', R:'110101110101101', S:'111100111001111', U:'101101101101111',
};
type Emit = (a:Vertex,b:Vertex,c:Vertex,color:string,finish?:number)=>void;

/** Street art shares the existing static tile mesh; painted details are not individual render objects. */
export function emitDowntownShops(emit:Emit, select?: typeof designs[number]['id']):void {
  const quad=(a:Vertex,b:Vertex,c:Vertex,d:Vertex,col:string,finish?:number)=>{
    emit(a,b,c,col,finish); emit(a,c,d,col,finish);
  };
  const block = (x:number,y:number,z:number,w:number,h:number,d:number,front:string,side=front,top=side)=>{
    const l=x-w/2,r=x+w/2,n=z-d/2,s=z+d/2,t=y+h;
    quad([r,y,s],[r,t,s],[l,t,s],[l,y,s],front);
    quad([l,y,n],[l,t,n],[r,t,n],[r,y,n],side);
    quad([r,y,n],[r,t,n],[r,t,s],[r,y,s],side);
    quad([l,y,s],[l,t,s],[l,t,n],[l,y,n],side);
    quad([l,t,n],[l,t,s],[r,t,s],[r,t,n],top);
    quad([l,y,s],[l,y,n],[r,y,n],[r,y,s],side);
  };
  const face = (x:number,y:number,z:number,w:number,h:number,c:string,f?:number) =>
    quad([x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z],[x-w/2,y,z],c,f);
  const sign = (label:string,x:number,y:number,z:number,size:number,color:string)=>{
    const left=x-(4*label.length-1)*size/2;
    [...label].forEach((letter,j)=>{
      const glyph=font[letter];
      if(!glyph) return;
      for(let row=0;row<5;row++) for(let col=0;col<3;col++)
        if(glyph[3*row+col]==='1') face(left+(4*j+col+.5)*size,y+(4-row)*size,z,size*.92,size*.94,color);
    });
  };
  for (const s of DOWNTOWN_SHOPS) {
    if (select && s.id !== select) continue;
    const {x,frontZ:z,backZ:n,width:w,height:h,diner}=s;
    const wall=diner?'#f2dfbd':'#e9ad91', accent=diner?red:plum, shadow=diner?'#9c6060':'#946f81';
    block(x,0,(z+n)/2,w,h,z-n,wall,shadow,diner?'#6c777c':'#595665');
    block(x,.03,z+.29,w+.3,.16,.68,'#b4a79a');
    for(let i=0;i<4;i++) block(x,h+i*.12,(z+n)/2,w+.55-i*.25,.12,z-n+.6-i*.2,
      i%2?accent:cream,shadow,i===3?'#7a777e':cream);
    for(const a of [-1,1]){
      const flank=x+a*(w/2-.65);
      block(flank,.2,z+.02,.78,h-.1,.22,accent,shadow);
      for(let k=0;k<3;k++) block(flank-.24+k*.24,.65,z+.155,.055,h-.65,.05,cream);
      for(let j=0;j<3;j++){
        const wx=x+a*(2.15+j*(w/2-2.95)/3);
        const pane=diner?'#4c7f87':'#4c646f';
        block(wx,.68,z+.02,1.95,2.4,.15,chrome,shadow);
        face(wx,.82,z+.102,1.73,2.13,pane,FINISH.windowLit);
        face(wx,.81,z+.108,.055,2.13,cream);
        face(wx,2.53,z+.107,1.68,.04,chrome);
        for(let k=0;k<3;k++){
          const px=wx-.56+k*.55;
          face(px,1.03,z+.109,.3,.28,diner?'#bc4e53':palette[(k+j+a+8)%palette.length]!);
          if(!diner) face(px,1.105,z+.115,.10,.10,ink);
        }
        // A short awning with individual colored panels and a contrasting edge.
        for(let k=0;k<6;k++) block(wx-.81+k*.324,3.10,z+.46,.325,.17,.96,k%2?cream:accent);
      }
    }
    block(x,0,z+.065,2.5,3.28,.21,accent,accent);
    face(x,.12,z+.174,2.17,2.96,ink);
    for(const a of [-1,1]){
      face(x+a*.505,.28,z+.184,.93,2.52,'#487781',FINISH.windowDark);
      face(x+a*.12,1.25,z+.192,.105,.28,recordGold);
      face(x+a*.505,.62,z+.194,.9,.065,chrome);
    }
    block(x,3.67,z+.2,w-.9,1.04,.38,accent,shadow);
    for(const y of [3.69,4.59]) face(x,y,z+.395,w-1.15,.049,chrome);
    sign(s.sign,x,3.89,z+.402,diner?.111:.105,cream);
    if(diner){
      // A period-style rooftop blade and luminous stripes below the glass.
      block(x-6,5.63,z-1.5,.39,1.86,.51,chrome);
      block(x-6,6.12,z-1.33,4.26,1.19,.39,red,shadow);
      sign('DINER',x-6,6.36,z-1.128,.128,cream);
      for(const y of [.23,.39,.55])face(x,y,z+.108,w-.9,.049,chrome);
    }else{
      // Stepped center crown, record medallion and air-conditioning screens.
      block(x,h+.46,z-1.2,5.25,.78,2.05,wall,shadow,cream);
      block(x,h+1.24,z-1.2,3.55,.47,1.7,plum,shadow);
      const disk=(cx:number,cy:number,cz:number,r:number,c:string)=>{
        for(let k=0;k<20;k++){
          const a=k*Math.PI/10,b=(k+1)*Math.PI/10;
          emit([cx,cy,cz],[cx+r*Math.cos(a),cy+r*Math.sin(a),cz],
            [cx+r*Math.cos(b),cy+r*Math.sin(b),cz],c);
        }
      };
      disk(x,5.57,z+.02,.64,ink); disk(x,5.57,z+.023,.46,'#393951');
      disk(x,5.57,z+.026,.22,recordGold); disk(x,5.57,z+.029,.062,ink);
    }
    for(const a of [-1,1]){
      block(x+a*4.5,h,z-5.8,2.0,.62,1.4,'#afb3aa','#777e85');
      for(let i=0;i<4;i++) face(x+a*4.5,h+.12+i*.10,z-5.092,1.6,.045,'#4d6067');
    }
    // Slender cornice and shaded side glass prevent each roof from reading as a flat blank.
    for(const a of [-1,1]) {
      const wallX=x+a*(w/2+.065);
      for(let j=0;j<4;j++) {
        const wz=z-2.5-j*2.35;
        block(wallX,.91,wz,.14,2.4,1.56,accent,accent);
        const outerX=wallX+a*.078;
        const verts=[[outerX,1.07,wz-.67],[outerX,3.10,wz-.67],
          [outerX,3.10,wz+.67],[outerX,1.07,wz+.67]] as const;
        const [v0,v1,v2,v3]=verts;
        if(a>0)quad(v0,v1,v2,v3,'#628b8b',FINISH.windowLit);
        else quad(v3,v2,v1,v0,'#628b8b',FINISH.windowLit);
        block(wallX+a*.105,2.51,wz,.036,.07,1.37,chrome);
        block(wallX+a*.105,1.06,wz,.033,2.03,.047,chrome);
      }
    }
    for(let i=0;i<5;i++) {
      const roofZ=n+2+i*1.9;
      block(x,h+.007,roofZ,w-1.8,.012,.026,'#878b8d');
    }
    for(const at of s.planters) {
      block(at.x,.044,at.z,2.26,.55,.92,diner?'#b32e50':'#a96764',shadow,'#755750');
      block(at.x,.55,at.z,2.30,.078,.96,chrome,accent,'#4e4b46');
      for(let j=0;j<5;j++){
        const px=at.x-.80+j*.4, pz=at.z+Math.sin(j*3)*.10;
        const patches=['#5f8c56','#729d56','#44765d'];
        for(let angle=0;angle<7;angle++){
          const a=angle*Math.PI*2/7,b=(angle+1)*Math.PI*2/7;
          emit([px,1.00+(j%2)*.13,pz],[px+.28*Math.cos(b),.65,pz+.31*Math.sin(b)],
            [px+.28*Math.cos(a),.65,pz+.31*Math.sin(a)],patches[(j+angle)%patches.length]!);
        }
        block(px,1.03+(j%2)*.13,pz,.085,.045,.086,j%2?'#f0c868':'#efa995');
      }
    }
    // Entry mats/seams in the small forecourt tie the facade to the public sidewalk.
    for(let i=-6;i<=6;i++){
      const tx=x+i*.8;
      quad([tx,.046,z+.27],[tx,.046,-124.05],[tx+.032,.046,-124.05],[tx+.032,.046,z+.27],'#b3a5a0');
    }
  }
}

function dinerBoxes(): RoomBox[] {
  const b:RoomBox[] = [...room(17.6,12.4,'#f3e7d5','#e7c9a8',chrome)];
  for(let ix=0;ix<22;ix++) for(let iz=0;iz<15;iz++) if((ix+iz)%2===0)
    b.push(box((ix+iz)%4===0?'#344d57':'#40545c',(ix-10.5)*.79,(iz-7)*.80,.776,.786,.008));
  for (const z of [-3.8,-.52,2.76]) {
    const x=-5.66;
    for(const dz of [-1.04,1.04]){
      b.push(box(red,x,z+dz,2.48,.65,.49,true),
        box('#d95a62',x,z+dz+Math.sign(dz)*.21,2.57,.22,.52,false,.49),
        box(chrome,x,z+dz,2.57,.68,.10,false,.12),
        box('#f3a5a0',x,z+dz+Math.sign(dz)*.334,2.36,.015,.045,false,.72));
      for(let i=0;i<7;i++) b.push(box('#a9394a',x-1.02+i*.34,z+dz+Math.sign(dz)*.344,.023,.02,.23,false,.51));
    }
    b.push(box(chrome,x,z,.29,.26,.73),box('#f1d6aa',x,z,2.36,.86,.10,true,.73),
      box(red,x,z,2.38,.88,.04,false,.756),
      box(cream,x-.52,z+.05,.19,.19,.026,false,.83),box('#50928a',x-.49,z+.06,.095,.095,.13,false,.856),
      box(cream,x+.55,z-.09,.52,.33,.014,false,.831));
  }
  // Real counter collision for the player, with a working aisle on either side.
  b.push(box('#278784',5.65,-1.68,1.16,7.02,1.00,true),
    box(chrome,5.65,-1.68,1.28,7.10,.10,false,1.00),
    box(cream,5.64,-1.68,1.21,7.06,.049,false,1.10),
    box('#224e57',8.10,-2.14,.90,6.22,.95,true),
    box(chrome,8.10,-2.14,1.02,6.26,.08,false,.95),
    box(ink,8.10,-3.18,.79,1.10,.074,false,1.033),
    box('#8d5948',8.0,-.8,.56,.64,.19,false,1.05));
  for(let i=0;i<6;i++){
    const z=-4.38+i*1.03;
    b.push(box(chrome,4.02,z,.165,.165,.57),box(red,4.02,z,.59,.56,.15,true,.57),
      box('#8ea9ae',4.02,z,.37,.36,.065,false,.02));
  }
  for(let i=0;i<4;i++){
    const z=-3.9+i*1.13;
    b.push(box(cream,5.75,z,.39,.39,.041,false,1.155),
      box('#df6460',6.01,z-.14,.10,.10,.19,false,1.15),
      box('#efc769',6.02,z+.14,.105,.10,.17,false,1.15),
      box(chrome,5.39,z+.17,.24,.055,.022,false,1.15));
  }
  b.push(box('#557e7c',5.68,1.20,.69,.66,.26,false,1.15),
    box(ink,5.60,1.23,.32,.38,.16,false,1.41),
    box('#aee5a8',5.60,1.23,.22,.21,.012,false,1.572),
    box(chrome,8.0,-.31,.66,.82,.16,false,1.05),
    box(ink,8.0,-.31,.42,.71,.038,false,1.21));
  for(let i=0;i<7;i++){
    const z=-4.7+i*.36;
    b.push(box(i%2?cream:'#e37f6c',8.09,z,.14,.13,.24+(i%3)*.035,false,1.04));
  }
  for(let i=0;i<4;i++){
    const x=-3.05+i*1.88;
    b.push(box('#603d47',x,-6.03,1.61,.12,.87,false,1.29),
      box('#fff0d6',x,-5.95,1.45,.05,.73,false,1.36));
    for(let j=0;j<5;j++) b.push(box(j===0?red:'#746059',x+(j%2)*.23,-5.916,.99-j*.083,.018,.026,false,1.96-j*.11));
  }
  for(const z of [-4.4,-1.05,2.3]) {
    b.push(box('#f7d391',-5.66,z,.36,.36,.16,false,2.28),box(chrome,-5.66,z,.047,.047,.28,false,2.44));
  }
  b.push(box('#6b314c',-7.81,4.52,.83,1.13,1.31,true),
    box(cream,-7.81,4.52,.59,.84,.105,false,1.30),
    box(red,-7.81,4.98,.52,.044,.67,false,.57),
    box(chrome,-7.81,5.015,.42,.033,.08,false,.67),
    box('#317573',0,4.60,2.72,1.39,.018),
    box('#89a8a0',0,4.60,2.38,.043,.006,false,.018));
  return b;
}

function recordBoxes():RoomBox[] {
  const b:RoomBox[] = [...room(16,12.4,'#a98060','#d7c0ad',plum)];
  for(let i=0;i<20;i++){
    const x=(i-9.5)*.786;
    b.push(box(i%5===0?'#88634f':i%3===0?'#ba9370':'#ac8464',x,0,.76,12.1,.008));
    for(let j=0;j<3;j++) b.push(box('#7d5d4c',x,-4.78+j*4.01+(i%3)*1.13,.73,.021,.005,false,.008));
  }
  const rack=(x:number,z:number,style:number)=>{
    b.push(box('#65444b',x,z,2.12,1.33,.81,true),box('#ad7760',x,z,2.22,1.43,.10,false,.81),
      box(ink,x,z+.48,2.07,.15,.13,false,.85),box(ink,x,z-.48,2.07,.15,.13,false,.85));
    for(let i=0;i<3;i++) {
      const px=x-.65+i*.65;
      b.push(box('#d9aa76',px,z,.05,1.20,.17,false,.89));
      for(let j=0;j<9;j++) b.push(box(palette[(i+j+style)%palette.length]!,px+.22,z-.40+j*.10,.47,.045,.36+(j%3)*.02,false,.895));
      b.push(box(cream,px+.22,z+.565,.28,.019,.08,false,.86));
    }
  };
  for(const x of [-3.8,3.1]) for(const [i,z] of [-3.54,-.84,1.86].entries()) rack(x,z,i+(x<0?0:3));
  b.push(box(plum,4.8,4.43,3.85,.89,1.0,true),box('#bf8e67',4.8,4.43,3.99,1.03,.095,false,1),
    box(ink,5.55,4.47,.52,.39,.24,false,1.10),
    box('#acc485',5.55,4.68,.24,.017,.07,false,1.26),
    box('#6c4a49',-6.64,-3.0,.92,4.86,.85,true),box('#b78764',-6.64,-3,.99,4.95,.07,false,.85));
  for(const z of [-4.45,-2.97,-1.49]){
    b.push(box('#9eb3ac',-6.64,z,.68,.84,.12,false,.92),box(ink,-6.66,z,.52,.52,.035,false,1.04),
      box(recordGold,-6.66,z,.13,.13,.007,false,1.075),box('#544762',-6.15,z+.24,.06,.27,.11,false,.92),
      box(plum,-5.78,z,.41,.42,.48,true));
  }
  b.push(box('#6c5159',0,-5.94,14.4,.18,.33,false,.29));
  for(let i=0;i<15;i++){
    const x=(i-7)*.91, c=palette[i%palette.length]!;
    b.push(box(ink,x,-5.98,.78,.08,.78,false,1.31),
      box(c,x,-5.925,.66,.025,.66,false,1.37),
      box(i%2?cream:recordGold,x+.055,-5.902,.29,.016,.29,false,1.53),
      box(plum,x+.055,-5.893,.13,.014,.13,false,1.60));
  }
  for(const x of [-6.9,6.9]){
    b.push(box(ink,x,-5.68,.52,.55,1.48,true),
      box('#796976',x,-5.39,.36,.05,.36,false,.49),box('#796976',x,-5.39,.28,.05,.28,false,1.01));
  }
  // Rug, painted stripes and postcard display at the entry.
  b.push(box('#745980',0,3.82,2.75,2.85,.018),
    box('#dc9c68',0,3.82,2.44,2.54,.007,false,.018),
    box(plum,0,3.82,2.27,2.37,.007,false,.025),
    box('#78606b',-5.45,3.89,1.14,.72,1.03,true));
  for(let i=0;i<6;i++)b.push(box(palette[i]!,-5.83+i*.15,3.88,.127,.37,.32,false,1.03));
  return b;
}

/** Interior geometry is generated only when that one room is entered. */
export function getDowntownShop(id:string):Interior|undefined {
  const shop = DOWNTOWN_SHOPS.find(s=>s.id===id);
  if (!shop) return;
  return { ...shop.door, spawn:p(0,4.25),exit:p(0,5.28),
    cameraDistance:23, boxes:shop.diner?dinerBoxes():recordBoxes(),
    ...(shop.diner ? { decorations: foodDisplay(id, 'burger',
      [-3.9, -2.77, -1.64, -.51].map((z, i) => [5.75, 1.197, z, 2.15, .16 + i * .29])) } : {}) };
}
