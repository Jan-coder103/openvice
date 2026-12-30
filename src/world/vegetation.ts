import { EAST_ISLAND, eastRoadCenter } from './east-island.ts';
import type { FixedCylinder } from '../core/index.ts';
import { DISTRICT_BUILDINGS, isVegetationFootprintClear, TOWN } from './island.ts';
import { PALM_RIDGE_PLANTINGS } from './palm-ridge.ts';
import { RESERVOIR_PLANTINGS } from './reservoir.ts';
import type { Bounds, Point } from './island.ts';

export const VEGETATION_MODELS = ['palm-tree-a307da', 'bush-8bb596', 'tropical-fern-bush-c70147'] as const;
export type VegetationModelId = typeof VEGETATION_MODELS[number];

export interface Planting {
  readonly id: string;
  readonly model: VegetationModelId;
  readonly origin: Point;
  readonly height?: number;
  readonly scale: number;
  readonly yaw: number;
  readonly clearance: Bounds;
}

export const PLANT_BASE_Y = .012;

type Trunk = readonly [offsetX: number, height: number, radius: number];
// Collision follows the trunk, never the canopy. Only the palm is planted
// today; other catalog trees have profiles ready for later world placement.
const treeTrunks: ReadonlyMap<string, Trunk> = new Map([
  ['palm-tree-a307da', [-.38, 4.12, .36]],
  ['toromiro-tree-a50794', [0, 1.65, .21]],
  ['sycamore-fig-tree-f57765', [0, 4.1, .92]],
  ['plane-tree-01be2e', [0, 3.05, .62]],
  ['pine-tree-3ea075', [0, 1.7, .12]],
  ['lineside-tree-97e02a', [0, 4.2, .4]],
  ['laurel-tree-b7d103', [0, 2.45, .22]],
  ['codex-mangrove-tree', [0, 3.35, .39]],
]);

export function getPlantTrunks({ model, origin, scale, yaw, height:ground = 0 }: {
  readonly model: string; readonly origin: Point; readonly height?: number; readonly scale: number; readonly yaw: number;
}): readonly FixedCylinder[] {
  const shape = treeTrunks.get(model);
  if (!shape) return [];
  const [offset, height, radius] = shape;
  const centerX = offset * scale, baseY = -.045 * scale, halfHeight = (height * scale - baseY) / 2;
  // Approximate the palm's lean with an offset and a wider upright cylinder.
  // Tilting the proxy itself can ramp a player or car up off the ground.
  return [{
    position: { x: origin.x + Math.cos(yaw) * centerX,
      y: ground + PLANT_BASE_Y + baseY + halfHeight, z: origin.z - Math.sin(yaw) * centerX },
    radius: radius * scale, halfHeight,
  }];
}

// Conservative origin-to-corner radii of the authored mesh bounds. The
// rotation-independent footprint contains the whole canopy at every yaw.
const modelRadii: Record<VegetationModelId, number> = {
  'palm-tree-a307da': 3.1, 'bush-8bb596': .75, 'tropical-fern-bush-c70147': .85,
};
const spacing = 15;

function randomAt(key: string) {
  let state = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) state = Math.imul(state ^ key.charCodeAt(i), 0x01000193);
  return () => {
    state = Math.imul(state, 1664525) + 1013904223 | 0;
    return (state >>> 0) / 0x1_0000_0000;
  };
}

function planting(id: string, model: VegetationModelId, origin: Point, scale: number, yaw: number): Planting {
  const radius = modelRadii[model] * scale + .25;
  return { id, model, origin, scale, yaw, clearance: {
    min: { x: origin.x - radius, z: origin.z - radius }, max: { x: origin.x + radius, z: origin.z + radius },
  } };
}

function intersects(a: Bounds, b: Bounds): boolean {
  return a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.z <= b.max.z && a.max.z >= b.min.z;
}

function owns(bounds: Bounds, origin: Point): boolean {
  return origin.x >= bounds.min.x && origin.x < bounds.max.x && origin.z >= bounds.min.z && origin.z < bounds.max.z;
}

