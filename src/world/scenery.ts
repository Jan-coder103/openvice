import { BUS_SHELTERS, busShelterPads } from './bus-stops.ts';
import { FUEL_PUMP_OFFSET } from './building-art.ts';
import type { FoodModel } from './food-display.ts';
import type { ParkingModel } from './parking.ts';
import { CURB_HEIGHT, DISTRICT_BUILDINGS, DOCK, PROMENADE, curbHeightAt, getTrafficLanePaths, isInsideBuildingSolid, sampleIsland, surfaceAt, isVegetationFootprintClear, ISLAND_PLACEMENT_GRID_SIZE } from './island.ts';
import { createVegetationPlanner } from './vegetation.ts';
import { CONSTRUCTION } from './construction.ts';
import { PORTSIDE_PLACEMENTS } from './portside.ts';
import { COAST_GUARD_PLACEMENTS } from './coast-guard.ts';
import { VILLAGE_PLACEMENTS } from './village.ts';
import { COURTHOUSE_PLACEMENTS } from './courthouse.ts';
import { PALM_RIDGE_PLACEMENTS } from './palm-ridge.ts';
import { RESERVOIR_PLACEMENTS } from './reservoir.ts';
import { CIVIC } from './civic-square.ts';
import { LIFEGUARD } from './lifeguard.ts';
import type { Bounds } from './island.ts';
import type { BuildingPlot } from './district.ts';

const models = {
  ranch: 'single-storey-ranch-house-3880ea', shop: 'one-storey-shop-row-83c958',
  pump: 'globe-gas-pump-b8e80d',
  boardwalk: 'boardwalk-deck-run-c1f678', pier: 'pier-head-platform-63662b',
  chair: 'striped-deck-chair-70b506', tide: 'tide-post-11a866',
  crate: 'fish-crate-3c3f7b', bench: 'wooden-bench-661da4', sign: 'street-sign-post-c621b4',
} as const;
export type SceneryModel = typeof models[keyof typeof models] | ParkingModel | FoodModel | 'small-fishing-boat-4ac0e3' | 'codex-jet-ski' | 'bottle-ca0f79' | 'coffee-cup-90be67' | 'helicopter-9d1986' | 'single-engine-light-aircraft-24478f' | 'police-cruiser-a2d25e' | 'traffic-light-5e5ae6' | 'food-truck-3c4e0e' | 'garbage-truck-a7ffbf' | 'city-bus-49fd97'
  | 'ambulance-van-29919a' | 'city-bicycle-5b67d1' | 'park-bench-dc8b62' | 'fire-hydrant-b68b17'
  | 'bus-shelter-f786b4' | 'lifeguard-tower-183c37'
  | 'cargo-forklift-91f591' | 'crash-barrier-run-b47d1d' | 'lifting-barrier-arm-64a343'
  | 'boxy-delivery-van-a3ceae' | 'suburban-pickup-truck-d15ea2'
  | 'colonial-house-d6f8fd' | 'split-level-house-40fe1a' | 'modern-cube-house-453bc4'
  | 'shopfront-house-43d94d' | 'corner-shop-5aec8c';
type Trim = 'deck';
/** Local-frame collision box: offset/half extents in model metres
 * (u along local +X, v along local +Z), base/height above placement Y. */
export interface ScenerySolid {
  readonly offset: readonly [number, number];
  readonly halfExtents: readonly [number, number];
  readonly base: number;
  readonly height: number;
}
export interface SceneryPlacement {
  readonly id: string;
  readonly model: SceneryModel;
  readonly position: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
  readonly yaw: number;
  readonly bounds: Bounds;
  readonly trim?: Trim;
  readonly replaces?: true;
  readonly optional?: true;
  readonly staticBatch?: string;
  /** Dynamic vehicle art: moveVehicle may follow the physics pose. */
  readonly movable?: true;
  readonly solids?: readonly ScenerySolid[];
}
type Triple = SceneryPlacement['position'];
const bounds = (x1: number, x2: number, z1: number, z2: number): Bounds => ({
  min: { x: x1, z: z1 }, max: { x: x2, z: z2 },
});
const around = (x: number, z: number, radius: number) => bounds(x-radius, x+radius, z-radius, z+radius);
const overlap = (a: Bounds, b: Bounds) => a.min.x < b.max.x && a.max.x > b.min.x
  && a.min.z < b.max.z && a.max.z > b.min.z;

const ranchLots = new Set(['harbor-west-1', 'harbor-west-3', 'harbor-west-5', 'harbor-east-4',
  'harbor-east-6', 'north-back-2', 'south-front-2', 'central-2', 'western-1']);
