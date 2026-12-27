import { DOWNTOWN } from './downtown.ts';
import { foodDisplay } from './food-display.ts';
import { box, room } from './room-boxes.ts';
import type { RoomBox, Interior, InteriorDoor } from './interiors.ts';
import type { Point } from './island.ts';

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
