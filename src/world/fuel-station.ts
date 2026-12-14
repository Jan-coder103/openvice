import { DISTRICT_BUILDINGS } from './island.ts';
import { FUEL_CANOPY, FUEL_PUMP_OFFSET } from './building-art.ts';
import { box } from './room-boxes.ts';
import type { Point } from './island.ts';

const station = DISTRICT_BUILDINGS.find(plot => plot.kind === 'fuel-station')!;

const { x, z } = station.center;
const { depth, width, side } = station;
const roofFront = z + side * depth * FUEL_CANOPY.front;
const roofBack = z + side * depth * FUEL_CANOPY.back;

/** The shared forecourt leaves clearance at both pumps for a full-size van. */
export const FUEL_BAY = Object.freeze({ x,
  z: z + side * depth * FUEL_PUMP_OFFSET.z,
  halfWidth: 3.55, halfDepth: 2.45 });
export const FUEL_BAY_MARKS = [-1, 1].flatMap(side => [
  box('#ead48c', FUEL_BAY.x + side * FUEL_BAY.halfWidth, FUEL_BAY.z, .105, FUEL_BAY.halfDepth * 2, .004, false, .084),
  box('#ead48c', FUEL_BAY.x + side * (FUEL_BAY.halfWidth - .38), FUEL_BAY.z + FUEL_BAY.halfDepth, .86, .105, .004, false, .084),
]).map(mark=>({...mark,part:'paint' as const}));

export function isUnderFuelCanopy(point: Point & { readonly y: number }, translucent = false): boolean {
  const edge = translucent ? .20 : 0;
  return point.y < FUEL_CANOPY.underside &&
    Math.abs(point.x - x) <= width * FUEL_CANOPY.halfWidth + edge &&
    point.z >= Math.min(roofFront, roofBack) - edge && point.z <= Math.max(roofFront, roofBack) + edge;
}

export function isAtFuelBay(point: Point, velocity: Readonly<{ vx: number; vz: number; yawRate: number }>): boolean {
  return Math.abs(point.x - FUEL_BAY.x) <= FUEL_BAY.halfWidth &&
    Math.abs(point.z - FUEL_BAY.z) <= FUEL_BAY.halfDepth &&
    Math.hypot(velocity.vx, velocity.vz) <= .55 && Math.abs(velocity.yawRate) <= .27;
}