function building(plot: BuildingPlot): SceneryPlacement[] {
  const { id, kind, center: { x, z }, width, depth, side } = plot;
  // The GLB entrances face local +Z; plot front faces local -Z.
  const yaw = side > 0 ? Math.PI : 0;
  if (kind === 'house' && ranchLots.has(id)) return [{ id, model: models.ranch, yaw,
    position: [x, 0, z + side * depth * .065], scale: [.86 * width / 12, .76, .73 * depth / 6.2],
    bounds: plot.bounds, replaces: true }];
  if (kind === 'shop') return [{ id, model: models.shop, yaw,
    position: [x, 0, z + side * depth * .07], scale: [.92 * width / 12, .88, .78 * depth / 8],
    bounds: plot.bounds, replaces: true }];
  if (kind === 'fuel-station') return [-1, 1].map((s, i) => {
    const px = x + side * s * width * FUEL_PUMP_OFFSET.x, pz = z + side * depth * FUEL_PUMP_OFFSET.z;
    return { id: `fuel-station:pump-${i}`, model: models.pump, yaw,
      position: [px, .23, pz], scale: [1.46, .67, 1.22],
      bounds: around(px, pz, 1.15), replaces: true };
  });
  return [];
}

function dock(): SceneryPlacement[] {
  const { center, west, east, headWest, headEast, tip, shoulder } = DOCK;
  const top = .074, base = top - 1.2;
  // Follow the authored span between rails. Keep the angled shore seam and
  // all original safety rails. Only use the timber under each model's rail.
  const shore = Math.min(sampleIsland(west).bay, sampleIsland(east).bay) - .16;
  const length = (shore - shoulder) / 4;
  return [
    ...Array.from({ length: 4 }, (_, i): SceneryPlacement => {
      const z = shoulder + i * length;
      return { id: `dock:boardwalk-${i}`, model: models.boardwalk, trim: 'deck', yaw: 0,
        position: [center, base, z + length / 2], scale: [(east - west) / 4, 1, length / 4],
        bounds: bounds(west, east, z, z + length) };
    }),
    { id: 'dock:pier-head', model: models.pier, trim: 'deck', yaw: 0,
      position: [center, base, (tip + shoulder) / 2], scale: [(headEast-headWest)/4, 1, (shoulder-tip)/4],
      bounds: bounds(headWest, headEast, tip, shoulder) },
  ];
}

const prop = (id: string, model: SceneryModel, position: Triple, radius: number, yaw = 0): SceneryPlacement =>
  ({ id, model, position, yaw, scale: [1,1,1], bounds: around(position[0], position[2], radius) });

// Collision-bearing street furniture is never `optional`: an invisible
// bench or shelter on balanced/low tiers must not stay a solid wall.
// Dimensions are the GLB bounds (park bench 1.8 x .74 x .93 m, wooden
// bench 1.6 x .50 x .86 m, shelter 4 x 1.9 x 2.6 m, open side local +Z).
const benchSolids = (model: SceneryModel): readonly ScenerySolid[] => [{
  offset: [0, 0],
  halfExtents: model === 'park-bench-dc8b62' ? [.88, .34] : [.78, .24],
  base: 0, height: model === 'park-bench-dc8b62' ? .92 : .86,
}];
// Back wall, both side walls and the roof; the +Z entrance and the
// interior stay walkable.
const shelterSolids: readonly ScenerySolid[] = [
  { offset: [0, -.88], halfExtents: [2, .07], base: 0, height: 2.6 },
  { offset: [-1.93, 0], halfExtents: [.07, .95], base: 0, height: 2.6 },
  { offset: [1.93, 0], halfExtents: [.07, .95], base: 0, height: 2.6 },
  { offset: [0, 0], halfExtents: [2, .95], base: 2.35, height: .25 },
];
const withSolids = (placement: SceneryPlacement): SceneryPlacement =>
  placement.model === 'bus-shelter-f786b4' ? { ...placement, solids: shelterSolids }
    : placement.model === 'park-bench-dc8b62' || placement.model === models.bench
      ? { ...placement, solids: benchSolids(placement.model) } : placement;

/** World-space fixed cuboids for one placement's solids. */
export function scenerySolidBoxes(placement: SceneryPlacement) {
  const [x, y, z] = placement.position;
  const cos = Math.cos(placement.yaw), sin = Math.sin(placement.yaw);
  return (placement.solids ?? []).map(solid => ({
    position: {
      x: x + solid.offset[0] * cos + solid.offset[1] * sin,
      y: y + solid.base + solid.height / 2,
      z: z - solid.offset[0] * sin + solid.offset[1] * cos,
    },
    halfExtents: { x: solid.halfExtents[0], y: solid.height / 2, z: solid.halfExtents[1] },
    yaw: placement.yaw,
  }));
}

