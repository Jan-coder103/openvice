import { ISLAND_PLACEMENT_GRID_SIZE, isVegetationFootprintClear, sampleIsland, sampleLocalRoads, surfaceAt } from './island.ts';
import { createSceneryPlan } from './scenery.ts';
import { createVegetationPlanner } from './vegetation.ts';
import type { Bounds } from './island.ts';
import type { VehicleDefinition, VehiclePose } from '../vehicles/index.ts';

const seats = [{ id: 'driver', role: 'driver' }, { id: 'passenger', role: 'passenger' }] as const;
export const LAND_CARS = [
  { id: 'minivan', medium: 'land', model: 'family-minivan-924de0', size: [2.415, 1.84, 5], seats },
  { id: 'pickup', medium: 'land', model: 'suburban-pickup-truck-d15ea2', size: [2, 1.9, 5.6], seats },
  { id: 'delivery-van', medium: 'land', model: 'boxy-delivery-van-a3ceae', size: [2.08, 2.9, 6], seats },
] as const satisfies readonly VehicleDefinition<'land'>[];
/** F043 uses its own handling; it never enters the ordinary traffic catalog. */
export const SPORT_BIKE = { id: 'sport-bike', medium: 'land', model: 'codex-sport-motorbike',
  size: [.97, 1.38, 2.10], seats: [{ id: 'driver', role: 'driver' }] } as const satisfies VehicleDefinition<'land'>;
/** D-138: ambient service traffic and cyclists; never parked or driveable. */
export const SERVICE_VEHICLES = [
  { id: 'garbage-truck', medium: 'land', model: 'garbage-truck-a7ffbf', size: [2.6, 3.4, 8], seats },
  { id: 'city-bus', medium: 'land', model: 'city-bus-49fd97', size: [2.5, 3.2, 11], seats },
  { id: 'ambulance', medium: 'land', model: 'ambulance-van-29919a', size: [2.2, 2.9, 6], seats },
  { id: 'bicycle', medium: 'land', model: 'city-bicycle-5b67d1', size: [.6, 1.1, 1.8], seats },
] as const satisfies readonly VehicleDefinition<'land'>[];
export const TRAFFIC_VEHICLES = [...LAND_CARS, ...SERVICE_VEHICLES] as const;
/** F118: the hospital ambulance is a driveable mission vehicle. */
export const AMBULANCE = SERVICE_VEHICLES[2];
/** F126: the yard cruiser at police HQ is driveable loot. */
export const CRUISER = { id: 'police-cruiser', medium: 'land',
  model: 'police-cruiser-a2d25e', size: [1.76, 1.52, 4.33], seats } as const satisfies VehicleDefinition<'land'>;
export const CRUISER_ID = 'courthouse:cruiser';
type Car = typeof LAND_CARS[number] | typeof SPORT_BIKE;
export type ParkingModel = Car['model'];
type Point = { readonly x: number; readonly z: number };
export interface ParkingSite {
  readonly id: string;
  readonly definition: Car;
  readonly pose: VehiclePose;
  readonly scale: number;
  readonly pad: readonly Point[];
  readonly body: readonly Point[];
  readonly bounds: Bounds;
  readonly approach: Point;
}
const scale = .84;
const bodyY = .027;
const overlaps = (a: Bounds,b: Bounds): boolean => a.min.x < b.max.x && a.max.x > b.min.x
  && a.min.z < b.max.z && a.max.z > b.min.z;
const extent = (corners: readonly Point[]): Bounds => ({ min: {
  x: Math.min(...corners.map(p => p.x)), z: Math.min(...corners.map(p => p.z)),
}, max: { x: Math.max(...corners.map(p => p.x)), z: Math.max(...corners.map(p => p.z)) } });
function rectangle(x: number, z: number, yaw: number, width: number, length: number): readonly Point[] {
  return [[-width,-length],[width,-length],[width,length],[-width,length]].map(([u,v]) => ({
    x: x + u! * Math.cos(yaw) + v! * Math.sin(yaw), z: z - u! * Math.sin(yaw) + v! * Math.cos(yaw),
  }));
}
function singleOwner(b: Bounds): boolean {
  const size = ISLAND_PLACEMENT_GRID_SIZE;
  const x = Math.floor(b.min.x / size), z = Math.floor(b.min.z / size);
  return b.max.x <= (x + 1) * size - .12 && b.max.z <= (z + 1) * size - .12
    && b.min.x >= x * size + .12 && b.min.z >= z * size + .12;
}

