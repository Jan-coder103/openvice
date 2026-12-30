import { DOWNTOWN_SHOP_DOORS, getDowntownShop } from './downtown-shops.ts';
import { DISTRICT_BUILDINGS, surfaceAt } from './island.ts';
import { foodDisplay } from './food-display.ts';
import { box, room } from './room-boxes.ts';
import { createProceduralInterior, frontDoor } from './procedural-interiors.ts';
import type { Interior, InteriorDoor, RoomBox } from './interiors.ts';
import { MOTEL } from './motel.ts';
import { COURTHOUSE } from './courthouse.ts';

function entrance(id: string, frontFraction: number, approachGap: number) {
  const plot = DISTRICT_BUILDINGS.find(plot => plot.id === id);
  if (!plot) throw new Error('Missing interior exterior plot: ' + id);
  return { x: plot.center.x, z: plot.center.z - plot.side * (frontFraction * plot.depth + approachGap) };
}

const marina: Interior = {
  id: 'marina', name: 'Marina office', entrance: entrance('marina', .26, 1.18),
  spawn: { x: 0, z: 2.3 }, exit: { x: 0, z: 2.95 },
  boxes: [
    ...room(9.4, 7.4, '#a97d58', '#d2ded0', '#417578'),
    ...Array.from({ length: 10 }, (_, i) => box('#8d654c', 0, i * .68 - 3.06, 9.16, .025, .004)),
    box('#407c75', -2.35, -.55, 3.65, .88, .94, true),
    box('#cfac7e', -2.35, -.55, 3.78, .99, .10, false, .94),
    box('#f1e7cf', -2.8, -.49, .56, .39, .012, false, 1.04),
    box('#233d46', -3.64, -.6, .44, .29, .22, false, 1.04),
    box('#b6845f', 2.77, -2.35, 2.23, .95, .76, true),
    box('#315260', 2.92, -2.49, .5, .15, .32, false, .76),
    box('#598e90', 2.9, -1.28, .58, .57, .47, true),
    box('#598e90', 2.9, -1.05, .58, .13, .52, false, .47),
    // A small nautical chart of original shapes mounted on the north wall.
    box('#644e3d', -.85, -3.56, 2.74, .11, 1.35, false, .83),
    box('#4297ac', -.85, -3.49, 2.57, .04, 1.18, false, .915),
    box('#b1d0a6', -1.52, -3.46, .95, .04, .32, false, 1.35),
    box('#adcaa4', -.81, -3.46, .52, .04, .19, false, 1.22),
    box('#bdd5a4', -.34, -3.46, .32, .04, .13, false, 1.15),
    box('#e69a69', .12, -3.46, .12, .04, .12, false, 1.30),
    box('#b7c8bd', 2.84, 1.45, 2.0, .68, .47, true),
    box('#507673', 2.84, 1.74, 2.0, .16, .39, false, .47),
  ],
};

const produce: readonly string[] = ['#d9914c', '#88a657', '#c5604d', '#dfc76d'];
const dryGoods: readonly string[] = ['#64a4aa', '#d79b52', '#d36856', '#e4d6a8'];
function shelf(x: number, offset: number): readonly RoomBox[] {
  return [
    box('#5a7977', x, -1.38, .92, 3.68, 1.08, true),
    box('#e0d9bd', x, -1.38, 1.09, 3.8, .075, false, 1.08),
    ...Array.from({ length: offset === 0 ? 6 : 10 }, (_, i) =>
      box(dryGoods[(i + offset) % dryGoods.length]!, x + (i % 2 ? .22 : -.22),
        -2.84 + Math.floor(i / 2) * .68, .32, .51, .16 + .05 * (i % 3), false, 1.155)),
    ...(offset === 0 ? [
      box('#a27348', x, -.43, .97, 1.46, .06, false, 1.155),
      ...[-.891, .891].map((dx) => box('#bc8a55', x + dx * .5, -.43, .08, 1.46, .09, false, 1.215)),
      ...[-1.11, .26].map(z => box('#bc8a55', x, z, .84, .075, .09, false, 1.215)),
      box('#f1d29e', x, .30, .30, .019, .085, false, 1.19),
    ] : []),
    box('#d88760', x, .48, .9, .09, .12, false, .73),
  ];
}

