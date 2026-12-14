import { CHARTER_PIER } from './charter-pier.ts';
import { DOCK, ISLAND_BOUNDS } from './island.ts';
import type { VehicleDefinition } from '../vehicles/index.ts';
import type { SceneryPlacement } from './scenery.ts';

export const FISHING_BOAT = Object.freeze({ id: 'fishing-boat', medium: 'water',
  model: 'small-fishing-boat-4ac0e3', size: [2.36414, 2.85361, 6.84284],
  seats: [{ id: 'driver', role: 'driver' }] } as const satisfies VehicleDefinition<'water'>);
// Stable float datum submerges the keel; a planar Rapier hull retains yaw and CCD.
export const BOAT_BERTH = { x: DOCK.headWest - 1.65, y: -.32, z: (DOCK.tip + DOCK.shoulder) / 2 } as const;
export const BOAT_BOARDING = { x: DOCK.headWest + .85, z: BOAT_BERTH.z } as const;
export const BOAT_ID = 'boat:marina';
export const BOAT_HALF = { x: FISHING_BOAT.size[0] / 2, y: .46, z: FISHING_BOAT.size[2] / 2 } as const;
export const BOAT_PLACEMENT: SceneryPlacement = {
  id: BOAT_ID, model: FISHING_BOAT.model, position: [BOAT_BERTH.x, BOAT_BERTH.y, BOAT_BERTH.z],
  yaw: Math.PI, scale: [1, 1, 1], bounds: {
    min: { x: BOAT_BERTH.x - BOAT_HALF.x, z: BOAT_BERTH.z - BOAT_HALF.z },
    max: { x: BOAT_BERTH.x + BOAT_HALF.x, z: BOAT_BERTH.z + BOAT_HALF.z },
  },
};

export const CHARTER_BOAT_ID = 'boat:charter';
const { berth, boarding } = CHARTER_PIER;
const charterPlacement: SceneryPlacement = {
  ...BOAT_PLACEMENT, id: CHARTER_BOAT_ID, position: [berth.x, berth.y, berth.z],
  bounds: { min: { x: berth.x - BOAT_HALF.x, z: berth.z - BOAT_HALF.z },
    max: { x: berth.x + BOAT_HALF.x, z: berth.z + BOAT_HALF.z } },
};
export type BoatSite = Readonly<{
  id: string; berth: { readonly x: number; readonly y: number; readonly z: number };
  boarding: { readonly x: number; readonly z: number }; placement: SceneryPlacement; color?: string;
}>;
export const PUBLIC_BOAT: BoatSite = { id: BOAT_ID, berth: BOAT_BERTH, boarding: BOAT_BOARDING, placement: BOAT_PLACEMENT };
export const CHARTER_BOAT: BoatSite = { id: CHARTER_BOAT_ID, berth, boarding, placement: charterPlacement, color: '#298a89' };

/** Transfer over the retained safety rail only at this supported boarding spot.
 * Require the boat alongside, parallel and almost stopped for a supported dock exit. */
export function canDockBoat(pose: { readonly x: number; readonly z: number }, yaw: number,
  velocity: { readonly vx: number; readonly vz: number; readonly yawRate: number },
  berth: BoatSite['berth'] = BOAT_BERTH): boolean {
  return Math.hypot(pose.x - berth.x, pose.z - berth.z) <= 1.1
    && Math.abs(Math.sin(yaw)) < .18 && Math.hypot(velocity.vx, velocity.vz) <= .45
    && Math.abs(velocity.yawRate) <= .15;
}

/** Bound the authored playable water, without teleporting or clipping the hull. */
export const WATER_LIMITS = [
  { position: { x: ISLAND_BOUNDS.min.x, y: .5, z: 0 }, halfExtents: { x: .2, y: 2, z: 600 } },
  { position: { x: ISLAND_BOUNDS.max.x, y: .5, z: 0 }, halfExtents: { x: .2, y: 2, z: 600 } },
  { position: { x: 0, y: .5, z: ISLAND_BOUNDS.min.z }, halfExtents: { x: 600, y: 2, z: .2 } },
  { position: { x: 0, y: .5, z: ISLAND_BOUNDS.max.z }, halfExtents: { x: 600, y: 2, z: .2 } },
] as const;

/** R041: use the same conservative speed and yaw limits for water transfers. */
export function canLeaveBoat(velocity: { readonly vx: number; readonly vz: number; readonly yawRate: number }): boolean {
  return [velocity.vx, velocity.vz, velocity.yawRate].every(Number.isFinite)
    && Math.hypot(velocity.vx, velocity.vz) <= .45 && Math.abs(velocity.yawRate) <= .15;
}
