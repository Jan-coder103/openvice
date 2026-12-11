import { buildingSolids } from './building-art.ts';
import type { BuildingPlot } from './district.ts';
import type { IslandSurface, Point } from './island.ts';
import type { Interior, InteriorDoor, RoomBox } from './interiors.ts';
import { box, room } from './room-boxes.ts';

// A clear capsule-wide route from the road-facing approach to the doorway,
// not a guessed trigger at the center of the solid building.
export function frontDoor(plot: BuildingPlot, surface: (point: Point) => IslandSurface): InteriorDoor | undefined {
  const [a, b] = plot.approach;
  if (!a || !b) return;
  const x = plot.center.x;
  const outer = (a.z + b.z) / 2;
  const colliders = buildingSolids(plot.kind, plot.style);
  const front = colliders.filter(s => s.left * plot.width < .45 && s.right * plot.width > -.45)
    .reduce((near, s) => Math.min(near, s.front), Infinity);
  if (!Number.isFinite(front)) return;
  const z = plot.center.z + plot.side * (front * plot.depth - .77);
  if (!Number.isFinite(z) || !Number.isFinite(x) || (z - outer) * plot.side <= 0) return;
  for (let sample = 0; sample <= 12; sample++) {
    const currentZ = outer + (z - outer) * sample / 12;
    if ([-.43, 0, .43].some(dx => surface({ x: x + dx, z: currentZ }) === 'water')) return;
  }
  const names: Record<BuildingPlot['kind'], string> = {
    house: 'House', shop: 'Local shop', 'fuel-station': 'Fuel station', marina: 'Marina office', supermarket: 'Supermarket',
  };
  return { id: plot.id, name: names[plot.kind], entrance: { x, z } };
}

const palettes = [
  ['#ac845e', '#e4ddc9', '#63918b', '#a76552', '#d2ad79'],
  ['#c19c73', '#e9dcba', '#879477', '#547e86', '#b77c50'],
  ['#a48770', '#e0dcc9', '#5d8c84', '#ac7960', '#deb992'],
  ['#b8a588', '#d6e0d4', '#596f81', '#6c947e', '#d4a674'],
  ['#a79378', '#e7ddd0', '#6e9a94', '#805d7d', '#c4aa79'],
] as const;

function seedFor(id: string, style: number): number {
  let state = 0x811c9dc5 ^ style;
  for (const char of id) state = Math.imul(state ^ char.charCodeAt(0), 0x01000193);
  return state >>> 0;
}

export function createProceduralInterior(plot: BuildingPlot, door: InteriorDoor): Interior {
  const width = plot.width * .82, depth = plot.depth * .76;
  const x = width / 2, z = depth / 2;
  const seed = seedFor(door.id + ':' + plot.kind, plot.style);
  const side = seed & 1 ? 1 : -1;
  const [floor, wall, trim, fabric, wood] = palettes[(seed >>> 1) % palettes.length]!;
  // Put furniture on the two sides. The center aisle, the cross-aisle at the
  // entry and the reachable front faces of fixtures stay empty.
  const shift = (seed >>> 14 & 255) / 255 * .45;
  const boxes: RoomBox[] = room(width, depth, plot.kind === 'house' ? floor : '#d8d2ba', wall, trim);
  if (plot.kind === 'house') {
    for (let i = 1; i < 7; i++) boxes.push(box(wood, 0, -z + depth * i / 7, width - .27, .022, .004));
    const loungeX = side * (x - .77);
    const tableX = -side * (x - .89);
    boxes.push(
      box(fabric, loungeX, -.31 + shift, .92, 1.77, .44, true),
      box(fabric, loungeX + side * .34, -.31 + shift, .23, 1.77, .53, false, .44),
      box(wood, tableX, -z + .9, 1.23, .86, .73, true),
      box(trim, tableX, -z + 1.61, .49, .49, .49, true),
      box('#e8e2c8', tableX, -z + .96, .31, .26, .013, false, .73),
      box('#345b63', side * (x - .98), -z + .19, 1.28, .12, .68, false, 1.1),
      box(wood, side * (x - .98), -z + .26, 1.02, .014, .41, false, 1.22));
    if (seed & 64) {
      boxes.push(box(wood, tableX, .1 - shift, 1.07, .67, .69, true));
    } else {
      boxes.push(box(trim, tableX, .1 - shift, 1.07, .67, .49, true),
        box('#d0b680', tableX, .1 - shift, 1.01, .61, .09, false, .49));
    }
  } else {
    for (let i = 1; i < 6; i++) boxes.push(box('#aeb5a5', 0, -z + depth * i / 6, width - .27, .022, .004));
    const tillX = side * (x - 1.17);
    const shelfX = -side * (x - .74);
    const shelfLength = Math.min(2.4, depth - 2.45);
    boxes.push(
      box(trim, tillX, -z + .82, 1.73, .93, .93, true),
      box('#293b42', tillX, -z + .82, .49, .23, .27, false, .93),
      box(wood, shelfX, -.60 + shift, .83, shelfLength, 1.04, true),
      box(fabric, shelfX, -.60 + shift, .93, shelfLength + .08, .08, false, 1.04));
    for (let i = 0; i < 5; i++) {
      const row = -.60 + shift + (i - 2) * shelfLength / 5;
      boxes.push(box(i % 2 ? trim : wood, shelfX, row, .45, .22, .18 + .035 * (i % 3), false, 1.12));
    }
    const display = side * (x - .88);
    boxes.push(box(wood, display, .26 + shift, .9, 1.19, .72, true));
    if (plot.kind === 'fuel-station') {
      boxes.push(box('#426673', -tillX, -z + .61, 1.65, .64, 1.6, true),
        box('#9cbfc1', -tillX, -z + .253 + .70, 1.39, .062, 1.28, false, .16));
    } else {
      boxes.push(box(fabric, display, .26 + shift, .81, 1.08, .12, false, .72));
    }
  }
  return { ...door, boxes, spawn: { x: 0, z: z - 1.29 }, exit: { x: 0, z: z - .75 } };
}