export const supermarketShelfPrefab = () => shelf(0, 0);

const firstSupermarketShelf=shelf(-2.15,0);
const supermarket: Interior = {
  catalogBoxes:[{id:'procedural-supermarket-shelf',boxes:firstSupermarketShelf}],
  id: 'supermarket', name: 'Supermarket', entrance: entrance('supermarket', .32, 1.05),
  spawn: { x: 0, z: 4.0 }, exit: { x: 0, z: 4.75 },
  decorations: foodDisplay('supermarket', 'baguette',
    [-2.46, -2.26, -2.05, -1.84].map((x, i) => [x, 1.216, -.48 + (i % 2) * .11, 1.5, 1.48 + i * .053])),
  boxes: [
    ...room(17.2, 11.4, '#dedbc5', '#e7e2ca', '#579085'),
    ...Array.from({ length: 8 }, (_, i) => box('#b8c5b7', i * 2 - 7, 0, .024, 11.15, .004)),
    ...Array.from({ length: 5 }, (_, i) => box('#b8c5b7', 0, i * 2 - 4, 16.9, .024, .004)),
    ...firstSupermarketShelf, ...shelf(.12,1), ...shelf(2.39,2),
    box('#567d84', 0, -4.97, 8.67, .88, 1.65, true),
    ...Array.from({ length: 7 }, (_, i) =>
      box(i % 2 ? '#c1d9d4' : '#9ebcc0', i * 1.19 - 3.57, -4.51, 1.04, .06, 1.31, false, .22)),
    box('#8b6955', -5.84, -1.5, 2.42, 3.35, .76, true),
    ...Array.from({ length: 8 }, (_, i) =>
      box(produce[(i + Math.floor(i / 2)) % produce.length]!, -5.84 + (i % 2 ? .53 : -.53),
        -2.65 + Math.floor(i / 2) * .76, .86, .59, .26, false, .76)),
    ...[1.9, 4.45].flatMap(x => [
      box('#708c82', x, 3.06, .9, 2.16, .88, true),
      box('#415258', x, 3.15, .71, 1.42, .04, false, .88),
      box('#d79b63', x, 2.29, .76, .48, .09, false, .88),
      box('#27484d', x + .13, 2.28, .27, .23, .27, false, .97),
    ]),
  ],
};

const cafeId = 'north-front-5';
const cafePlot = DISTRICT_BUILDINGS.find(plot => plot.id === cafeId)!;
const cafe: Interior = {
  ...frontDoor(cafePlot, surfaceAt)!, name: 'Palm Cup Café',
  spawn: { x: 0, z: 2.8 }, exit: { x: 0, z: 3.25 },
  decorations: foodDisplay(cafeId, 'muffin',
    [-.15, .12, .39, .66].flatMap((x, i) => [-2.03, -1.73].map((z, j) =>
      [x, 1.167, z, 2.05 + (i % 2) * .14, i * .64 + j * 1.1] as const))),
  boxes: [
    ...room(10, 8, '#bca082', '#f7e9d2', '#498982'),
    box('#587d74', 1.65, -1.87, 4.25, .78, 1.02, true),
    box('#a76d49', 1.65, -1.87, 4.4, .94, .08, false, 1.02),
    // Cutaway bakery case: the back and low front lip keep the pastries visible from above.
    box('#dfc7a6', .26, -1.88, 1.28, .75, .066, false, 1.10),
    box('#65928a', .26, -2.21, 1.28, .07, .27, false, 1.166),
    ...[-.35, .87].map(x => box('#8bb1a5', x, -1.88, .055, .68, .17, false, 1.166)),
    box('#c1d9c8', .26, -1.54, 1.18, .04, .058, false, 1.166),
    box('#38434a', 2.85, -1.97, .70, .44, .36, false, 1.10),
    box('#c9c5b7', 2.84, -1.66, .53, .13, .08, false, 1.17),
    box('#f3e7d0', 2.82, -1.6, .13, .12, .13, false, 1.25),
    box('#437a73', 2.3, -3.48, 4.15, .55, 1.13, true),
    ...[-.8, 1.02].flatMap((z) => [
      box('#79583f', -3.10, z, .24, .24, .79, true),
      box('#ad774f', -3.10, z, 1.06, .84, .09, true, .77),
      box('#e4aa59', -3.10, z + .78, .51, .49, .47, true),
      box('#e4aa59', -3.10, z + 1.02, .51, .08, .39, false, .47),
      box('#eee2cb', -3.15, z + .14, .14, .14, .14, false, .86),
    ]),
    box('#79583f', -1.35, -3.83, 2.2, .08, .86, false, 1.27),
    ...Array.from({ length: 5 }, (_, i) =>
      box('#eadcc2', -2.05 + i * .35, -3.77, .23, .035, .035, false, 1.48 + i * .085)),
    box('#327d77', 0, 1.05, 2.15, 2.7, .011),
  ],
};


