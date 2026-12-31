import { ISLAND_BOUNDS, ISLAND_SPAWN, surfaceInfoAt } from './island.ts';
import type { Point } from './island.ts';

/**
 * F147 shared runtime boundary (D-203). One world source feeds the shared
 * session/system wiring; the original world and a saved city are two
 * adapters of this contract, never two games. Systems consume identity,
 * bounds, spawn, exact surface/support/water queries and explicit
 * capabilities only. A missing capability is an explicit `false`, never a
 * silent fallback to original-world sites or coordinates.
 */
export type WorldKind = 'original' | 'city';

export interface WorldCapabilities {
  /** Day/night cycle, weather, wet ground, lamp/vehicle light. */
  readonly atmosphere: boolean;
  /** Base sound session (engine, steps, rain, thunder). */
  readonly sound: boolean;
  readonly swimming: boolean;
  readonly health: boolean;
  /** Wallet plus a persistent per-world progress save. */
  readonly progress: boolean;
  readonly minimap: boolean;
  readonly pause: boolean;
  readonly benches: boolean;
  readonly tracks: boolean;
  /** Bounded city traffic (toggle, at most 8 cars) or original traffic. */
  readonly traffic: boolean;
  /** Authored original sites (wind farm, quarry, coast guard, ...). */
  readonly originalSites: boolean;
  /** Ambient pedestrians/police/weapons: F148, not F147. */
  readonly life: boolean;
  /** Complete vehicles (boat/heli/bike/damage/fuel): F149, not F147. */
  readonly completeVehicles: boolean;
  /** POI roles, missions, shops, interiors: F150, not F147. */
  readonly pois: boolean;
}

export interface WorldSurface {
  readonly kind: string;
  /** Exact support height of the top authored layer at the point. */
  readonly y: number;
  readonly water: boolean;
}

export interface WorldSource {
  readonly kind: WorldKind;
  /** Immutable identity; progress keys derive from this, never the name. */
  readonly id: string;
  readonly name: string;
  /** Validated document/world revision the session was started from. */
  readonly revision: number;
  readonly bounds: { readonly min: Point; readonly max: Point };
  readonly spawn: Point | null;
  readonly waterLevel: number;
  readonly capabilities: WorldCapabilities;
  /** Exact surface/support query, independent of tile residency. */
  surfaceAt(point: Point): WorldSurface;
  /** Highest walkable/drivable support, or null over water. */
  supportY(point: Point): number | null;
  isWater(point: Point): boolean;
}

export const ORIGINAL_CAPABILITIES: WorldCapabilities = Object.freeze({
  atmosphere: true, sound: true, swimming: true, health: true,
  progress: true, minimap: true, pause: true, benches: true, tracks: true,
  traffic: true, originalSites: true, life: true, completeVehicles: true,
  pois: true,
});

/** F147 city capabilities: atmosphere/basis yes, F148-F150 explicitly no. */
export const CITY_CAPABILITIES: WorldCapabilities = Object.freeze({
  atmosphere: true, sound: true, swimming: true, health: true,
  progress: true, minimap: true, pause: true, benches: true, tracks: true,
  traffic: true, originalSites: false, life: false, completeVehicles: false,
  pois: false,
});

/**
 * Original-world adapter. Behaviour-identical by construction: bounds,
 * spawn and surface answers delegate to the same authored queries the
 * main game already used before F147 (characterization-tested).
 */
export function originalWorldSource(revision: number): WorldSource {
  const surfaceAt = (point: Point): WorldSurface => {
    const info = surfaceInfoAt(point);
    return { kind: info.kind, y: info.y, water: info.kind === 'water' };
  };
  return {
    kind: 'original',
    id: 'original',
    name: 'Original island',
    revision,
    bounds: ISLAND_BOUNDS,
    spawn: { x: ISLAND_SPAWN.x, z: ISLAND_SPAWN.z },
    waterLevel: 0,
    capabilities: ORIGINAL_CAPABILITIES,
    surfaceAt,
    supportY: point => {
      const surface = surfaceAt(point);
      return surface.water ? null : surface.y;
    },
    isWater: point => surfaceAt(point).water,
  };
}
