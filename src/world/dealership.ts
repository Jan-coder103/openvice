import { DEALER_OFFERS } from '../gameplay/dealership.ts';
import { PAINTS } from '../gameplay/workshop.ts';
import type { FixtureBox } from './interiors.ts';
import { LAND_CARS } from './parking.ts';
import { box } from './room-boxes.ts';
import type { Bounds } from './island.ts';
import type { SceneryPlacement } from './scenery.ts';

export const DEALERSHIP_NAME = 'Suncoast Motors';

/** Authored west-of-town lot; one shared fixture across its streaming tiles. */
const x = 196, z = -64;
const west = 181, east = 211, front = -73.3, back = -54.7;
const glassFront = -65.8, glassBack = -55.6, glassWest = 184.8, glassEast = 207.2;
export const DEALERSHIP = {
  id: 'suncoast-motors',
  anchor: { x, z },
  bounds: { min: { x: west, z: front }, max: { x: east, z: back } } satisfies Bounds,
  desk: { x: 205.75, z: -62.65 },
  approach: { x: 204.45, z: -62.65 },
  showroom: { min: { x: glassWest, z: glassFront }, max: { x: glassEast, z: glassBack } } satisfies Bounds,
  entrance: { x, z: glassFront },
  gate: { x: 187.2, z: front, width: 3.65 },
  radius: 2.35,
} as const;

export const DEALER_WALKWAY = { min:{x:186.66,z:-79.67}, max:{x:187.74,z:front+.09} } satisfies Bounds;
const dark = '#223235', glass = '#76bdcc', ivory = '#eee8d8', gold = '#cb9e60', paving = '#596366';
const glyphs = {
  A: ['01110','10001','11111','10001','10001'],
  C: ['01111','10000','10000','10000','01111'],
  M: ['10001','11011','10101','10001','10001'],
  N: ['10001','11001','10101','10011','10001'],
  O: ['01110','10001','10001','10001','01110'],
  R: ['11110','10001','11110','10010','10001'],
  S: ['01111','10000','01110','00001','11110'],
  T: ['11111','00100','00100','00100','00100'],
  U: ['10001','10001','10001','10001','01110'],
} as const;
const sign = 'SUNCOAST MOTORS';
const lettering = [...sign].flatMap((glyph, i) => (glyphs[glyph as keyof typeof glyphs] ?? [])
  .flatMap((row, rz) => [...row].flatMap((pixel, cx) =>
    pixel === '1' ? [box(gold, x + (i*6+cx-(sign.length*6-2)/2)*.176,
      glassFront + .50 + (rz-2)*.176, .177, .177, .022, false, 5.29)] : [])));

const panel = (x1: number, x2: number, z1: number, z2: number, bottom: number, height: number,
  solid = false, opacity = .25): FixtureBox =>
  ({...box(glass,(x1+x2)/2,(z1+z2)/2,x2-x1,z2-z1,height,solid,bottom),opacity});

function fence(x1: number, z1: number, x2: number, z2: number): FixtureBox[] {
  const horizontal = z1 === z2;
  const length = horizontal ? x2-x1 : z2-z1;
  const steps = Math.ceil(length/.55);
  const midX = (x1+x2)/2, midZ = (z1+z2)/2;
  return [
    ...[.31,1.49].map(y => box(dark,midX,midZ,horizontal?length:.12,horizontal?.12:length,.12,y < .4,.045+y)),
    ...Array.from({ length: steps+1 }, (_, i) => {
      const t = i/steps, major = i % 6 === 0 || i === steps, size = major ? .18 : .065;
      return box(dark,x1+(x2-x1)*t,z1+(z2-z1)*t,size,size,major?1.77:1.55,false,.045);
    }),
  ];
}