/** F116: the owner's suite in the east ground-floor motel unit. */
export const MOTEL_SUITE_POINTS = {
  bed: { x: -2.05, z: -2.2 },
  shower: { x: 3.55, z: 2.75 },
  tv: { x: 4.15, z: -1.0 },
} as const;
export const SUITE_FURNITURE = {
  'bed': [
    // Bed with headboard, pillows, folded blanket and nightstands.
    box('#6d4f31', -4.05, -3.95, 2.3, .28, 1.25, true),
    box('#8a6844', -4.05, -2.55, 2.15, 2.9, .42, true),
    box('#f7efdb', -4.05, -2.45, 2.0, 2.75, .24, false, .42),
    box('#2e7f86', -4.05, -1.85, 2.02, 1.55, .13, false, .66),
    box('#d96a57', -4.05, -1.18, 2.02, .34, .1, false, .79),
    box('#ffffff', -4.55, -3.45, .82, .55, .17, false, .66),
    box('#ffffff', -3.55, -3.45, .82, .55, .17, false, .66),
    ...[-5.45, -2.65].flatMap(x => [
      box('#8a6844', x, -3.75, .62, .55, .58, true),
      box('#6d4f31', x, -3.75, .5, .44, .06, false, .58),
      box('#37505a', x, -3.8, .16, .16, .3, false, .64),
      box('#f4c578', x, -3.8, .42, .42, .34, false, .94),
    ]),
    box('#c5604d', -2.65, -3.55, .3, .22, .05, false, .64), // alarm clock
    box('#37505a', -5.45, -3.5, .34, .26, .04, false, .64), // book
  ],
  'media': [
    // Dresser, TV and media shelf on the east wall.
    box('#8a6844', 5.45, -1.0, .72, 2.5, .78, true),
    box('#6d4f31', 5.45, -1.0, .8, 2.6, .07, false, .78),
    box('#22323a', 5.5, -1.0, .16, 1.85, 1.05, false, .92),
    box('#57bcc9', 5.4, -1.0, .05, 1.68, .9, false, 1.0),
    box('#f7efdb', 5.37, -1.45, .04, .5, .3, false, 1.55),
    box('#37505a', 5.2, .28, .3, .18, .06, false, .85), // remote
  ],
  'kitchenette': [
    // Kitchenette along the north-east wall.
    box('#4a7a72', 3.3, -3.82, 4.4, .72, .92, true),
    box('#e8e2cc', 3.3, -3.82, 4.55, .82, .07, false, .92),
    box('#7d8a8c', 2.35, -3.82, .95, .55, .05, false, .99), // sink
    box('#5a6468', 2.35, -4.08, .12, .12, .34, false, .99), // faucet
    ...[3.55, 4.15].flatMap(x => [-4.0, -3.62].map(z =>
      box('#2e3438', x, z, .34, .3, .03, false, .99))), // hob rings
    box('#c3d2cc', 5.35, -3.75, .95, .85, 1.85, true), // fridge
    box('#9aa5a3', 5.35, -3.3, .8, .06, .05, false, 1.25),
    box('#d96a57', 5.15, -3.28, .18, .04, .24, false, 1.5), // fridge magnet note
    box('#8a6844', 3.3, -4.05, 4.2, .34, .8, false, 1.72), // wall cabinets
    box('#e4aa59', 1.55, -3.8, .34, .34, .42, false, .99), // kettle
    box('#f7efdb', 4.85, -3.75, .3, .3, .09, false, .99), // mug
  ],
  'dining': [
    // Dining table with two chairs and a fruit bowl.
    box('#8a6844', 2.7, .75, 1.7, 1.05, .08, true, .72),
    ...[[2.0, .35], [3.4, .35], [2.0, 1.15], [3.4, 1.15]].map(([x, z]) =>
      box('#6d4f31', x!, z!, .09, .09, .72, true)),
    ...[[2.7, -.05], [2.7, 1.55]].flatMap(([x, z]) => [
      box('#2e7f86', x!, z!, .52, .5, .07, true, .45),
      box('#2e7f86', x!, z! + (z! < .75 ? -.28 : .28), .52, .08, .55, false, .52),
    ]),
    box('#c5604d', 2.7, .75, .52, .52, .14, false, .8),
    box('#e4aa59', 2.58, .68, .2, .2, .18, false, .94),
    box('#88a657', 2.85, .84, .18, .18, .16, false, .94),
  ],
  'lounge': [
    // Sofa and coffee table facing the TV.
    box('#c97b5a', -1.7, .55, .95, 2.3, .48, true),
    box('#b96a4c', -2.22, .55, .24, 2.3, .82, false, .48),
    box('#d98a68', -1.62, .05, .72, .95, .16, false, .48),
    box('#d98a68', -1.62, 1.05, .72, .95, .16, false, .48),
    box('#2e7f86', -1.55, .55, .5, .5, .14, false, .64), // cushion
    box('#8a6844', -.55, .55, .85, 1.5, .07, true, .42), // coffee table
    box('#37505a', -.55, .35, .42, .3, .05, false, .49), // magazine
    box('#f7efdb', -.55, .85, .2, .2, .1, false, .49), // cup
  ],
  'desk-and-wardrobe': [
    // Desk, chair, laptop and the wardrobe with the safe.
    box('#8a6844', -5.35, -.35, .85, 1.7, .07, true, .74),
    box('#37505a', -5.4, -.55, .5, .36, .04, false, .81),
    box('#57bcc9', -5.62, -.55, .05, .36, .34, false, .85),
    box('#2e7f86', -4.55, -.35, .52, .52, .07, true, .46),
    box('#2e7f86', -4.28, -.35, .08, .52, .55, false, .53),
    box('#6d4f31', -5.35, 2.75, 1.05, 2.1, 2.15, true), // wardrobe
    box('#8a6844', -4.8, 2.25, .06, .95, 1.9, false, .08),
    box('#8a6844', -4.8, 3.25, .06, .95, 1.9, false, .08),
    box('#2e3438', -4.62, 3.55, .42, .5, .5, true), // safe beside the wardrobe
    box('#c9a86a', -4.62, 3.55, .2, .2, .08, false, .5),
    box('#37505a', -4.35, 1.55, .62, .85, .55, true), // suitcase
    box('#d96a57', -4.35, 1.55, .66, .2, .12, false, .55),
  ],
  'bathroom': [
    // Bathroom corner: tub, shower head, toilet, sink and mirror.
    box('#eef4f2', 4.85, 3.35, 1.95, 1.35, .58, true),
    box('#8fd4de', 4.85, 3.35, 1.7, 1.1, .1, false, .5),
    box('#c3d2cc', 5.72, 2.85, .12, .12, 1.7, false, .58),
    box('#9aa5a3', 5.45, 2.85, .42, .3, .08, false, 2.28),
    box('#eef4f2', 3.35, 3.85, .62, .72, .42, true), // toilet
    box('#dfe7e4', 3.35, 4.05, .62, .24, .62, false, .42),
    box('#eef4f2', 2.35, 3.8, .78, .62, .82, true), // sink vanity
    box('#8fd4de', 2.35, 3.8, .6, .44, .06, false, .82),
    box('#b8d4de', 2.35, 4.14, .72, .05, .85, false, 1.05), // mirror
    box('#d96a57', 1.72, 3.9, .1, .55, .85, false, .75), // towel
  ],
} as const;

