import {
  DISTRICT_BUILDINGS, ISLAND_BOUNDS, ISLAND_SPAWN, getIslandMapLayers,
  getTrafficLanePaths, samplePedestrianWalks, surfaceLayersAt, waterVolumeAt,
} from './island.ts';
import type { Bounds, Point } from './island.ts';
import { HOSPITAL } from './hospital.ts';
import { MOTEL } from './motel.ts';
import { WIND_FARM } from './wind-farm.ts';
import { VILLAGE } from './village.ts';
import { COAST_GUARD } from './coast-guard.ts';
import { COURTHOUSE } from './courthouse.ts';
import { PORTSIDE } from './portside.ts';
import { PALM_RIDGE } from './palm-ridge.ts';
import { RESERVOIR } from './reservoir.ts';
import { QUARRY } from './quarry.ts';
import { MARKET } from './market.ts';
import { LIGHTHOUSE } from './lighthouse.ts';
import { LIFEGUARD } from './lifeguard.ts';

/**
 * F147 shared runtime boundary (D-203). One world source feeds the shared
 * session/system wiring; the original world and a saved city are two
 * adapters of this contract, never two games.
 *
 * Contract rules (review gate, PR #207 point 6):
 * - Support is layer-relative. `layersAt` returns every level an actor
 *   could occupy (bridge deck, underpass ground, local water, bed),
 *   highest first. `surfaceAt(point, actorY)` resolves the level nearest
 *   the actor's contact height (foot/wheel), so driving on a deck,
 *   walking under it and swimming under it are three answers, and
 *   asphalt painted under a grass median is asphalt for the driver on
 *   it. Without `actorY` the top layer answers, exactly the authored
 *   surface query the original world always used.
 * - Water is a volume, separate from standing support. `waterAt`
 *   answers authored presence (level + bed) or null on dry land: no
 *   sea is invented under concrete, a median, a causeway or a pool.
 *   `waterLevelAt` is that volume's level, falling back to the
 *   source datum where no volume exists; `isWater` stays the
 *   top-layer classification for save/teleport/boat checks. Whether
 *   an actor swims is `isSwimmableAt` (volume + standing exclusion),
 *   never nearest-layer guessing.
 * - Readiness is explicit. Exact document/authored queries never depend
 *   on streaming, but systems that need resident tiles/collision ask
 *   `readinessAt`; the runtime binds its residency provider, and an
 *   unbound source answers not-ready instead of pretending.
 * - Sites, lanes, map projection and solid bounds are indexed data on
 *   the contract, so F148-F150 consume roles/lanes from either adapter
 *   instead of original coordinates. A missing capability is an
 *   explicit `false`, enforced through `requireCapability` at system
 *   start, never a silent fallback to original-world sites.
 * - F129 bake keying: baked data must key to `id` + `revision` (city
 *   identity + validated revision/content); an edited or unbaked map
 *   falls back to the live lighting path, never a stale bake.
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
  /** Bounded traffic (city toggle, at most 10 cars) or original traffic. */
  readonly traffic: boolean;
  /** Authored original sites (wind farm, quarry, coast guard, ...). */
  readonly originalSites: boolean;
  /** Ambient pedestrians/police/weapons: F148 shared controllers. */
  readonly life: boolean;
  /** Complete vehicles (boat/heli/bike/damage/fuel): F149, not F147. */
  readonly completeVehicles: boolean;
  /** POI roles, missions, shops, interiors: F150, not F147. */
  readonly pois: boolean;
  /** Vehicle purchase/rental/garage ownership: original sites, or
   * F150 POIs on custom maps. Explicitly unavailable in city play
   * until then — placed vehicles are free to drive, never owned. */
  readonly vehicleOwnership: boolean;
}

export type WorldLayerRole = 'ground' | 'road' | 'bridge' | 'deck' | 'site' | 'bed' | 'water';

