import { AIRCRAFT_GROUND } from '../vehicles/aircraft.ts';
import type { VehicleKindDefinition } from '../vehicles/definitions.ts';
import { vehicleExitCandidates } from '../vehicles/interaction.ts';
import { tractionForSurface } from '../vehicles/driving-traction.ts';
import type { DrivingTraction } from '../vehicles/driving.ts';
import { EMERGENCY_FUEL, MINIMUM_FUEL_PRICE } from '../gameplay/fuel.ts';
import type { IslandSurface, Point } from '../world/island.ts';
import { pickLayer } from '../world/world-source.ts';
import type { WorldLayer, WorldLayerRole } from '../world/world-source.ts';

/**
 * F149 pure city-vehicle policy: body/seat geometry, enter/exit gates,
 * theft semantics, water/landing validation and stranded-fuel recovery
 * for Custom Map play. The adapter (city-play.ts) owns bodies, art and
 * collision queries; every decision that can be pure lives here so both
 * the node tests and the session share one answer. Driving, damage and
 * fuel consumption themselves are the shared vehicle controller's.
 */
export interface CityVehicleSize {
  readonly width: number; readonly height: number; readonly length: number;
}
export interface CityVehiclePose {
  readonly x: number; /** Art datum (ground/water contact), not body centre. */
  readonly y: number; readonly z: number; readonly yaw: number;
}

/**
 * Collision half extents from the placed art size. Land cars keep the
 * full footprint; two-wheelers keep a narrow upright proxy (the lean is
 * cosmetic, as in the original); boats keep the original hull slab
 * (fishing boat .46, jet ski .30) so docks and swimmers meet the hull,
 * not the cabin; the helicopter keeps fuselage/skids, never the rotor
 * disc, so boarding and landing clearance stay honest.
 */
export function cityVehicleHalfExtents(
  definition: VehicleKindDefinition, size: CityVehicleSize,
): { x: number; y: number; z: number } {
  const half = { x: size.width / 2, y: size.height / 2, z: size.length / 2 };
  if (definition.twoWheel) half.x = Math.min(half.x, .34);
  if (definition.kind === 'jet-ski') half.y = Math.min(half.y, .3);
  if (definition.kind === 'boat')
    half.y = Math.min(half.y, size.length > 10 ? 1.4 : .46);
  if (definition.kind === 'helicopter') {
    half.x = Math.min(half.x, 2.4);
    half.z = Math.min(half.z, 5.4);
  }
  return half;
}

/** Visible driver/rider seat in world space, from the definition table. */
export function cityVehicleSeat(
  definition: VehicleKindDefinition, pose: CityVehiclePose,
  scale: readonly [number, number, number] = [1, 1, 1],
): { x: number; z: number; footY: number; yaw: number; riding: boolean } {
  const side = definition.seat.side * scale[0];
  const forward = definition.seat.forward * scale[2];
  return {
    x: pose.x + Math.cos(pose.yaw) * side + Math.sin(pose.yaw) * forward,
    z: pose.z - Math.sin(pose.yaw) * side + Math.cos(pose.yaw) * forward,
    footY: pose.y + definition.seat.footY * scale[1],
    yaw: pose.yaw,
    riding: definition.seat.riding === true,
  };
}

/**
 * Exit spots around the collision body (side doors first, then
 * nose/tail), reusing the original candidate geometry. The adapter
 * validates each spot per medium: dry stand for land/heli, dock stand
 * or swim entry for water kinds (and for a land vehicle sunk in water).
 */
export function cityVehicleExitCandidates(
  definition: VehicleKindDefinition, size: CityVehicleSize, pose: CityVehiclePose,
): readonly Point[] {
  const half = cityVehicleHalfExtents(definition, size);
  return vehicleExitCandidates(
    { size: [half.x * 2, size.height, half.z * 2] } as never,
    { position: [pose.x, pose.y, pose.z], yaw: pose.yaw }, 1);
}

/** Centre plus inset footprint corners, for water/landing sampling. */
export function cityVehicleFootprintPoints(
  pose: { readonly x: number; readonly z: number; readonly yaw: number },
  half: { readonly x: number; readonly z: number }, inset = .82,
): Point[] {
  const points: Point[] = [{ x: pose.x, z: pose.z }];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const localX = sx * half.x * inset, localZ = sz * half.z * inset;
    points.push({
      x: pose.x + localX * Math.cos(pose.yaw) + localZ * Math.sin(pose.yaw),
      z: pose.z - localX * Math.sin(pose.yaw) + localZ * Math.cos(pose.yaw),
    });
  }
  return points;
}