const suite: Interior = {
  catalogBoxes:Object.entries(SUITE_FURNITURE).map(([id,boxes])=>({id:`procedural-suite-${id}`,boxes})),
  id: 'motel-suite', name: 'Palms Motel suite', entrance: MOTEL.suiteDoor,
  spawn: { x: 0, z: 3.15 }, exit: { x: 0, z: 3.72 }, cameraDistance: 17.5,
  boxes: [
    ...room(12, 8.4, '#b98d63', '#f2e3c8', '#2e7f86'),
    // Floorboards and the big courtyard rug.
    ...Array.from({ length: 11 }, (_, i) => box('#a67c52', 0, i * .76 - 3.8, 11.7, .025, .004)),
    box('#2e7f86', -.6, .55, 4.6, 3.1, .014),
    box('#d96a57', -.6, .55, 4.15, 2.65, .008, false, .014),
    box('#f2e3c8', -.6, .55, 3.5, 2.05, .008, false, .022),
    ...SUITE_FURNITURE['bed'],
    ...SUITE_FURNITURE['media'],
    ...SUITE_FURNITURE['kitchenette'],
    ...SUITE_FURNITURE['dining'],
    ...SUITE_FURNITURE['lounge'],
    ...SUITE_FURNITURE['desk-and-wardrobe'],
    ...SUITE_FURNITURE['bathroom'],
    // Wall art, window blinds, ceiling fan and the wall AC.
    box('#6d4f31', -.9, -4.14, 1.7, .07, 1.05, false, 1.35),
    box('#57bcc9', -.9, -4.1, 1.5, .04, .88, false, 1.44),
    box('#f0d4a0', -1.25, -4.07, .62, .03, .3, false, 1.5),
    box('#d96a57', -.45, -4.07, .3, .03, .3, false, 1.95),
    ...Array.from({ length: 6 }, (_, i) =>
      box('#e8e2cc', 1.35, -4.13, 1.5, .045, .13, false, 1.35 + i * .17)),
    box('#c3d2cc', -3.4, -4.08, 1.15, .24, .38, false, 2.02), // wall AC
    box('#5a6468', 0, 0, .16, .16, .5, false, 2.45), // fan stem
    box('#8a6844', 0, 0, 2.3, .34, .05, false, 2.42),
    box('#8a6844', 0, 0, .34, 2.3, .05, false, 2.47),
    box('#4a7a4a', -5.55, -3.7, .5, .5, .62, true), // plant pot
    box('#579c68', -5.55, -3.7, .78, .78, .55, false, .62),
    box('#37505a', 1.15, 3.6, .85, .12, 1.15, false, .55), // entry console mirror
    box('#8a6844', 1.15, 3.78, .95, .34, .78, true),
  ],
};