/** One bounded set of paved roadside bays. Nothing is placed on lanes, sidewalks,
 * approaches, other scenery, plants, or within multi-owner tile seams. */
export function createParkingPlan(seed: string, night = false, extraClear?: (bounds: Bounds, position: Point) => boolean) {
  const plants = createVegetationPlanner(seed);
  const scenery = createSceneryPlan(seed);
  const sites: ParkingSite[] = [];
  const anchors = [-333,-294,-79,83,195,216,232,256,300,326,316];
  if (night) anchors.push(-314,-272,-53,105,183,228,254,283,311,347);
  for (const [region, anchor] of anchors.entries()) {
    const bike = region === 10, extra = region >= 11;
    const definition = bike ? SPORT_BIKE : LAND_CARS[extra ? region % 2 : region % LAND_CARS.length]!;
    const siteScale = bike ? 1 : scale;
    const [width, , length] = definition.size.map(d => d * siteScale);
    const halfWidth = width! / 2, halfLength = length! / 2;
    search: for (const offset of [0,-2,2,-4,4,-6,6,-8,8,10,-10]) {
      const x = anchor + offset;
      const roads = sampleLocalRoads(x);
      for (let lane = 0; lane < roads.length; lane++) {
        const road = roads[lane]!;
        if (surfaceAt({ x, z: road }) !== 'asphalt') continue;
        const forward = sampleLocalRoads(x + .25)[lane];
        const back = sampleLocalRoads(x - .25)[lane];
        if (forward === undefined || back === undefined) continue;
        const yaw = Math.atan2(1, (forward - back) / .5);
        for (const side of [-1, 1]) {
          // Follow the outward verge across asphalt then sidewalk to grass.
          let edge = 2;
          for (; edge <= 12; edge += .25) {
            if (surfaceAt({ x, z: road + side * edge }) === 'grass') break;
          }
          if (edge > 10) continue;
          for (const setback of [2.1, 2.6, 3.1, 3.6]) {
            const z = road + side * (edge + setback);
            const pad = rectangle(x,z,yaw,halfWidth + .55,halfLength + .7);
            const bounds = extent(pad);
            const buffer = { min: { x:bounds.min.x-.3,z:bounds.min.z-.3 }, max: { x:bounds.max.x+.3,z:bounds.max.z+.3 } };
            const sample = { min:{ x:x-8,z:z-8 }, max:{ x:x+8,z:z+8 } };
            const approach = { x, z: road + side * Math.max(0,edge-.5) };
            if (!singleOwner(bounds) || !isVegetationFootprintClear(buffer) ||
              (extra && (Math.abs(z - sampleIsland(x).spine) < 20 || extraClear?.(buffer,{x,z}) === false))
              || surfaceAt(approach) !== 'concrete'
              || sites.some(site => overlaps(site.bounds, buffer))
              || plants(sample).some(plant => overlaps(plant.clearance, buffer))
              || scenery.inTile(sample).some(item => overlaps(item.bounds, buffer))) continue;
            const pose: VehiclePose = { position: [x, bodyY, z], yaw: (side < 0 ? yaw + Math.PI : yaw) + (bike ? Math.PI : 0) };
            sites.push({ id: `${extra ? 'overnight' : 'parked'}:${region + 1}`, definition, pose, scale: siteScale, pad,
              body: rectangle(x,z,yaw,halfWidth,halfLength), bounds, approach });
            break search;
          }
        }
      }
    }
  }
  const standard = sites.filter(site => site.id.startsWith('parked:'));
  return { sites: standard, inTile: (tile: Bounds) => standard.filter(site => overlaps(tile, site.bounds)),
    overnight: sites.filter(site => site.id.startsWith('overnight:')) };
}
