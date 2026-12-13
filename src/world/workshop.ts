import type { RoomBox } from './interiors.ts';

export const WORKSHOP = Object.freeze({
  x: 227, z: 16, yaw: Math.PI, radius: 4.15,
});

export type WorkshopBox = RoomBox & Readonly<{ part: 'paint' | 'shell' | 'cutaway' }>;

const box = (x: number, z: number, width: number, depth: number, y: number, height: number,
  color: string, solid = false, part: WorkshopBox['part'] = 'shell'): WorkshopBox =>
  ({ position: { x, y: y + height / 2, z },
    halfExtents: { x: width / 2, y: height / 2, z: depth / 2 }, color, solid, part });

/** An original coastal stucco garage with a wide front opening.
 * Art and solid walls share bounds; roof clearance is above the tallest van. */
export const WORKSHOP_BOXES: readonly WorkshopBox[] = [
  box(227, 15.6, 6.8, 8.4, .005, .045, '#697779', false, 'paint'),
  box(227, 10.26, 4.65, 2.26, .004, .028, '#89908a', false, 'paint'),
  box(225.22, 16, .12, 6.3, .051, .012, '#d6ad63', false, 'paint'),
  box(228.78, 16, .12, 6.3, .051, .012, '#d6ad63', false, 'paint'),
  box(227, 19.1, 3.65, .12, .051, .012, '#d6ad63', false, 'paint'),
  // Stucco walls sit on the old hull footprint. The front opening faces the approach.
  box(224.1, 16.8, .26, 4.9, .05, 3.64, '#dfc7a6', true),
  box(229.9, 16.8, .26, 4.9, .05, 3.64, '#ddc29d', true),
  box(227, 19.58, 6.05, .33, .05, 3.64, '#d6b996', true),
  box(224.51, 14.42, .65, .28, .05, 3.28, '#e1cbaa', true),
  box(229.49, 14.42, .65, .28, .05, 3.28, '#e1cbaa', true),
  box(227, 14.42, 6.05, .28, 3.33, .43, '#d9bb97', true),
  // Raised rolling door, lintel and teal storm trim around the open service bay.
  box(227, 14.56, 4.4, .29, 3.25, .16, '#526b70'),
  box(227, 14.22, 5.94, .15, 3.48, .24, '#4e8683'),
  box(224.85, 14.19, .12, .18, .07, 3.43, '#4e8683'),
  box(229.15, 14.19, .12, .18, .07, 3.43, '#4e8683'),
  box(224.23, 16.95, .15, 4.6, .08, .3, '#4e8683'),
  box(229.77, 16.95, .15, 4.6, .08, .3, '#4e8683'),
  // Service windows, rear bench and a small lit fascia made from geometry.
  box(224.265, 17.45, .08, 1.53, 1.87, .86, '#4e8683'),
  box(224.315, 17.45, .072, 1.34, 1.97, .67, '#435b66'),
  box(229.735, 17.45, .08, 1.53, 1.87, .86, '#4e8683'),
  box(229.685, 17.45, .072, 1.34, 1.97, .67, '#435b66'),
  box(227, 19.37, 3.8, .08, .42, 1.24, '#3f5b5e'),
  box(227, 19.30, 1.55, .1, 1.79, .25, '#f4c578'),
  box(224.55, 14.14, .25, .20, 2.71, .15, '#f4d396'),
  box(229.45, 14.14, .25, .20, 2.71, .15, '#f4d396'),
  // The roof cap is removed visually only while using the bay, never from collision.
  box(227, 16.99, 6.55, 5.72, 3.71, .19, '#8e6e5c', true, 'cutaway'),
  box(227, 17.0, 6.23, 5.42, 3.90, .15, '#ad785d', false, 'cutaway'),
  ...[-2.35, -1.6, -.85, -.1, .65, 1.4, 2.15].map(offset =>
    box(227 + offset, 17.0, .068, 5.39, 4.05, .031, '#bd876a', false, 'cutaway')),
  box(227, 14.22, 6.47, .12, 3.69, .08, '#527976'),
  box(228.36, 18.18, .65, .68, 4.05, .28, '#697779', false, 'cutaway'),
];