/** F126: courtroom behind the courthouse portico. Judge bench and
 * flags close the north end, counsel tables and a jury box fill the
 * middle, public benches and a security desk sit by the door. */
const courtroom: Interior = {
  id: 'courthouse', name: 'Heron County Courthouse',
  entrance: COURTHOUSE.courtEntrance,
  spawn: { x: 0, z: 4.1 }, exit: { x: 0, z: 4.55 }, cameraDistance: 17,
  boxes: [
    ...room(14, 10, '#b98d63', '#efe3c8', '#7a5a44'),
    ...Array.from({ length: 12 }, (_, i) => box('#a67c52', 0, i * .82 - 4.5, 13.7, .025, .004)),
    box('#274b73', 0, .4, 3.2, 7.6, .014), // centre aisle runner
    // Raised judge bench with seal, witness stand and clerk desk.
    box('#6d4f31', 0, -4.35, 7.6, 1.1, .32, true),
    box('#5a4028', 0, -4.5, 5.6, .8, 1.25, true),
    box('#8a6844', 0, -4.5, 5.9, .95, .09, false, 1.25),
    box('#2e7f86', 0, -4.06, .8, .06, .8, false, .55),
    box('#f2d06b', 0, -4.02, .44, .05, .44, false, .73),
    box('#6d4f31', -4.6, -4.3, 1.7, 1.0, .95, true),
    box('#6d4f31', 4.6, -4.3, 1.7, 1.0, .8, true),
    box('#e8e2cc', 4.6, -4.3, .6, .45, .04, false, .8),
    // Flags flanking the bench: striped and county teal.
    ...[-3.4, 3.4].flatMap((x, i) => [
      box('#8d979c', x, -4.75, .07, .07, 2.6, true),
      box(i ? '#2e7f86' : '#c23b2e', x + .55, -4.75, 1.05, .05, .62, false, 1.85),
      box(i ? '#f2d06b' : '#f4ecd8', x + .55, -4.72, 1.05, .04, .2, false, 2.06),
    ]),
    // Counsel tables with chairs and papers.
    ...[-2.2, 2.2].flatMap(x => [
      box('#7a5a3c', x, -2.1, 3.0, .95, .78, true),
      box('#e8e2cc', x - .7, -2.1, .55, .4, .035, false, .78),
      box('#e8e2cc', x + .75, -2.05, .5, .38, .035, false, .78),
      ...[-.9, 0, .9].map(dx => box('#4a5a64', x + dx, -1.25, .52, .5, .5, true)),
    ]),
    // Jury box east, public benches west and centre-south.
    box('#8a6844', 5.9, -1.6, 1.7, 3.4, .85, true),
    ...[-2.6, -1.6, -.6].map(z => box('#4a5a64', 5.9, z, .9, .55, .12, false, .85)),
    ...[-4.4, 0, 4.4].flatMap(x => [1.2, 2.7].flatMap(z => [
      box('#7a5a3c', x, z, 3.6, .55, .46, true),
      box('#6d4f31', x, z + .38, 3.6, .14, .5, false, .46),
    ])),
    // Security desk and scanner arch by the door, waiting chairs.
    box('#3c4a54', -5.6, 4.0, 2.2, .8, 1.05, true),
    box('#57bcc9', -5.6, 4.0, .5, .35, .3, false, 1.05),
    ...[-1, 1].map(dx => box('#5a6468', dx * 1.05, 3.55, .18, .5, 2.15, true)),
    box('#5a6468', 0, 3.55, 2.3, .5, .22, false, 2.15),
    ...[5.2, 6.1].map(x => box('#4a5a64', x, 4.35, .55, .55, .5, true)),
    // Wall clock, notice boards and tall window blinds.
    box('#f4ecd8', 0, -4.86, .9, .06, .9, false, 1.9),
    box('#2e383c', 0, -4.82, .08, .04, .34, false, 2.3),
    ...[-6.8, 6.8].flatMap(x => [-2.5, .5].map(z =>
      box('#e8e2cc', x, z, .07, 1.7, 1.5, false, 1.15))),
  ],
};

