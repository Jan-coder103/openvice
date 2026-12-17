import { foodDisplay } from './food-display.ts';
import { box } from './room-boxes.ts';
import type { RoomBox } from './interiors.ts';
import type { Bounds, Point } from './island.ts';
import type { SceneryPlacement } from './scenery.ts';

type RoadsideFixture = Readonly<{
  id: string; anchor: Point; bounds: Bounds;
  boxes: readonly RoomBox[]; collision?: RoomBox;
  decorations?: readonly SceneryPlacement[];
  truck?: { placement: SceneryPlacement; size: readonly [number, number, number] };
}>;

export const STAND: RoadsideFixture = {
  id: 'sunset-snacks', anchor: { x: 232, z: -91.5 },
  bounds: { min: { x: 227.65, z: -95.55 }, max: { x: 236.35, z: -87.85 } },
  decorations: foodDisplay('sunset-snacks', 'hotdog', [
    [231.53, 1.153, -91.993, 2.18, .10],
    [232.01, 1.153, -92.006, 2.10, -.13],
    [232.49, 1.153, -91.985, 2.20, .09],
  ]),
  boxes: [
    box('#bab29a', 232, -91.7, 8.6, 7.5, .063, false, -.027),
    box('#e49253', 232, -93.8, 3.8, .25, 2.45, true, .036),
    box('#d08754', 230.2, -92.99, .22, 1.77, 2.40, true, .036),
    box('#d08754', 233.8, -92.99, .22, 1.77, 2.40, true, .036),
    box('#f1aa54', 232, -92.24, 3.8, .27, .96, true, .036),
    box('#f8dfae', 232, -92.16, 3.98, .62, .13, false, .99),
    box('#9c4b38', 232, -92.83, 4.12, 2.49, .15, false, 2.42),
    // Keep the striped valance just short of the tray's top-down sight line.
    ...Array.from({ length: 8 }, (_, i) =>
      box(i % 2 ? '#f6dfac' : '#dc694c', 230.18 + i * .52, -91.55, .52, .18, .13, false, 2.30)),
    box('#9e452f', 232.01, -92.007, 1.55, .30, .025, false, 1.12),
    ...[231.53, 232.01, 232.49].map(x => box('#f5e9d8', x, -92.005, .43, .24, .007, false, 1.145)),
    box('#435051', 233.02, -92.22, .39, .30, .20, false, 1.12),
    box('#dce6c6', 230.82, -92.22, .23, .18, .24, false, 1.12),
    box('#4d806a', 234.8, -90.63, .80, .08, .73, false, .31),
    box('#aa815b', 234.8, -90.62, .12, .12, .49, false, .036),
  ],
};

const truckBounds = { min: { x: 246.95, z: -99.34 }, max: { x: 253.05, z: -95.82 } };
export const FOOD_TRUCK: RoadsideFixture = {
  id: 'boulevard-food-truck', anchor: { x: 250, z: -95.1 },
  bounds: { min: { x: 244.45, z: -99.7 }, max: { x: 255.55, z: -91.15 } },
  boxes: [
    box('#ada695', 250, -95.44, 11, 8.4, .061, false, -.026),
    // A staffed, visible service counter outside the reviewed truck's hatch.
    box('#38786d', 246.0, -94.60, 1.38, .48, .92, true, .034),
    box('#ecd2a2', 246.0, -94.60, 1.48, .56, .10, false, .95),
    box('#425954', 246.34, -94.61, .38, .22, .18, false, 1.05),
    box('#e9dbb6', 245.77, -94.68, .15, .12, .15, false, 1.05),
    box('#c57642', 254.05, -94.1, 1.09, .12, .72, false, .32),
    box('#aa815b', 254.05, -94.10, .12, .13, .48, false, .035),
  ],
  collision: box('#d9dfc3', 250, -97.58, 5.92, 3.42, 2.96, true, .034),
  truck: { placement: { id: 'boulevard-food-truck', model: 'food-truck-3c4e0e',
    position: [250, .035, -97.87], scale: [.90, .90, .90], yaw: -Math.PI / 2, bounds: truckBounds },
  size: [3.42, 2.96, 5.92] },
};
export const ROADSIDE_FIXTURES = [STAND, FOOD_TRUCK] as const;

export const overlapsRetail = (a: Bounds, b: Bounds): boolean =>
  a.min.x < b.max.x && a.max.x > b.min.x && a.min.z < b.max.z && a.max.z > b.min.z;

/** Side terrace: the shop's centre entrance and the public sidewalk stay open. */
export const CAFE_PATIO: RoadsideFixture = {
  id: 'palm-cup-patio', anchor: { x: 247.8, z: -169.15 },
  bounds: { min: { x: 245.85, z: -172.05 }, max: { x: 250.35, z: -166.06 } },
  boxes: [
    box('#bca486', 248.1, -169.06, 4.4, 5.94, .06, false, -.027),
    box('#367d74', 248.04, -167.73, 3.70, 2.98, .16, false, 2.29),
    ...[246.37, 249.71].flatMap(x => [-168.98, -166.47].map(z =>
      box('#795a45', x, z, .13, .13, 2.31, true, .025))),
    ...Array.from({ length: 7 }, (_, i) =>
      box(i % 2 ? '#f5e1b1' : '#47988d', 246.45 + i * .53, -169.19, .53, .24, .20, false, 2.16)),
    ...[247.38, 248.77].flatMap(x => [
      box('#936443', x, -171.30, .20, .20, .76, true, .036),
      box('#cc986b', x, -171.30, .67, .60, .08, true, .75),
      box('#fff3d4', x, -171.27, .13, .13, .12, false, .83),
      box('#b08443', x, -170.65, .49, .43, .48, true, .036),
      box('#b08443', x, -170.45, .49, .075, .38, false, .49),
    ]),
  ],
};
