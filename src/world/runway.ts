import { AIRCRAFT_GROUND } from '../vehicles/aircraft.ts';
import { initialPlaneState } from '../vehicles/plane.ts';
import type { VehicleDefinition } from '../vehicles/index.ts';
import type { Bounds, Point } from './island.ts';

const center = { x: -20, z: -90 } as const;
const yaw = 110 * Math.PI / 180;
const sx = Math.sin(yaw), cz = Math.cos(yaw);
const halfLength = 62, halfWidth = 8;

/** F045: a compact airstrip on the existing grass north of the central side road. */
export function runwayPosition(along: number, across: number): Point {
  return { x: center.x + along * sx + across * cz, z: center.z + along * cz - across * sx };
}

export function runwayCoordinates(x: number, z: number) {
  const dx = x - center.x, dz = z - center.z;
  return { along: dx * sx + dz * cz, across: dx * cz - dz * sx };
}

function runwayBounds(length: number, width: number): Bounds {
  const x = length * Math.abs(sx) + width * Math.abs(cz);
  const z = length * Math.abs(cz) + width * Math.abs(sx);
  return { min: { x: center.x - x, z: center.z - z }, max: { x: center.x + x, z: center.z + z } };
}

export const PLANE_RUNWAY = { center, yaw, halfLength, halfWidth, elevation: 0,
  bounds: runwayBounds(halfLength, halfWidth), spawn: { ...runwayPosition(-51, 0), yaw } } as const;

/** The wheels use the underlying level island ground, not the thin painted overlay. */
export function runwayAt(x: number, z: number): number | null {
  const { along, across } = runwayCoordinates(x,z);
  return Math.abs(along) <= halfLength - 4 && Math.abs(across) <= halfWidth - 4
    ? PLANE_RUNWAY.elevation : null;
}

/** Separating axes for plant canopies and other AABBs against the rotated strip. */
export function intersectsRunway(bounds: Bounds, margin = 0): boolean {
  const length = halfLength + margin, width = halfWidth + margin;
  const extent = runwayBounds(length, width);
  if (bounds.min.x > extent.max.x || bounds.max.x < extent.min.x
    || bounds.min.z > extent.max.z || bounds.max.z < extent.min.z) return false;
  const { along, across } = runwayCoordinates((bounds.min.x + bounds.max.x) / 2, (bounds.min.z + bounds.max.z) / 2);
  const dx = (bounds.max.x - bounds.min.x) / 2, dz = (bounds.max.z - bounds.min.z) / 2;
  return Math.abs(along) <= length + dx * Math.abs(sx) + dz * Math.abs(cz)
    && Math.abs(across) <= width + dx * Math.abs(cz) + dz * Math.abs(sx);
}


export const PLANE = { id: 'light-plane', medium: 'air', model: 'single-engine-light-aircraft-24478f',
  size: [8.2, 2.2, 7.7], seats: [{ id: 'driver', role: 'driver' }] } as const satisfies VehicleDefinition<'air'>;
export const PLANE_ID = 'air:plane';
export const PLANE_SCALE = .75;
export const PLANE_APPROACH = runwayPosition(-51, -5.3);
export const PLANE_SPAWN = initialPlaneState(PLANE_RUNWAY.spawn.x, AIRCRAFT_GROUND, PLANE_RUNWAY.spawn.z, yaw);
export const RUNWAY_MARKINGS = [
  { ...center, width: 16, length: 124, yaw, color: '#596267', height: .035 },
  ...[-1, 1].map(side => ({ ...runwayPosition(0, side * 7.55), width: .3, length: 120, yaw, color: '#f5ead1', height: .04 })),
  ...Array.from({ length: 11 }, (_, i) => ({ ...runwayPosition(-50 + i * 10, 0), width: .38, length: 4, yaw,
    color: '#f5ead1', height: .04 })),
  ...[-1, 1].flatMap(end => [-2.4, -1.2, 1.2, 2.4].map(across =>
    ({ ...runwayPosition(end * 57, across), width: .48, length: 4, yaw, color: '#f5ead1', height: .04 }))),
];
