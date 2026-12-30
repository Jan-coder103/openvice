import { CHARTER_PIER } from './charter-pier.ts';
import { COAST_GUARD } from './coast-guard.ts';
import { RESERVOIR } from './reservoir.ts';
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
  definition: VehicleDefinition<'water'>; half: { readonly x: number; readonly y: number; readonly z: number };
  massKg: number; kind: 'boat' | 'jet-ski'; seatY: number;
}>;
export const PUBLIC_BOAT: BoatSite = { id: BOAT_ID, berth: BOAT_BERTH, boarding: BOAT_BOARDING,
  placement: BOAT_PLACEMENT, definition: FISHING_BOAT, half: BOAT_HALF, massKg: 1100, kind: 'boat', seatY: .92 };
export const CHARTER_BOAT: BoatSite = { id: CHARTER_BOAT_ID, berth, boarding, placement: charterPlacement,
  color: '#298a89', definition: FISHING_BOAT, half: BOAT_HALF, massKg: 1100, kind: 'boat', seatY: .92 };

/** F115: registered jet ski on the charter finger, south of the charter boat. */
export const JET_SKI = Object.freeze({ id: 'jet-ski', medium: 'water',
  model: 'codex-jet-ski', size: [1.52, 1.05, 2.9],
  seats: [{ id: 'driver', role: 'driver' }] } as const satisfies VehicleDefinition<'water'>);
export const JET_SKI_ID = 'jet-ski:charter';
export const JET_SKI_HALF = { x: JET_SKI.size[0] / 2, y: .3, z: JET_SKI.size[2] / 2 } as const;
const jetSkiBerth = { x: berth.x - .2, y: -.18, z: berth.z - 5.1 } as const;
const jetSkiPlacement: SceneryPlacement = {
  id: JET_SKI_ID, model: JET_SKI.model, position: [jetSkiBerth.x, jetSkiBerth.y, jetSkiBerth.z],
  yaw: Math.PI, scale: [1, 1, 1], bounds: {
    min: { x: jetSkiBerth.x - JET_SKI_HALF.x, z: jetSkiBerth.z - JET_SKI_HALF.z },
    max: { x: jetSkiBerth.x + JET_SKI_HALF.x, z: jetSkiBerth.z + JET_SKI_HALF.z },
  },
};
/** F124: patrol boat east of the coast guard pier, orange hull. */
export const PATROL_BOAT_ID = 'boat:patrol';
const patrolPlacement: SceneryPlacement = {
  ...BOAT_PLACEMENT, id: PATROL_BOAT_ID,
  position: [COAST_GUARD.berth.x, COAST_GUARD.berth.y, COAST_GUARD.berth.z],
  bounds: { min: { x: COAST_GUARD.berth.x - BOAT_HALF.x, z: COAST_GUARD.berth.z - BOAT_HALF.z },
    max: { x: COAST_GUARD.berth.x + BOAT_HALF.x, z: COAST_GUARD.berth.z + BOAT_HALF.z } },
};
export const PATROL_BOAT: BoatSite = { id: PATROL_BOAT_ID, berth: COAST_GUARD.berth,
  boarding: COAST_GUARD.boarding, placement: patrolPlacement,
  color: '#d96c2c', definition: FISHING_BOAT, half: BOAT_HALF, massKg: 1100,
  kind: 'boat', seatY: .92 };

/** F128: moored boat on the reservoir jetty, floating at the
 * raised lake level; the levee contains it off-sea. */
export const RESERVOIR_BOAT_ID = 'boat:reservoir';
const reservoirPlacement: SceneryPlacement = {
  ...BOAT_PLACEMENT, id: RESERVOIR_BOAT_ID,
  position: [RESERVOIR.boatBerth.x, RESERVOIR.boatBerth.y, RESERVOIR.boatBerth.z],
  bounds: { min: { x: RESERVOIR.boatBerth.x - BOAT_HALF.x, z: RESERVOIR.boatBerth.z - BOAT_HALF.z },
    max: { x: RESERVOIR.boatBerth.x + BOAT_HALF.x, z: RESERVOIR.boatBerth.z + BOAT_HALF.z } },
};
export const RESERVOIR_BOAT: BoatSite = { id: RESERVOIR_BOAT_ID,
  berth: RESERVOIR.boatBerth, boarding: RESERVOIR.boatBoarding,
  placement: reservoirPlacement, color: '#3b98a0', definition: FISHING_BOAT,
  half: BOAT_HALF, massKg: 1100, kind: 'boat',
  seatY: RESERVOIR.waterY + .92 };

export const JET_SKI_SITE: BoatSite = { id: JET_SKI_ID, berth: jetSkiBerth,
  boarding: { x: boarding.x, z: jetSkiBerth.z }, placement: jetSkiPlacement,
  definition: JET_SKI, half: JET_SKI_HALF, massKg: 320, kind: 'jet-ski', seatY: .72 };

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
const waterCenter = {
  x: (ISLAND_BOUNDS.min.x + ISLAND_BOUNDS.max.x) / 2,
  z: (ISLAND_BOUNDS.min.z + ISLAND_BOUNDS.max.z) / 2,
};
const waterHalf = { x: ISLAND_BOUNDS.max.x - waterCenter.x, z: ISLAND_BOUNDS.max.z - waterCenter.z };
export const WATER_LIMITS = [
  ...[ISLAND_BOUNDS.min.x, ISLAND_BOUNDS.max.x].map(x => ({
    position: { x, y: .5, z: waterCenter.z }, halfExtents: { x: .2, y: 2, z: waterHalf.z + 1 },
  })),
  ...[ISLAND_BOUNDS.min.z, ISLAND_BOUNDS.max.z].map(z => ({
    position: { x: waterCenter.x, y: .5, z }, halfExtents: { x: waterHalf.x + 1, y: 2, z: .2 },
  })),
];

/** R041: use the same conservative speed and yaw limits for water transfers. */
export function canLeaveBoat(velocity: { readonly vx: number; readonly vz: number; readonly yawRate: number }): boolean {
  return [velocity.vx, velocity.vz, velocity.yawRate].every(Number.isFinite)
    && Math.hypot(velocity.vx, velocity.vz) <= .45 && Math.abs(velocity.yawRate) <= .15;
}
