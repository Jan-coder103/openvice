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
