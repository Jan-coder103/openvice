import type { VehicleDefinition } from '../vehicles/index.ts';
import { AIRCRAFT_GROUND } from '../vehicles/aircraft.ts';
import type { Bounds } from './island.ts';

export const HELICOPTER = { id: 'helicopter', medium: 'air', model: 'helicopter-9d1986',
  size: [6, 3.05, 10.5], seats: [{ id: 'driver', role: 'driver' }] } as const satisfies VehicleDefinition<'air'>;
export const HELICOPTER_ID = 'air:helicopter';
export const HELICOPTER_SCALE = .75;
export const HELIPADS = [{ x: 20, z: 15 }, { x: 260, z: -80 }] as const;
export const HELIPAD_RADIUS = 6;
export const HELICOPTER_SPAWN = { ...HELIPADS[0], y: AIRCRAFT_GROUND, yaw: 0,
  speed: 0, verticalSpeed: 0, grounded: true } as const;
export const HELICOPTER_APPROACH = { x: HELICOPTER_SPAWN.x - 4.3, z: HELICOPTER_SPAWN.z };

export function helipadAt(x: number, z: number): number | null {
  return HELIPADS.some(p => Math.hypot(x - p.x, z - p.z) <= 2.8) ? AIRCRAFT_GROUND : null;
}

export function intersectsHelipad(bounds: Bounds): boolean {
  return HELIPADS.some(p => bounds.min.x < p.x + 8 && bounds.max.x > p.x - 8
    && bounds.min.z < p.z + 8 && bounds.max.z > p.z - 8);
}

export const HELIPAD_MARKINGS = HELIPADS.flatMap(p => [
  { ...p, width: 12, length: 12, yaw: 0, color: '#596267', height: .021 },
  { x: p.x - 1.3, z: p.z, width: .55, length: 4, yaw: 0, color: '#f5ead1', height: .027 },
  { x: p.x + 1.3, z: p.z, width: .55, length: 4, yaw: 0, color: '#f5ead1', height: .027 },
  { ...p, width: 2.6, length: .55, yaw: 0, color: '#f5ead1', height: .027 },
]);