/** F126: police HQ lobby behind the plaza entrance. Duty desk,
 * waiting benches, notice board, evidence lockers and a barred
 * holding-cell hint along the back wall. */
const policeLobby: Interior = {
  id: 'police-hq', name: 'Police Headquarters',
  entrance: COURTHOUSE.hqEntrance,
  spawn: { x: 0, z: 3.1 }, exit: { x: 0, z: 3.55 }, cameraDistance: 15,
  boxes: [
    ...room(12, 8, '#9aa5a3', '#dfe6e2', '#274b73'),
    ...Array.from({ length: 7 }, (_, i) => box('#8b9694', 0, i * 1.15 - 3.45, 11.7, .03, .004)),
    box('#274b73', 0, .2, 2.6, 6.4, .014),
    // Duty desk with monitors, radio and the county seal.
    box('#3c4a54', 0, -2.9, 5.6, 1.0, 1.08, true),
    box('#274b73', 0, -2.36, 5.6, .07, .62, false, .3),
    box('#2e7f86', 0, -2.31, .62, .05, .62, false, .32),
    ...[-1.7, 0, 1.7].flatMap(x => [
      box('#22323a', x, -3.15, .85, .1, .55, false, 1.08),
      box('#57bcc9', x, -3.09, .72, .04, .42, false, 1.15),
    ]),
    box('#e8e2cc', -2.5, -2.75, .55, .4, .035, false, 1.08),
    box('#c23b2e', 2.5, -2.8, .3, .3, .22, false, 1.08),
    // Waiting benches, plant and water cooler by the door.
    ...[-3.9, 3.9].flatMap(x => [1.4, 2.7].flatMap(z => [
      box('#4a5a64', x, z, 3.0, .55, .46, true),
      box('#3c4a54', x, z + .38, 3.0, .14, .5, false, .46),
    ])),
    box('#4a7a4a', -5.45, 3.45, .55, .55, .62, true),
    box('#579c68', -5.45, 3.45, .85, .85, .6, false, .62),
    box('#dfe7e4', 5.5, 3.4, .5, .5, .95, true),
    box('#8fd4de', 5.5, 3.4, .4, .4, .45, false, .95),
    // Notice board with pinned cards, evidence lockers west.
    box('#8a6844', 5.82, -.6, .08, 3.2, 1.5, false, 1.1),
    ...[-1.7, -.9, -.1, .7].map((z, i) =>
      box(i % 2 ? '#f2d06b' : '#f4ecd8', 5.76, z, .04, .55, .7, false, 1.35)),
    ...[-2.4, -1.2, 0, 1.2].map(z => box('#5a6468', -5.55, z, .75, 1.05, 1.9, true)),
    // Holding cell hint: barred front and a bench inside, back-east.
    box('#7d8a8c', 4.6, -3.55, 2.6, .8, .18, true),
    box('#4a5a64', 4.6, -3.7, 2.2, .45, .42, true),
    ...Array.from({ length: 7 }, (_, i) =>
      box('#2e383c', 3.55 + i * .35, -3.12, .07, .07, 2.15, true)),
    box('#2e383c', 4.6, -3.12, 2.6, .09, .14, false, 2.15),
    box('#2e383c', 4.6, -3.12, 2.6, .09, .12, false, 1.05),
  ],
};