export interface CityVehicleEnterState {
  readonly distance: number;
  readonly swimming: boolean;
  /** Swimmer already beside an exit/board spot of a water craft. */
  readonly nearBoardSpot?: boolean;
  readonly speed: number;
  readonly grounded?: boolean;
  readonly exploded: boolean;
  /** Land vehicle sunk/stranded in water may be re-boarded swimming. */
  readonly vehicleInWater?: boolean;
}

/**
 * Boarding gate per kind, mirroring the original: reach from the
 * definition (3.4 m car basis), boats board from dock/shore or from
 * swimming beside the hull, the helicopter only landed on foot, a
 * wreck never. Speed gates match the original exit limits.
 */
export function canEnterCityVehicle(
  definition: VehicleKindDefinition, state: CityVehicleEnterState,
): boolean {
  if (state.exploded || !definition.available) return false;
  if (definition.kind === 'helicopter')
    return !state.swimming && state.grounded === true
      && state.speed <= .55 && state.distance <= definition.enterRadius;
  if (definition.medium === 'water') {
    if (state.speed > .45) return false;
    return state.swimming
      ? state.nearBoardSpot === true || state.distance <= definition.enterRadius
      : state.distance <= definition.enterRadius;
  }
  if (state.speed > .85) return false;
  if (state.swimming && !state.vehicleInWater) return false;
  return state.distance <= definition.enterRadius;
}

/** Exit gate per kind: original land limits, canLeaveBoat, landed heli. */
export function canExitCityVehicle(
  definition: VehicleKindDefinition,
  state: { readonly speed: number; readonly yawRate: number;
    readonly grounded?: boolean },
): boolean {
  if (![state.speed, state.yawRate].every(Number.isFinite)) return false;
  if (definition.kind === 'helicopter')
    return state.grounded === true && state.speed <= .55;
  if (definition.medium === 'water')
    return state.speed <= .45 && Math.abs(state.yawRate) <= .15;
  return state.speed <= .85 && Math.abs(state.yawRate) <= .35;
}

/**
 * Theft semantics, original parity: vehicle-spawn placements are the
 * author's own and exempt; first entry into a static/authored vehicle
 * is witnessed theft when seen; taking a helicopter is aircraft theft
 * outright, witness or not (the original reports it on boarding).
 */
export function cityVehicleTheftReport(
  definition: VehicleKindDefinition, role: string,
  firstEntry: boolean, witnessed: boolean,
): 'aircraft-theft' | 'witnessed-theft' | null {
  if (!firstEntry || role === 'vehicle-spawn') return null;
  if (definition.kind === 'helicopter') return 'aircraft-theft';
  return witnessed ? 'witnessed-theft' : null;
}

/**
 * A water craft pose is valid only fully afloat: every footprint
 * sample in authored water and the whole hull inside the map extent
 * (the extent edge is the city water limit, like the original bounds).
 */
export function cityBoatPoseValid(state: {
  readonly x: number; readonly z: number;
  readonly half: { readonly x: number; readonly z: number };
  readonly extentHalf: number;
  /** Water presence at centre + footprint corners, adapter-sampled. */
  readonly water: readonly boolean[];
}): boolean {
  const reach = Math.hypot(state.half.x, state.half.z);
  if (Math.abs(state.x) + reach >= state.extentHalf
    || Math.abs(state.z) + reach >= state.extentHalf) return false;
  return state.water.length > 0 && state.water.every(Boolean);
}

/**
 * Map-teleport water parity (F146 original rule): a boat/jet ski may
 * only teleport within the same water level it floats on — a raised
 * reservoir craft stays off the sea and a sea craft stays out of the
 * reservoir. Tolerance matches the original berth check.
 */
export function cityWaterLevelMatches(
  originLevel: number, destinationLevel: number, tolerance = .1,
): boolean {
  return Number.isFinite(originLevel) && Number.isFinite(destinationLevel)
    && Math.abs(originLevel - destinationLevel) < tolerance;
}

