import type { RoomBox } from './interiors.ts';

export function box(color: string, x: number, z: number, width: number, depth: number, height: number,
  solid = false, bottom = 0): RoomBox {
  return { color, solid, position: { x, y: bottom + height / 2, z },
    halfExtents: { x: width / 2, y: height / 2, z: depth / 2 } };
}

export function room(width: number, depth: number, floor: string, wall: string, trim: string) {
  const x = width / 2, z = depth / 2, w = .24;
  return [
    box(floor, 0, 0, width + w, depth + w, .4, true, -.4),
    box(wall, 0, -z, width, w, 2.45, true),
    box(wall, -x, 0, w, depth + w, 1.05, true),
    box(wall, x, 0, w, depth + w, 1.05, true),
    box(wall, 0, z, width, w, .66, true),
    box(trim, 0, -z, width + w, .29, .15, false, 2.45),
    box(trim, -x, 0, .29, depth + w, .12, false, 1.05),
    box(trim, x, 0, .29, depth + w, .12, false, 1.05),
    box(trim, 0, z, width + w, .29, .12, false, .66),
    box('#32887c', 0, z - .57, 1.58, .78, .016), // exit mat
    box('#e3ebe2', 0, z - .57, .15, .41, .005, false, .016),
    box('#e3ebe2', 0, z - .43, .43, .11, .005, false, .016),
  ];
}