const yard = [183.55,190.5,193.8,197.1,200.4,203.7,207.0];
const drivewayZ = (DEALER_WALKWAY.min.z + DEALER_WALKWAY.max.z)/2;
const sideGlass = [glassWest,glassEast].flatMap(px => [
  panel(px-.065,px+.065,glassFront+.10,glassBack-.17,.48,4.42,true),
  box(dark,px,(glassFront+glassBack)/2,.23,glassBack-glassFront,.42,true,.055),
  ...[-65.62,-62.2,-58.9,-55.73].map(pz=>box(dark,px,pz,.23,.22,4.93,false,.06)),
]);
const frontGlass = [[glassWest,x-1.42],[x+1.42,glassEast]].flatMap(([a,b]) => {
  const l = a!, r = b!;
  return [
    panel(l,r,glassFront-.058,glassFront+.058,.48,4.42,true),
    box(dark,(l+r)/2,glassFront,r-l,.21,.42,true,.055),
    ...[l,(l+r)/2,r].map(px=>box(dark,px,glassFront,.19,.23,4.96,false,.057)),
  ];
});
const midRoof = (glassFront+glassBack)/2;
const roofs = [190,196,202].flatMap(cx => [
  panel(cx-2.96,cx+2.96,glassFront+1.30,glassBack-.92,5.035,.035,false,.17),
  box(dark,cx-3,midRoof,.14,7.99,.18,false,4.99),
  box(ivory,cx,glassBack-1.0,5.82,.15,.13,false,4.96),
]);
export const DEALER_SHOWROOM_BOXES: readonly FixtureBox[] = [
  // Stone floor, walk-in glass front and a tall illuminated fascia.
  box(ivory,x,midRoof,22.4,10.2,.045,false,.030),
  ...Array.from({length:11},(_,i)=>box('#cfcbc0',186+i*2,midRoof,.023,10.1,.006,false,.076)),
  ...Array.from({length:5},(_,i)=>box('#cfcbc0',x,-65+2*i,22.0,.023,.006,false,.076)),
  ...sideGlass,...frontGlass,
  box('#cec6b6',x,glassBack,22.42,.24,4.96,true,.055),
  box(dark,x,glassBack-.15,22.62,1.5,.27,false,5.00),
  box(dark,glassWest,midRoof,4.4,10.56,.28,false,5.00),
  box(dark,glassEast,midRoof,4.4,10.56,.28,false,5.00),
  box(dark,199.03,midRoof,.14,8,.18,false,4.99),
  ...roofs,
  box(dark,x,glassFront+.14,22.8,2.30,.38,false,4.91),
  box(gold,x,glassFront-1.06,22.7,.08,.17,false,5.073),
  box(ivory,x,glassFront-1.09,2.54,.12,.065,false,4.91),
  ...lettering,
  // Walk up to the inside of the reception counter to browse the real stock.
  box(dark,DEALERSHIP.desk.x,DEALERSHIP.desk.z,.64,2.80,.97,true,.075),
  box(ivory,DEALERSHIP.desk.x,DEALERSHIP.desk.z,.76,2.94,.10,false,1.045),
  box('#31454b',DEALERSHIP.desk.x,DEALERSHIP.desk.z+.62,.21,.47,.30,false,1.145),
  ...[190,196,201.65].flatMap(cx=>[
    box('#ded4bd',cx,-60.72,3.15,6.05,.035,false,.075),
    box(gold,cx,-63.72,3.10,.047,.006,false,.111),
  ]),
];
const gate = DEALERSHIP.gate;
export const DEALER_BOXES: readonly FixtureBox[] = [
  box(paving,(west+east)/2,(front+back)/2,east-west-.32,back-front-.30,.044,false,-.013),
  box('#cabcab', gate.x, drivewayZ, 1.08, DEALER_WALKWAY.max.z-DEALER_WALKWAY.min.z, .026, false,.012),
  box('#cabcab', gate.x, -69.45, 2.1, 7.7,.024,false,.032),
  box('#cabcab', (x+gate.x)/2, -66.3, x-gate.x+1.48,1.40,.028,false,.032),
  ...yard.flatMap(cx => [
    box('#788181',cx,-69.84,2.77,5.64,.016,false,.030),
    ...[-1,1].map(side=>box(ivory,cx+side*1.41,-69.84,.074,5.69,.008,false,.048)),
    box(ivory,cx,-72.7,2.82,.08,.008,false,.048),
  ]),
  ...fence(west+.18,front+.18,gate.x-gate.width/2,front+.18),
  ...fence(gate.x+gate.width/2,front+.18,east-.18,front+.18),
  ...fence(west+.18,front+.18,west+.18,back-.18),
  ...fence(east-.18,front+.18,east-.18,back-.18),
  ...fence(west+.18,back-.18,east-.18,back-.18),
  ...[-1,1].flatMap(side=>[
    box('#c8b996',gate.x+side*gate.width/2,front+.18,.36,.38,1.86,true,.031),
    box(gold,gate.x+side*gate.width/2,front+.18,.42,.45,.12,false,1.885),
  ]),
  ...DEALER_SHOWROOM_BOXES,
];

const yardModels = [0,1,0,2,0,1,2];
const inventory = [
  ...DEALER_OFFERS.map((offer,i)=>({model:i,id:'showroom:'+offer.id,x:[190,196,201.65][i]!,z:-60.72,
    yaw:Math.PI,bottom:.11,scale:.84,color:PAINTS.find(p=>p.id === offer.paint)!.color})),
  ...yard.map((x,i)=>({model:yardModels[i]!,id:'dealer-yard:'+i,x,z:-69.84,yaw:Math.PI,bottom:.061,scale:.84,
    color:['#dedad1','#183a40','#ced3d7','#e8e4d7','#3a709a','#aa462f','#464952'][i]!})),
];

export const DEALER_DISPLAYS = inventory.map(car => {
  const definition = LAND_CARS[car.model]!;
  const size = definition.size.map(d => d * car.scale) as [number, number, number];
  const [width,height,length] = size;
  const placement: SceneryPlacement = {
    id:car.id, model: definition.model, position:[car.x,car.bottom,car.z], scale:[car.scale,car.scale,car.scale],yaw:car.yaw,
    bounds: { min: { x:car.x-width/2, z:car.z-length/2 }, max: { x:car.x+width/2, z:car.z+length/2 } },
  };
  return { placement, size, color:car.color, collision: box('#afa692',car.x,car.z,width,length,height,true,car.bottom) };
});