/**
 * Landing height from footprint support samples: every sample must
 * have dry support and the spread must stay landable on city terrain
 * (triangle-interpolated, so a little more than the original pads).
 * Returns the art datum to rest on, or null to keep hovering.
 */
export function cityLandingHeight(
  samples: readonly (number | null)[], maxSpread = .35,
): number | null {
  if (!samples.length || samples.some(sample => sample === null
    || !Number.isFinite(sample))) return null;
  const heights = samples as readonly number[];
  const highest = Math.max(...heights), lowest = Math.min(...heights);
  return highest - lowest <= maxSpread ? highest + AIRCRAFT_GROUND : null;
}

/** Terrain datum under the craft for the relative altitude band. */
export function cityTerrainDatum(
  samples: readonly (number | null)[], fallback: number,
): number {
  const heights = samples.filter((sample): sample is number =>
    sample !== null && Number.isFinite(sample));
  return heights.length ? Math.max(...heights) : fallback;
}

/** City surface kinds onto the shared traction table (wet asphalt incl.). */
export function citySurfaceTraction(
  kind: string, asphaltWetness: number, role?: WorldLayerRole,
): DrivingTraction {
  if (role === 'bed') return tractionForSurface('water', asphaltWetness);
  const surface: IslandSurface = kind === 'water' || kind === 'sand'
    || kind === 'grass' || kind === 'dirt' || kind === 'asphalt'
    || kind === 'concrete' || kind === 'wood' ? kind : 'concrete';
  return tractionForSurface(surface, asphaltWetness);
}

/**
 * Stranded recovery without a fuel POI (F150): stopped on reserve,
 * the driver can always take the original emergency minimum
 * (EMERGENCY_FUEL of the tank). It costs one original fuel portion
 * when the wallet can pay; with an empty wallet the minimum is free,
 * exactly like the original emergency quote, so no soft-lock exists.
 * Bicycles have no tank and never strand.
 */
export function cityEmergencyFuelQuote(
  definition: VehicleKindDefinition, fuel: number, cash: number,
  speed: number,
): { readonly price: number; readonly filledTo: number } | null {
  if (definition.fuelTankLitres <= 0) return null;
  if (!Number.isFinite(fuel) || fuel >= EMERGENCY_FUEL) return null;
  if (!Number.isFinite(speed) || speed > .2) return null;
  return {
    price: cash >= MINIMUM_FUEL_PRICE ? MINIMUM_FUEL_PRICE : 0,
    filledTo: EMERGENCY_FUEL,
  };
}

/** Reach the physical hull, not a horizontal ray above a low jet ski.
 * Limit vertical reach separately so boats under bridges (or cars on a
 * higher deck) cannot be boarded from an unrelated floor. */
export function cityVehicleReachTarget(playerY: number, pose: CityVehiclePose,
    halfY: number): { x: number; y: number; z: number } | null {
  const bottom = pose.y, top = bottom + 2 * halfY;
  if (playerY < bottom - 1.15 || playerY > top + 1.15) return null;
  const inset = Math.min(.02, halfY / 2);
  return { x: pose.x, z: pose.z,
    y: Math.max(bottom + inset, Math.min(top - inset, playerY)) };
}

/** A water column may be beneath a dry bridge. Choose the actor's
 * actual layer, not water presence at its X/Z or the highest deck. */
export function cityDryVehicleSupport(layers: readonly WorldLayer[],
    preferredY?: number, maxDelta = Infinity): number | null {
  const dry = (layer: WorldLayer) => !layer.water && layer.role !== 'bed';
  const best = preferredY === undefined
    ? layers.reduce<WorldLayer | undefined>((top, layer) =>
      dry(layer) && (!top || layer.y > top.y) ? layer : top, undefined)
    : layers.length ? pickLayer(layers, preferredY) : undefined;
  if (!best || best.water || best.role === 'bed'
      || (preferredY !== undefined && Math.abs(best.y - preferredY) > maxDelta)) return null;
  return best.y;
}

/** Every proposed hull movement must pass the destination gate, even
 * when placed on land, intersecting a dock or already out of bounds.
 * Restore the full old pose (including draft) on a refused move. */
export function acceptCityBoatMotion<T extends CityVehiclePose>(
    before: T, proposed: T, valid: (pose: T) => boolean): T {
  return valid(proposed) ? proposed : before;
}
