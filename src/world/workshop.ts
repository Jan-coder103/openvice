import type { RoomBox } from './interiors.ts';

export const WORKSHOP = Object.freeze({
  x: 227, z: 16, yaw: Math.PI, radius: 4.15,
});

const box = (x: number, z: number, width: number, depth: number, y: number, height: number,
  color: string, solid = false): RoomBox => ({ position: { x, y: y + height / 2, z },
  halfExtents: { x: width / 2, y: height / 2, z: depth / 2 }, color, solid });

/** Open-front workshop pad and service garage silhouette. The roof cutaway
 * leaves the vehicle and its exit visible in the top-down camera. */
export const WORKSHOP_BOXES: readonly RoomBox[] = [
  box(227, 15.6, 6.8, 8.4, .005, .045, '#697779'),
  box(225.22, 16, .16, 6.3, .051, .012, '#d6ad63'),
  box(228.78, 16, .16, 6.3, .051, .012, '#d6ad63'),
  box(227, 19.1, 3.65, .16, .051, .012, '#d6ad63'),
  box(224.1, 16.8, .26, 4.9, .05, .94, '#447976', true),
  box(229.9, 16.8, .26, 4.9, .05, .94, '#447976', true),
  box(227, 19.58, 6.05, .33, .05, 2.1, '#447976', true),
  box(227, 19.36, 3.8, .08, .42, 1.24, '#2c4950'),
  box(227, 19.29, 1.55, .1, 1.78, .28, '#f4c578'),
];