/** Fixed per-site randomness: tile activation order, reloads and rejected sites cannot move a plant. */
export function createVegetationPlanner(seed: string): (bounds: Bounds) => readonly Planting[] {
  const garden: Planting[] = [];
  for (const plot of DISTRICT_BUILDINGS) {
    for (const side of [-1, 1]) {
      const id = `garden:${plot.id}:${side}`;
      const random = randomAt(`${seed}/vegetation/${id}`);
      const back = plot.center.z + plot.side * plot.depth / 2;
      const front = plot.center.z - plot.side * plot.depth / 2;
      const model = VEGETATION_MODELS[1 + Math.floor(random() * 2)]!;
      const scale = 1.15 + random() * .45;
      const yaw = random() * Math.PI * 2;
      // Try the same frontage corner, side and rear in that order. Never
      // occupy an entrance just to reach a target number of garden plants.
      for (const origin of [
        { x: plot.center.x + side * (plot.width / 2 - 1.3), z: front - plot.side * (2.1 + random() * .5) },
        { x: plot.center.x + side * (plot.width / 2 + 2.2), z: front + plot.side * 1.2 },
        { x: plot.center.x + side * (plot.width / 2 - 1.3), z: back + plot.side * (2.1 + random() * .5) },
      ]) {
        const candidate = planting(id, model, origin, scale, yaw);
        if (!isVegetationFootprintClear(candidate.clearance)
          || garden.some(other => intersects(other.clearance, candidate.clearance))) continue;
        garden.push(candidate);
        break;
      }
    }
    // F067 yard planting: one varied shrub or palm per house in the first
    // corner the per-side front gardens left free, seeded per lot so existing
    // plants never move when it is added.
    if (plot.kind === 'house') {
      const id = `garden:${plot.id}:yard`;
      const random = randomAt(`${seed}/vegetation/${id}`);
      const back = plot.center.z + plot.side * plot.depth / 2;
      const front = plot.center.z - plot.side * plot.depth / 2;
      const palm = random() < .3;
      const model = palm ? VEGETATION_MODELS[0]! : VEGETATION_MODELS[1 + Math.floor(random() * 2)]!;
      // Yard palms sit at the smaller end of the grove range so their canopy
      // clears the house, the walk and neighbouring gardens.
      const scale = palm ? .55 + random() * .25 : 1.15 + random() * .45;
      const yaw = random() * Math.PI * 2;
      yard: for (const side of [-1, 1]) {
        for (const origin of [
          // The open rear lawn first: only there does a palm canopy fit.
          { x: plot.center.x, z: back + plot.side * (3.0 + random() * .5) },
          { x: plot.center.x + side * (plot.width / 2 - 1.3), z: back + plot.side * (2.1 + random() * .5) },
          { x: plot.center.x + side * (plot.width / 2 + 2.2), z: front + plot.side * 1.2 },
          { x: plot.center.x + side * (plot.width / 2 - 1.3), z: front - plot.side * (2.1 + random() * .5) },
        ]) {
          const candidate = planting(id, model, origin, scale, yaw);
          if (!isVegetationFootprintClear(candidate.clearance)
            || garden.some(other => intersects(other.clearance, candidate.clearance))) continue;
          garden.push(candidate);
          break yard;
        }
      }
    }
  }

  // F067 denser infill: the owner judged the first pass too sparse. This
  // appended pass adds a second front-garden plant per side and a second
  // yard plant per house, seeded per lot and slot. Running after every
  // original placement keeps all existing plants exactly where they were;
  // new candidates only take corners that are still clear.
  for (const plot of DISTRICT_BUILDINGS) {
    if (plot.kind !== 'house') continue;
    const back = plot.center.z + plot.side * plot.depth / 2;
    const front = plot.center.z - plot.side * plot.depth / 2;
    const corners = (random: () => number) => [-1, 1].flatMap(side => [
      { x: plot.center.x + side * (plot.width / 2 - 1.3), z: front - plot.side * (2.1 + random() * .5) },
      { x: plot.center.x + side * (plot.width / 2 + 2.2), z: front + plot.side * 1.2 },
      { x: plot.center.x + side * (plot.width / 2 - 1.3), z: back + plot.side * (2.1 + random() * .5) },
      { x: plot.center.x + side * (plot.width / 4), z: back + plot.side * (3.0 + random() * .5) },
    ]);
    const slots: readonly (readonly [string, boolean])[] = [
      ...[-1, 1].map(side => [`garden:${plot.id}:${side}:2`, false] as const),
      [`garden:${plot.id}:yard-2`, true] as const,
    ];
    for (const [id, yardSlot] of slots) {
      const random = randomAt(`${seed}/vegetation/${id}`);
      const palm = yardSlot && random() < .3;
      const model = palm ? VEGETATION_MODELS[0]! : VEGETATION_MODELS[1 + Math.floor(random() * 2)]!;
      const scale = palm ? .55 + random() * .25 : 1.15 + random() * .45;
      const yaw = random() * Math.PI * 2;
      for (const origin of corners(random)) {
        const candidate = planting(id, model, origin, scale, yaw);
        if (!isVegetationFootprintClear(candidate.clearance)
          || garden.some(other => intersects(other.clearance, candidate.clearance))) continue;
        garden.push(candidate);
        break;
      }
    }
  }

  return bounds => {
    const plants = garden.filter(plant => owns(bounds, plant.origin));
    // F127 authored palm grove at analytic hill heights; random
    // grove planting is excluded from the hill bounds in island.ts.
    // F128 authored levee palms at analytic basin heights.
    for (const authored of [...PALM_RIDGE_PLANTINGS, ...RESERVOIR_PLANTINGS]) {
      if (!owns(bounds, authored.origin)) continue;
      const radius = modelRadii[authored.model] * authored.scale + .25;
      plants.push({ ...authored, clearance: {
        min: { x: authored.origin.x - radius, z: authored.origin.z - radius },
        max: { x: authored.origin.x + radius, z: authored.origin.z + radius },
      } });
    }
    for (let z = Math.floor(bounds.min.z / spacing); z < Math.ceil(bounds.max.z / spacing); z++) {
      for (let x = Math.floor(bounds.min.x / spacing); x < Math.ceil(bounds.max.x / spacing); x++) {
        const id = `grove:${x},${z}`;
        const random = randomAt(`${seed}/vegetation/${id}`);
        const town = (x + .5) * spacing >= TOWN.west && (x + .5) * spacing <= TOWN.east;
        // Denser groves after the owner's "too little infill" review. Raising
        // the acceptance threshold only adds sites: every previously accepted
        // cell keeps its random stream, model and position.
        const centerX = (x + .5) * spacing, centerZ = (z + .5) * spacing;
        const rural = centerX >= EAST_ISLAND.west;
        const grove = Math.sin(centerX*.035)*Math.cos(centerZ*.043) > .34;
        const eastChance = grove ? .78 : Math.abs(centerZ-eastRoadCenter(centerX)) < 30 ? .32 : .11;
        if (random() > (rural ? eastChance : town ? .96 : .7)) continue;
        const kind = random();
        const model = VEGETATION_MODELS[kind < .63 ? 0 : kind < .82 ? 1 : 2];
        const scale = model === VEGETATION_MODELS[0] ? .76 + .34 * random() : 1.15 + .65 * random();
        const yaw = random() * Math.PI * 2;
        // A few independent samples avoid bare curved road edges without
        // pushing plants into paths. A fixed inset keeps adjacent canopies
        // apart. Decide the candidate before testing ownership of its origin.
        for (let attempt = 0; attempt < 4; attempt++) {
          const origin = { x: (x + .28 + .44 * random()) * spacing, z: (z + .28 + .44 * random()) * spacing };
          const candidate = planting(id, model, origin, scale, yaw);
          if (!isVegetationFootprintClear(candidate.clearance)
            || garden.some(other => intersects(other.clearance, candidate.clearance))) continue;
          if (owns(bounds, origin)) plants.push(candidate);
          break;
        }
      }
    }
    return plants;
  };
}
