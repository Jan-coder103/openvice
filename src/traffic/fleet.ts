import type { VehicleDefinition } from '../vehicles/index.ts';

/**
 * F148 shared traffic fleet: one model/variant policy for original
 * and city traffic. Variants 0-2 are ordinary cars, 3-6 service
 * types that need no route concept (garbage truck, bus as ambient
 * traffic, ambulance, bicycle). Bus lines/taxi routing stay issue
 * #204; a city bus here is ambient traffic only.
 */
const seats = [{ id: 'driver', role: 'driver' }, { id: 'passenger', role: 'passenger' }] as const;
export const LAND_CARS = [
  { id: 'minivan', medium: 'land', model: 'family-minivan-924de0', size: [2.415, 1.84, 5], seats },
  { id: 'pickup', medium: 'land', model: 'suburban-pickup-truck-d15ea2', size: [2, 1.9, 5.6], seats },
  { id: 'delivery-van', medium: 'land', model: 'boxy-delivery-van-a3ceae', size: [2.08, 2.9, 6], seats },
] as const satisfies readonly VehicleDefinition<'land'>[];
/** Ambient service traffic and cyclists; never parked or driveable. */
export const SERVICE_VEHICLES = [
  { id: 'garbage-truck', medium: 'land', model: 'garbage-truck-a7ffbf', size: [2.6, 3.4, 8], seats },
  { id: 'city-bus', medium: 'land', model: 'city-bus-49fd97', size: [2.5, 3.2, 11], seats },
  { id: 'ambulance', medium: 'land', model: 'ambulance-van-29919a', size: [2.2, 2.9, 6], seats },
  { id: 'bicycle', medium: 'land', model: 'city-bicycle-5b67d1', size: [.6, 1.1, 1.8], seats },
] as const satisfies readonly VehicleDefinition<'land'>[];
export const TRAFFIC_VEHICLES = [...LAND_CARS, ...SERVICE_VEHICLES] as const;

/**
 * Visible driver/rider seat per variant, measured from the GLB
 * cabin/glass geometry (world units at the .84 traffic art scale):
 * `side` is the left-seat offset, `forward` the seat centre along
 * the body, `footY` the seated root height so the head sits inside
 * the glass band under the roof. Bus/truck cabs sit at the front
 * (glass z +2.2..+3.9 / windshield at +5.5 model units), the
 * pickup cab amidships, the bicycle saddle behind centre. A single
 * generic offset put bus/truck drivers in the cargo area and the
 * minivan head through the roof.
 */
export type DriverSeat = { readonly side: number; readonly forward: number;
  readonly footY: number; readonly riding?: true };
export const TRAFFIC_DRIVER_SEATS: readonly DriverSeat[] = [
  { side: -.37, forward: .55, footY: .26 },   // minivan
  { side: -.34, forward: .08, footY: .30 },   // pickup
  { side: -.38, forward: 1.30, footY: .50 },  // delivery van
  { side: -.48, forward: 2.39, footY: .72 },  // garbage truck
  { side: -.45, forward: 3.82, footY: .78 },  // city bus
  { side: -.40, forward: 1.30, footY: .55 },  // ambulance
  { side: 0, forward: -.21, footY: .52, riding: true }, // bicycle
];

/**
 * Deterministic variant roll shared by both runtimes: service types
 * join the mix, more often in dense areas (downtown / dense zone).
 */
export function trafficVariant(seed: number, dense: boolean, fallbackSeed = seed): number {
  const roll = ((seed % 100) + 100) % 100;
  return roll < (dense ? 12 : 5) ? 4
    : roll < (dense ? 20 : 9) ? 3
    : roll < (dense ? 26 : 12) ? 5
    : roll < (dense ? 32 : 16) ? 6
    : Math.abs(Math.floor(fallbackSeed)) % 3;
}