// Favor the largest group that actually shares a tile. The key partitions
// rendering only: every intersecting tile still references its placements.
function groupStaticScenery(placements: readonly SceneryPlacement[]): SceneryPlacement[] {
  const size = ISLAND_PLACEMENT_GRID_SIZE;
  const candidates = new Map<string, SceneryPlacement[]>();
  for (const p of placements) {
    if ((!p.replaces && p.trim !== 'deck') || p.optional) continue;
    const { min, max } = p.bounds;
    for (let x = Math.floor(min.x / size); x < Math.ceil(max.x / size); x++) {
      for (let z = Math.floor(min.z / size); z < Math.ceil(max.z / size); z++) {
        const key = `${p.model}:${p.trim ?? 'full'}@${x},${z}`;
        const group = candidates.get(key);
        if (group) group.push(p);
        else candidates.set(key, [p]);
      }
    }
  }
  const assigned = new Map<string, string>();
  for (const [key, members] of [...candidates].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'en'))) {
    const free = members.filter(p => !assigned.has(p.id));
    if (free.length > 1) for (const p of free) assigned.set(p.id, key);
  }
  return placements.map(p => {
    const staticBatch = assigned.get(p.id);
    return staticBatch ? { ...p, staticBatch } : p;
  });
}

/** A small authored visual pass; not a new physics or level-generation layer. */
export function createSceneryPlan(seed: string) {
  const planting = createVegetationPlanner(seed);
  const props: SceneryPlacement[] = [
    // Water side of the original walkable rails; the deck access stays empty.
    prop('dock:tide-gauge', models.tide, [DOCK.east + .43, -.35, -222], .3),
    { ...prop('dock:catch', models.crate, [DOCK.headEast - .65, .075, DOCK.tip + .7], .38, .2), optional: true },
  ];
  const chairs = [285, 287, 289].map((x, i) => prop(`beach:chair-${i}`, models.chair,
    [x, .012, sampleIsland(x).ocean - 4.5], .56, .12 + i * .12));
  for (const chair of chairs) {
    const { min, max } = chair.bounds;
    if ([min.x,max.x].every(x => [min.z,max.z].every(z => surfaceAt({ x,z }) === 'sand'))) props.push({ ...chair, optional: true });
  }
  for (const lots of [
    { id: 'district:bench', model: models.bench, radius: 1.03, sites: [[303,-206],[300,-207],[300,-196],[327,-205]] },
    { id: 'district:sign', model: models.sign, radius: .49, sites: [[320,-207],[326,-207],[322,-199],[332,-204]] },
  ] as const) {
    for (const [x,z] of lots.sites) {
      const candidate = prop(lots.id, lots.model, [x, .012, z], lots.radius, .13);
      const near = planting(around(x, z, 5));
      if (!isVegetationFootprintClear(candidate.bounds) || near.some(p => overlap(p.clearance, candidate.bounds))) continue;
      props.push(withSolids(candidate));
      break;
    }
  }
  // F092 promenade benches face the water; signs mark both band ends.
  for (const item of PROMENADE.furniture) {
    if (item.kind === 'lamp') continue;
    const bench = item.kind === 'bench';
    const placement = prop(item.id, bench ? models.bench : models.sign,
      [item.position.x, .012, item.position.z], bench ? 1.03 : .49, item.yaw);
    props.push(withSolids(placement));
  }
  // F104 square and park benches face the fountain and paths; signs mark
  // the entrances. Lamps are street-light sites, not scenery.
  for (const item of CIVIC.furniture) {
    if (item.kind === 'lamp') continue;
    const benchItem = item.kind === 'bench';
    const placement = prop(item.id, benchItem ? models.bench : models.sign,
      [item.position.x, .012, item.position.z], benchItem ? 1.03 : .49, item.yaw);
    props.push(withSolids(placement));
  }
  // D-138 street furniture: park benches, hydrants and bus shelters on
  // concrete sidewalk spots beside the lanes, spaced so tiles stay light.
  const furniture: SceneryPlacement[] = [];
  const kinds = [
    { id: 'street:bench', model: 'park-bench-dc8b62', spacing: 260, radius: 1, halfDepth: .37 },
    { id: 'street:hydrant', model: 'fire-hydrant-b68b17', spacing: 320, radius: .45, halfDepth: .26 },
  ] as const;
  for (const kind of kinds) {
    let placed = 0;
    for (const path of getTrafficLanePaths()) {
      if (path.kind === 'connector') continue;
      let travelled = 0, next = kind.spacing * .37;
      for (let i = 1; i < path.points.length; i++) {
        const a = path.points[i-1]!, b = path.points[i]!;
        const length = Math.hypot(b.x-a.x, b.z-a.z);
        while (next <= travelled + length) {
          const t = length === 0 ? 0 : (next-travelled)/length;
          const dx = (b.x-a.x)/(length||1), dz = (b.z-a.z)/(length||1);
          const cx = a.x+(b.x-a.x)*t, cz = a.z+(b.z-a.z)*t;
          for (const side of [1,-1]) {
            const spot = [3.2,4.2,5.2,6.2,7.2,8.2].map(off => ({ x: cx-dz*off*side, z: cz+dx*off*side }))
              .find(p => surfaceAt(p) === 'concrete' && !isInsideBuildingSolid(p, kind.radius)
                // A bench lies along the road: both ends stay on concrete,
                // clear of junction mouths and driveway crossings.
                && (kind.id !== 'street:bench' || [-.85, .85].every(d =>
                  surfaceAt({ x: p.x + dx * d, z: p.z + dz * d }) === 'concrete'))
                && furniture.every(f => Math.hypot(f.position[0]-p.x, f.position[2]-p.z) >= 34));
            if (!spot) continue;
            // The bench length runs along local X and its seat faces
            // local +Z, so yaw = travel yaw + side * 90 degrees puts the
            // length parallel to the road and the seat toward the
            // carriageway. (The old travel-parallel yaw laid the 1.8 m
            // bench across the 1.65 m sidewalk and blocked it; owner
            // feedback 2026-12-17.) On a raised sidewalk the piece also
            // moves to the back edge, leaving the walking strip in front
            // of it clear; quay/plaza concrete keeps its spot.
            const away = { x: -dz * side, z: dx * side };
            let at = spot;
            if (curbHeightAt(spot) > 0) {
              let edge = 0;
              for (let d = .05; d <= 2; d += .05) {
                const probe = { x: spot.x + away.x * d, z: spot.z + away.z * d };
                if (curbHeightAt(probe) <= 0 || surfaceAt(probe) !== 'concrete'
                  || isInsideBuildingSolid(probe, kind.radius)) break;
                edge = d;
              }
              if (edge < 2) {
                const shift = Math.max(-.6, edge - kind.halfDepth);
                at = { x: spot.x + away.x * shift, z: spot.z + away.z * shift };
              }
            }
            // Stand on the raised sidewalk top; quay/plaza concrete keeps
            // its authored grade.
            const groundY = curbHeightAt(at) > 0 ? .032 + CURB_HEIGHT : .07;
            const placedProp = prop(`${kind.id}:${placed++}`, kind.model, [at.x,groundY,at.z],
              kind.radius, Math.atan2(dx,dz) + side * Math.PI / 2);
            furniture.push(kind.id === 'street:bench' ? withSolids(placedProp)
              : { ...placedProp, optional: true });
            break;
          }
          next += kind.spacing;
        }
        travelled += length;
      }
    }
  }
  // F111 lifeguard tower: authored post on the south beach, facing the
  // water; streamed with its tile and solid via island.ts, not optional.
  props.push({ id: 'beach:lifeguard-tower', model: 'lifeguard-tower-183c37',
    position: [LIFEGUARD.center.x, .012, LIFEGUARD.center.z], scale: [1, 1, 1],
    yaw: LIFEGUARD.yaw, bounds: LIFEGUARD.bounds });
  props.push(...CONSTRUCTION.flatMap(site=>site.placements));
  props.push(...PORTSIDE_PLACEMENTS);
  // F124: staff cars + standby ambulance on the visitor lot.
  props.push(...COAST_GUARD_PLACEMENTS);
  // F125: reserve-model village houses and corner shop.
  props.push(...VILLAGE_PLACEMENTS);
  // F126: static yard cruisers and visitor cars.
  props.push(...COURTHOUSE_PLACEMENTS);
  // F127: summit benches (sittable) and visitor cars at the foot.
  props.push(...PALM_RIDGE_PLACEMENTS.map(withSolids));
  // F128: crest/jetty benches (sittable) and visitor cars.
  props.push(...RESERVOIR_PLACEMENTS.map(withSolids));
  // F118: hospital ambulance is a dynamic mission vehicle (main.ts).
  // The GLB runs along local X, with its open side along local +Z.
  // Shelters sit on their own pads behind the continuous sidewalk.
  const shelters: SceneryPlacement[] = BUS_SHELTERS.map((stop,i) => {
    const pad=busShelterPads[i]!;
    return { ...withSolids(prop(stop.id,'bus-shelter-f786b4',[stop.x,.032,stop.z],2.3,stop.yaw)),
      bounds:bounds(Math.min(...pad.map(p=>p.x)),Math.max(...pad.map(p=>p.x)),
        Math.min(...pad.map(p=>p.z)),Math.max(...pad.map(p=>p.z))),
    };
  });
  const placements = groupStaticScenery([...DISTRICT_BUILDINGS.flatMap(building), ...dock(), ...props,
    ...furniture, ...shelters]);
  // Every overlapped cell references the same placement. It survives a seam
  // as long as any one of those cells is still resident.
  const changes = new Set(placements.filter(p => p.replaces).map(p => p.id));
  return { changes, placements, inTile: (tile: Bounds) => placements.filter(p => overlap(tile, p.bounds)) };
}
