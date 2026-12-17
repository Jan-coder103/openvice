import { DOWNTOWN_SHOP_DOORS, getDowntownShop } from './downtown-shops.ts';
import { DISTRICT_BUILDINGS, surfaceAt } from './island.ts';
import { foodDisplay } from './food-display.ts';
import { box, room } from './room-boxes.ts';
import { createProceduralInterior, frontDoor } from './procedural-interiors.ts';
import type { Interior, InteriorDoor, RoomBox } from './interiors.ts';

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

const supermarket: Interior = {
  id: 'supermarket', name: 'Supermarket', entrance: entrance('supermarket', .32, 1.05),
  spawn: { x: 0, z: 4.0 }, exit: { x: 0, z: 4.75 },
  decorations: foodDisplay('supermarket', 'baguette',
    [-2.46, -2.26, -2.05, -1.84].map((x, i) => [x, 1.216, -.48 + (i % 2) * .11, 1.5, 1.48 + i * .053])),
  boxes: [
    ...room(17.2, 11.4, '#dedbc5', '#e7e2ca', '#579085'),
    ...Array.from({ length: 8 }, (_, i) => box('#b8c5b7', i * 2 - 7, 0, .024, 11.15, .004)),
    ...Array.from({ length: 5 }, (_, i) => box('#b8c5b7', 0, i * 2 - 4, 16.9, .024, .004)),
    ...[-2.15, .12, 2.39].flatMap((x, i) => shelf(x, i)),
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

export const ISLAND_INTERIORS: readonly Interior[] = [marina, supermarket, cafe];

const authored = new Map(ISLAND_INTERIORS.map(interior => [interior.id, interior]));
const plots = new Map(DISTRICT_BUILDINGS.map(plot => [plot.id, plot]));
const doors = new Map<string, InteriorDoor>();

for (const plot of DISTRICT_BUILDINGS) {
  const scripted = authored.get(plot.id);
  const door = scripted ? { id: scripted.id, name: scripted.name, entrance: scripted.entrance } : frontDoor(plot, surfaceAt);
  if (door) doors.set(plot.id, Object.freeze({ ...door, entrance: Object.freeze({ ...door.entrance }) }));
}

/** Keep only lightweight metadata resident; a selected room's boxes are built on demand. */
export const ISLAND_INTERIOR_DOORS: readonly InteriorDoor[] = Object.freeze([...doors.values(), ...DOWNTOWN_SHOP_DOORS]);

export function getIslandInterior(id: string): Interior | undefined {
  const scripted = authored.get(id);
  if (scripted) return scripted;
  const plot = plots.get(id), door = doors.get(id);
  return plot && door ? createProceduralInterior(plot, door) : getDowntownShop(id);
}