export interface WorldLayer {
  readonly kind: string;
  /** Contact height of this level. */
  readonly y: number;
  readonly water: boolean;
  readonly role: WorldLayerRole;
}

/** The layer an actor at the point occupies; same shape as a layer. */
export type WorldSurface = WorldLayer;

/** Authored water volume: surface level plus bed height (null = open). */
export interface WaterVolume {
  readonly level: number;
  readonly bedY: number | null;
}

export interface WorldSite {
  readonly id: string;
  /** Semantic role (`hospital`, `spawn`, `vehicle-spawn`, ...). */
  readonly role: string;
  readonly point: Point;
  readonly bounds: Bounds;
}

export interface WorldLane {
  readonly id: string;
  readonly kind: 'vehicle' | 'foot';
  readonly points: readonly Point[];
  /**
   * F148 lane topology: ids of lanes legally reachable from this
   * lane's end (junction turn / crossing continuation). Empty means
   * dead end; consumers must never invent a turn the adapter did not
   * declare. Foot lanes list every walking continuation at the node,
   * including the crossing to the opposite sidewalk.
   */
  readonly next: readonly string[];
  /** Posted/design speed in km/h where the adapter knows it. */
  readonly speed?: number;
}

export interface WorldSolid {
  readonly id: string;
  readonly bounds: Bounds;
  readonly bottom: number;
  readonly top: number;
  readonly building: boolean;
}

export interface WorldReadiness {
  /** Detail tiles around the point are resident. */
  readonly tiles: boolean;
  /** Collision for the point is installed. */
  readonly collision: boolean;
  readonly ready: boolean;
}

export type WorldReadinessProvider = (point: Point, radius: number) => WorldReadiness;

export interface WorldMapLayer {
  readonly kind: string;
  readonly polygon: readonly Point[];
}

export interface WorldLandmark {
  readonly x: number;
  readonly z: number;
  readonly label: string;
}

export interface WorldSource {
  readonly kind: WorldKind;
  /** Immutable identity; progress and F129 bake keys derive from this. */
  readonly id: string;
  readonly name: string;
  /** Validated document/world revision the session was started from. */
  readonly revision: number;
  readonly bounds: Bounds;
  readonly spawn: Point | null;
  /** Default water datum; consumers must prefer `waterLevelAt`. */
  readonly waterLevel: number;
  readonly capabilities: WorldCapabilities;
  /** Every support/water level at the point, highest first. */
  layersAt(point: Point): WorldLayer[];
  /**
   * Surface at the actor's level: nearest layer to `actorY` (contact
   * height), or the top layer without one.
   */
  surfaceAt(point: Point, actorY?: number): WorldSurface;
  /** Support height at the actor's level, or null in/on water. */
  supportY(point: Point, actorY?: number): number | null;
  /** Top-layer water classification (save/teleport/boat), not swimming. */
  isWater(point: Point): boolean;
  /** Authored water volume at the point, or null where dry. */
  waterAt(point: Point): WaterVolume | null;
  /** Volume level at the point, else the source water datum. */
  waterLevelAt(point: Point): number;
  /** Tile/collision residency around the point, runtime-bound. */
  readinessAt(point: Point, radius?: number): WorldReadiness;
  bindReadiness(provider: WorldReadinessProvider | null): void;
  /** Semantic sites (authored places or document roles). */
  sites(): readonly WorldSite[];
  sitesByRole(role: string): readonly WorldSite[];
  lanes(): { readonly vehicle: readonly WorldLane[]; readonly foot: readonly WorldLane[] };
  /** Indexed solid bounds intersecting the disc around the point. */
  solidsNear(point: Point, radius: number): WorldSolid[];
  /** Normalized map projection: u east, v south, both 0..1 in bounds. */
  project(point: Point): { u: number; v: number };
  mapLayers(): readonly WorldMapLayer[];
  landmarks(): readonly WorldLandmark[];
}

