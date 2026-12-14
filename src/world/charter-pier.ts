import { box } from './room-boxes.ts';

/** A T-landing extends the existing public pier east, not across its berth. */
export const CHARTER_PIER = {
  west: 316.5, east: 322.25, south: -224.9, north: -229.75,
  fingerWest: 320.05, tip: -241.8,
  boarding: { x: 321.34, z: -235.5 },
  berth: { x: 324.20, y: -.32, z: -235.5 },
  counter: { x: 318.75, z: -225.76 },
  customer: { x: 318.75, z: -227.55 },
} as const;

const { counter, berth, east, fingerWest, north, tip } = CHARTER_PIER;
const teal = '#326975', cream = '#fff0cc', indigo = '#284451', coral = '#d37c58';
const roofLettering = [
  ['1110','1001','1110','1010','1001'], ['1111','1000','1110','1000','1111'],
  ['1001','1101','1011','1001','1001'], ['1111','0110','0110','0110','0110'],
].flatMap((glyph,i) => glyph.flatMap((row,z) => [...row].flatMap((pixel,x) => pixel === '1' ? [
  box(cream,counter.x+(i*5+x-9)*.107,counter.z-.08+(z-2)*.107,.11,.11,.02,false,2.695),
] : [])));
export const CHARTER_BOXES = [
  box(teal,counter.x,counter.z,2.38,.78,1.02,true,.058),
  box(cream,counter.x,counter.z-.07,2.53,1.00,.14,false,1.07),
  ...[-1,1].map(side=>box(indigo,counter.x+side*1.03,counter.z+.31,.13,.14,2.55,false,.058)),
  box(teal,counter.x,counter.z-.09,2.94,1.60,.14,false,2.55),
  box(cream,counter.x,counter.z-.46,2.98,.16,.13,false,2.68),
  box(coral,counter.x,counter.z-.82,2.96,.14,.12,false,2.55),
  box(indigo,counter.x+.63,counter.z-.12,.33,.23,.27,false,1.21),
  ...roofLettering,
  // Numbered slip stripe and two squat cleats, outside the transfer capsule.
  box(cream,(fingerWest+east)/2,berth.z-1.10,1.48,.11,.016,false,.060),
  box(cream,(fingerWest+east)/2,berth.z+1.10,1.48,.11,.016,false,.060),
  box('#cbb990',east-.31,berth.z-2.05,.32,.14,.11,false,.058),
  box('#cbb990',east-.31,berth.z+2.05,.32,.14,.11,false,.058),
  // Directional stripe at the fork makes the new landing read as a separate berth.
  box(cream,fingerWest+.33,north+.51,.11,.78,.017,false,.061),
  box(cream,fingerWest+.33,tip+.73,.11,.78,.017,false,.061),
] as const;