export const ISLAND_INTERIORS: readonly Interior[] = [marina, supermarket, cafe, suite, courtroom, policeLobby];

const authored = new Map(ISLAND_INTERIORS.map(interior => [interior.id, interior]));
const plots = new Map(DISTRICT_BUILDINGS.map(plot => [plot.id, plot]));
const doors = new Map<string, InteriorDoor>();

for (const plot of DISTRICT_BUILDINGS) {
  const scripted = authored.get(plot.id);
  const door = scripted ? { id: scripted.id, name: scripted.name, entrance: scripted.entrance } : frontDoor(plot, surfaceAt);
  if (door) doors.set(plot.id, Object.freeze({ ...door, entrance: Object.freeze({ ...door.entrance }) }));
}

/** Keep only lightweight metadata resident; a selected room's boxes are built on demand. */
export const ISLAND_INTERIOR_DOORS: readonly InteriorDoor[] = Object.freeze([...doors.values(), ...DOWNTOWN_SHOP_DOORS,
  Object.freeze({ id: suite.id, name: suite.name, entrance: Object.freeze({ ...suite.entrance }) }),
  Object.freeze({ id: courtroom.id, name: courtroom.name, entrance: Object.freeze({ ...courtroom.entrance }) }),
  Object.freeze({ id: policeLobby.id, name: policeLobby.name, entrance: Object.freeze({ ...policeLobby.entrance }) })]);

export function getIslandInterior(id: string): Interior | undefined {
  const scripted = authored.get(id);
  if (scripted) return scripted;
  const plot = plots.get(id), door = doors.get(id);
  return plot && door ? createProceduralInterior(plot, door) : getDowntownShop(id);
}