export const ORIGINAL_CAPABILITIES: WorldCapabilities = Object.freeze({
  atmosphere: true, sound: true, swimming: true, health: true,
  progress: true, minimap: true, pause: true, benches: true, tracks: true,
  traffic: true, originalSites: true, life: true, completeVehicles: true,
  pois: true, vehicleOwnership: true,
});

/** City capabilities: F147 basis + F148 life + F149 complete vehicles;
 * F150 optional functional sites; a city without eligible sites offers no jobs/services. */
export const CITY_CAPABILITIES: WorldCapabilities = Object.freeze({
  atmosphere: true, sound: true, swimming: true, health: true,
  progress: true, minimap: true, pause: true, benches: true, tracks: true,
  traffic: true, originalSites: false, life: true, completeVehicles: true,
  pois: true, vehicleOwnership: true,
});

/**
 * System-start gate: a system that needs a capability asks here and
 * stays off (explicitly) when the world does not provide it, instead of
 * starting on original coordinates.
 */
export function requireCapability(source: WorldSource,
    capability: keyof WorldCapabilities): boolean {
  return source.capabilities[capability];
}

/**
 * Shared layer selection. Without a contact height the top layer wins
 * (authored-surface parity). With one, the nearest level wins and ties
 * go to the higher level: a driver on asphalt under a grass median, a
 * walker under a bridge and a swimmer under the same bridge each get
 * their own level, and a falling actor still lands on the deck.
 */
export function pickLayer(layers: readonly WorldLayer[], actorY?: number): WorldLayer {
  let chosen = layers[0]!;
  if (actorY !== undefined && Number.isFinite(actorY))
    for (const layer of layers) {
      const distance = Math.abs(layer.y - actorY);
      const chosenDistance = Math.abs(chosen.y - actorY);
      // A submerged actor (contact below the water surface) is in the
      // water even where a deck slab shares the water level exactly;
      // standing at/above it keeps the support layer.
      if (distance < chosenDistance
        || (distance === chosenDistance && layer.water && actorY < layer.y))
        chosen = layer;
    }
  return chosen;
}

/** Shared surface/support/water answers over an adapter's layers. */
export function layerQueries(
    layersAt: (point: Point) => WorldLayer[],
    waterAt: (point: Point) => WaterVolume | null,
    fallbackWaterLevel: number) {
  const surfaceAt = (point: Point, actorY?: number): WorldSurface =>
    pickLayer(layersAt(point), actorY);
  return {
    layersAt,
    surfaceAt,
    supportY: (point: Point, actorY?: number): number | null => {
      const surface = surfaceAt(point, actorY);
      return surface.water ? null : surface.y;
    },
    isWater: (point: Point): boolean => surfaceAt(point).water,
    waterAt,
    waterLevelAt: (point: Point): number =>
      waterAt(point)?.level ?? fallbackWaterLevel,
  };
}

/**
 * Shared swimming predicate for both runtimes. The actor swims only
 * inside an authored volume near its surface, and never while standing
 * on dry support (deck, road, ground, placed pier top — but not the
 * lake bed, so wading into a lake starts swimming with no depth
 * threshold) or falling onto such a support just above the water.
 * Centre and bottom are explicit so a prone knockdown capsule
 * (half height 0.43) and the standing capsule (0.9) share the rule.
 */
export function isSwimmableAt(
    source: Pick<WorldSource, 'waterAt' | 'layersAt'>,
    point: Point, centreY: number, bottomY: number,
    extraDrySupports: readonly number[] = []): boolean {
  const volume = source.waterAt(point);
  if (!volume || !Number.isFinite(centreY) || !Number.isFinite(bottomY))
    return false;
  if (centreY >= volume.level + 1.2) return false;
  const halfHeight = centreY - bottomY;
  const supports = [
    ...source.layersAt(point)
      .filter(layer => !layer.water && layer.role !== 'bed')
      .map(layer => layer.y),
    ...extraDrySupports,
  ];
  for (const supportY of supports) {
    // Standing on dry support inside/above the volume: walking.
    if (Math.abs(bottomY - supportY) <= .06) return false;
    // Falling/jumping onto a deck/pier at the waterline: land, don't
    // swim. The centre bound is the standing centre over the support
    // plus the jump/fall window inside the volume threshold.
    if (supportY >= volume.level - .1 && bottomY > supportY + .06
      && centreY < supportY + halfHeight + .55) return false;
  }
  return true;
}

