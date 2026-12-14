import type { BuildingKind } from './building-art.ts';
import type { Bounds, Point } from './island.ts';

export interface BuildingPlot {
  readonly id: string;
  readonly kind: BuildingKind;
  readonly center: Point;
  readonly width: number;
  readonly depth: number;
  /** +1: the lot is south of its road. Local -Z always faces the road. */
  readonly side: -1 | 1;
  readonly style: number;
  readonly bounds: Bounds;
  readonly approach: readonly Point[];
}

type Street = 'boulevard' | 'north' | 'south' | 'harbor' | 'ocean';
type Frontage = (street: Street, x: number, side: -1 | 1) => number;
type Clear = (bounds: Bounds) => boolean;
const BUILDING_SEED = 0x4f565631;

function overlaps(a: Bounds, b: Bounds, gap = 2): boolean {
  return a.min.x < b.max.x + gap && a.max.x > b.min.x - gap
    && a.min.z < b.max.z + gap && a.max.z > b.min.z - gap;
}

/** Fixed IDs and local randomness: neither tile load order nor a rejected lot shifts other lots. */
export function createDistrict(frontage: Frontage, clear: Clear): readonly BuildingPlot[] {
  const plots: BuildingPlot[] = [];
  function place(id: string, kind: BuildingKind, street: Street, x: number, side: -1 | 1,
    width: number, depth: number, setback: number, style: number): void {
    const minX = x - width / 2, maxX = x + width / 2;
    const curb = frontage(street, x, side);
    let farthest = curb;
    for (let t = minX; t <= maxX + .01; t += width / 8) {
      const current = frontage(street, t, side);
      farthest = side > 0 ? Math.max(farthest, current) : Math.min(farthest, current);
    }
    const front = farthest + side * setback;
    const back = front + side * depth;
    const bounds = { min: { x: minX, z: Math.min(front, back) }, max: { x: maxX, z: Math.max(front, back) } };
    if (!clear(bounds) || plots.some(other => overlaps(other.bounds, bounds))) return;
    const path = kind === 'fuel-station' ? 5.2 : kind === 'house' ? 0.75 : 1.65;
    const left = x - path, right = x + path;
    plots.push({ id, kind, center: { x, z: (front + back) / 2 }, width, depth, side, style, bounds,
      approach: [{ x: left, z: frontage(street, left, side) - side * .65 },
        { x: right, z: frontage(street, right, side) - side * .65 },
        { x: right, z: front + side * depth * .25 }, { x: left, z: front + side * depth * .25 }] });
  }

  // Authored destinations first, so generated lots can never occupy their space.
  place('fuel-station', 'fuel-station', 'north', -299, 1, 20, 11.4, 1.2, 0);
  place('supermarket', 'supermarket', 'boulevard', 197, -1, 22, 14, 3.2, 0);
  place('marina', 'marina', 'harbor', 314, 1, 12, 8, 0.9, 0);

  const blocks = [
    { id: 'harbor-west', street: 'harbor', side: -1, start: 187, count: 6, spacing: 15 },
    { id: 'harbor-east', street: 'harbor', side: 1, start: 190, count: 10, spacing: 14.5 },
    { id: 'north-front', street: 'north', side: 1, start: 181, count: 11, spacing: 14.5 },
    { id: 'north-back', street: 'north', side: -1, start: 190, count: 10, spacing: 15 },
    { id: 'south-front', street: 'south', side: -1, start: 182, count: 11, spacing: 15 },
    { id: 'south-back', street: 'south', side: 1, start: 190, count: 9, spacing: 16 },
    { id: 'ocean-front', street: 'ocean', side: -1, start: 201, count: 9, spacing: 15 },
    { id: 'central', street: 'north', side: 1, start: -94, count: 6, spacing: 20 },
    { id: 'western', street: 'north', side: 1, start: -321, count: 5, spacing: 18 },
    // F067 frontage infill. Appended after the original blocks so every earlier
    // plot keeps its ID, seed stream and place; later plots yield to them. The
    // oceanfront row starts east of the fixed F025 pull-off verges so those
    // bays keep their approved places beside the outer south road.
    { id: 'ocean-back', street: 'ocean', side: 1, start: 278, count: 4, spacing: 15.5 },
    { id: 'north-west', street: 'north', side: -1, start: -305, count: 9, spacing: 16 },
    { id: 'north-central', street: 'north', side: -1, start: -120, count: 8, spacing: 17 },
    { id: 'south-west', street: 'south', side: -1, start: -276, count: 8, spacing: 17 },
    { id: 'south-central', street: 'south', side: -1, start: -110, count: 9, spacing: 17 },
    { id: 'north-east', street: 'north', side: 1, start: 340, count: 2, spacing: 15 },
    { id: 'south-east', street: 'south', side: 1, start: 330, count: 2, spacing: 16 },
  ] as const;
  for (const [group, block] of blocks.entries()) {
    for (let i = 0; i < block.count; i++) {
      let state = (BUILDING_SEED ^ Math.imul(group + 1, 0x85ebca6b) ^ Math.imul(i + 1, 0xc2b2ae35)) >>> 0;
      const random = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x1_0000_0000;
      };
      const shop = (block.id === 'harbor-east' || block.id === 'north-front') && i % 2 === 0;
      place(`${block.id}-${i + 1}`, shop ? 'shop' : 'house', block.street,
        block.start + i * block.spacing + (random() - .5) * 3, block.side,
        (shop ? 8.5 : 6.8) + random() * 2.2, 6 + random() * 2.4,
        1.2 + random() * 2.1, Math.floor(random() * 65536));
    }
  }
  return plots;
}