/** Runtime-bound readiness with an honest unbound default. */
export function readinessBinding() {
  let provider: WorldReadinessProvider | null = null;
  return {
    bindReadiness(next: WorldReadinessProvider | null) { provider = next; },
    readinessAt(point: Point, radius = 6): WorldReadiness {
      if (!provider) return { tiles: false, collision: false, ready: false };
      const result = provider(point, radius);
      return { ...result, ready: result.tiles && result.collision };
    },
  };
}

export function projectToBounds(bounds: Bounds, point: Point): { u: number; v: number } {
  return {
    u: (point.x - bounds.min.x) / (bounds.max.x - bounds.min.x),
    v: (point.z - bounds.min.z) / (bounds.max.z - bounds.min.z),
  };
}

const pointBounds = (point: Point, half = 1): Bounds => ({
  min: { x: point.x - half, z: point.z - half },
  max: { x: point.x + half, z: point.z + half },
});

/** Authored original sites as semantic roles for shared systems. */
const ORIGINAL_SITES: readonly WorldSite[] = [
  { id: 'hospital', role: 'hospital', point: HOSPITAL.center, bounds: HOSPITAL.bounds },
  { id: 'motel', role: 'motel', point: MOTEL.center, bounds: MOTEL.bounds },
  { id: 'wind-farm', role: 'wind-farm', point: WIND_FARM.center, bounds: pointBounds(WIND_FARM.center, 40) },
  { id: 'village', role: 'village', point: VILLAGE.center, bounds: pointBounds(VILLAGE.center, 50) },
  { id: 'coast-guard', role: 'coast-guard', point: COAST_GUARD.center, bounds: pointBounds(COAST_GUARD.center, 40) },
  { id: 'courthouse', role: 'police-hq', point: COURTHOUSE.center, bounds: pointBounds(COURTHOUSE.center, 30) },
  { id: 'portside', role: 'portside', point: PORTSIDE.center, bounds: PORTSIDE.bounds },
  { id: 'palm-ridge', role: 'palm-ridge', point: PALM_RIDGE.center, bounds: PALM_RIDGE.bounds },
  { id: 'reservoir', role: 'reservoir', point: RESERVOIR.center, bounds: RESERVOIR.bounds },
  { id: 'quarry', role: 'quarry', point: QUARRY.center, bounds: QUARRY.bounds },
  { id: 'market', role: 'market', point: MARKET.center, bounds: MARKET.bounds },
  { id: 'lighthouse', role: 'lighthouse', point: LIGHTHOUSE.center, bounds: pointBounds(LIGHTHOUSE.center, 8) },
  { id: 'lifeguard', role: 'lifeguard', point: LIFEGUARD.center, bounds: LIFEGUARD.bounds },
  { id: 'spawn', role: 'spawn', point: ISLAND_SPAWN, bounds: pointBounds(ISLAND_SPAWN) },
];

/** Grid-indexed district building bounds for solid queries. */
const SOLID_CELL = 40;
const originalSolidGrid = (() => {
  const grid = new Map<string, WorldSolid[]>();
  for (const plot of DISTRICT_BUILDINGS) {
    const solid: WorldSolid = {
      id: plot.id, bounds: plot.bounds, bottom: 0, top: 12, building: true,
    };
    for (let gz = Math.floor(plot.bounds.min.z / SOLID_CELL);
      gz <= Math.floor(plot.bounds.max.z / SOLID_CELL); gz++)
      for (let gx = Math.floor(plot.bounds.min.x / SOLID_CELL);
        gx <= Math.floor(plot.bounds.max.x / SOLID_CELL); gx++) {
        const key = gx + ':' + gz;
        const list = grid.get(key) ?? [];
        list.push(solid);
        grid.set(key, list);
      }
  }
  return grid;
})();

let originalLanes: ReturnType<WorldSource['lanes']> | null = null;

/**
 * Original-world adapter. Top-layer answers are behaviour-identical to
 * the authored queries the main game used before F147 (grid parity
 * against `surfaceInfoAt` in tests); lower layers, local water, sites,
 * lanes, map and solids are the same authored data, indexed.
 */
export function originalWorldSource(revision: number): WorldSource {
  const queries = layerQueries(
    point => surfaceLayersAt(point).map(layer => ({
      kind: layer.kind,
      y: layer.y,
      water: layer.kind === 'water',
      role: layer.role,
    })),
    point => waterVolumeAt(point),
    0);
  const readiness = readinessBinding();
  return {
    kind: 'original',
    id: 'original',
    name: 'Original island',
    revision,
    bounds: ISLAND_BOUNDS,
    spawn: { x: ISLAND_SPAWN.x, z: ISLAND_SPAWN.z },
    waterLevel: 0,
    capabilities: ORIGINAL_CAPABILITIES,
    ...queries,
    ...readiness,
    sites: () => ORIGINAL_SITES,
    sitesByRole: role => ORIGINAL_SITES.filter(site => site.role === role),
    lanes: () => originalLanes ??= (() => {
      const paths = getTrafficLanePaths();
      // Legal continuation at a lane end: another lane starting near
      // the end point, heading away from it. Crossing turns mid-lane
      // stay the traffic junction system's own data; police routing
      // derives its crossing links from the same lane geometry.
      const vehicle = paths.map(path => {
        const end = path.points.at(-1)!, before = path.points.at(-2) ?? end;
        const dx = end.x - before.x, dz = end.z - before.z;
        const next = paths.filter(other => other.id !== path.id
          && Math.hypot(other.points[0]!.x - end.x, other.points[0]!.z - end.z) < 9
          && (other.points[1]!.x - other.points[0]!.x) * dx
            + (other.points[1]!.z - other.points[0]!.z) * dz > 0)
          .map(other => other.id);
        return { id: path.id, kind: 'vehicle' as const, points: path.points, next };
      });
      return {
        vehicle,
        // Authored sidewalk strips are ping-pong paths without a
        // junction graph; no continuation is invented for them.
        foot: samplePedestrianWalks().map((points, index) => ({
          id: 'foot:' + index, kind: 'foot' as const, points, next: [] as string[],
        })),
      };
    })(),
    solidsNear: (point, radius) => {
      const found = new Map<string, WorldSolid>();
      for (let gz = Math.floor((point.z - radius) / SOLID_CELL);
        gz <= Math.floor((point.z + radius) / SOLID_CELL); gz++)
        for (let gx = Math.floor((point.x - radius) / SOLID_CELL);
          gx <= Math.floor((point.x + radius) / SOLID_CELL); gx++)
          for (const solid of originalSolidGrid.get(gx + ':' + gz) ?? [])
            if (solid.bounds.max.x >= point.x - radius
              && solid.bounds.min.x <= point.x + radius
              && solid.bounds.max.z >= point.z - radius
              && solid.bounds.min.z <= point.z + radius)
              found.set(solid.id, solid);
      return [...found.values()];
    },
    project: point => projectToBounds(ISLAND_BOUNDS, point),
    mapLayers: () => getIslandMapLayers(),
    landmarks: () => ORIGINAL_SITES
      .filter(site => site.role !== 'spawn')
      .map(site => ({ x: site.point.x, z: site.point.z, label: site.id })),
  };
}
