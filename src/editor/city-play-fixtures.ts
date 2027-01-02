import type { EditorCatalog } from '../assets/catalog.ts';
import type { CityDocument, Placement } from './city.ts';
import { objectEntry, objectSourceScale } from './city-objects.ts';
import { cityGround } from './city-view-data.ts';
import { isSwimmableAt } from '../world/world-source.ts';
import type { WaterVolume, WorldLayer } from '../world/world-source.ts';

/**
 * F147 exact play fixtures for catalog placements. Lamp head sockets
 * and bench seats are measured per model (catalog bounds / original
 * seat tables), never inferred from a name substring: an unlisted
 * model gets no night-light site and no seat instead of a wrong pose.
 * Local coordinates are model space (origin at the placement point,
 * +Z the authored front), scaled and yawed with the placement.
 */

export function cityModelId(catalog: EditorCatalog, placement: Placement): string {
  const entry = objectEntry(catalog, placement.assetId);
  return entry?.source.kind === 'model' ? entry.source.modelId : placement.assetId;
}

/** Head socket (lamp glass centre) in model space per lamp model. */
export const CITY_LAMP_HEADS: Readonly<Record<string,
  readonly [number, number, number]>> = {
  // 8.01 m cobra head, arm along +Z, tip 1.56 m from the pole.
  'cobra-head-street-light-3e25b8': [0, 7.7, 1.35],
  'procedural-village-lamp': [0, 4.75, 0],
  'procedural-civic-plaza-lamp': [0, 5.3, 0],
  // Short path light: head under 3 m, glow pool stays small.
  'procedural-waterfront-path-light': [0, 2.95, 0],
  'palm-ridge-lamp': [0, 4.3, 0],
  'palm-ridge-ground-lamp': [0, 4.3, 0],
  'procedural-reservoir-lamp': [0, 4.3, 0],
  'procedural-reservoir-lamp-elevated': [0, 4.3, 0],
};

export type CityLampSite = {
  readonly id: string;
  /** Placement base on its support (disc/pool anchor). */
  readonly base: readonly [number, number, number];
  /** World offset from base to the head socket. */
  readonly headOffset: readonly [number, number, number];
};

/** Lamp site for a placement, or null for non-lamp models. */
export function cityLampSite(doc: CityDocument, catalog: EditorCatalog,
    placement: Placement): CityLampSite | null {
  const socket = CITY_LAMP_HEADS[cityModelId(catalog, placement)];
  if (!socket) return null;
  // Same base/scale as cityPlacementPose, without importing the art
  // chain into this fixture table.
  const entry = objectEntry(catalog, placement.assetId)!;
  const ground = cityGround(doc, placement.point);
  const draft = ground.surface === 'water' ? Math.min(.4, entry.dimensions[1] * .16) : 0;
  const y = placement.authored?.baseY
    ?? (ground.y - draft + (placement.role === 'road-fixture' ? .195 : .025));
  const source = objectSourceScale(placement.assetId);
  const axis = placement.authored?.axisScale ?? [1, 1, 1];
  const scale: [number, number, number] = [
    source[0] * axis[0]! * placement.scale,
    source[1] * axis[1]! * placement.scale,
    source[2] * axis[2]! * placement.scale,
  ];
  const local: [number, number, number] = [
    socket[0] * scale[0], socket[1] * scale[1], socket[2] * scale[2],
  ];
  const c = Math.cos(placement.yaw), s = Math.sin(placement.yaw);
  return {
    id: 'city-play:' + placement.id,
    base: [placement.point.x, y, placement.point.z],
    headOffset: [local[0] * c + local[2] * s, local[1], -local[0] * s + local[2] * c],
  };
}

/** Occlusion-bubble inside test from the solid index: catalog
 * buildings and authored facades only, footprint plus local vertical
 * span. Vegetation, vehicles and ground never occlude. */
export function cityBuildingInside(
    solids: { near(point: { x: number; z: number }): readonly {
      building: boolean; bottom: number; top: number;
      corners: readonly { x: number; z: number }[];
    }[] }) {
  return (point: { x: number; y: number; z: number }): boolean => {
    for (const solid of solids.near(point)) {
      if (!solid.building || point.y < solid.bottom || point.y > solid.top) continue;
      const inside = [1, -1].some(sign => solid.corners.every((corner, i) => {
        const next = solid.corners[(i + 1) % solid.corners.length]!;
        return sign * ((next.x - corner.x) * (point.z - corner.z)
          - (next.z - corner.z) * (point.x - corner.x)) >= 0;
      }));
      if (inside) return true;
    }
    return false;
  };
}

/** Measured bench seat per model: half length, seat-top height in
 * model space, and facing offset from the placement yaw (the civic
 * north bench is authored facing -Z). Unlisted models are not seats. */
export const CITY_BENCH_SEATS: Readonly<Record<string, {
  halfLength: number; seatTop: number; yawOffset: number;
}>> = {
  'park-bench-dc8b62': { halfLength: .9, seatTop: .45, yawOffset: 0 },
  'wooden-bench-661da4': { halfLength: .8, seatTop: .45, yawOffset: 0 },
  // Backless slab: authored base sits .42 over grade in the original
  // village (seat top .55); a manual placement at grade seats at .13.
  'procedural-village-bench': { halfLength: 1, seatTop: .13, yawOffset: 0 },
  'procedural-civic-bench-south': { halfLength: 1.1, seatTop: .45, yawOffset: 0 },
  'procedural-civic-bench-north': { halfLength: 1.1, seatTop: .45, yawOffset: Math.PI },
};

export type CityBenchSeat = {
  id: string; x: number; y: number; z: number; yaw: number;
  halfLength: number; seatHeight: number;
};

/** Sittable benches from the same placements that render and collide.
 * `supportYAt` resolves the support under the bench (terrain or deck)
 * so an elevated bench seats at its own level. */
export function cityBenchSeats(doc: CityDocument, catalog: EditorCatalog,
    supportYAt: (point: { x: number; z: number }, preferredY: number) => number | null):
    CityBenchSeat[] {
  const seats: CityBenchSeat[] = [];
  for (const placement of doc.placements) {
    const fixture = CITY_BENCH_SEATS[cityModelId(catalog, placement)];
    if (!fixture) continue;
    const entry = objectEntry(catalog, placement.assetId)!;
    const ground = cityGround(doc, placement.point);
    const draft = ground.surface === 'water' ? Math.min(.4, entry.dimensions[1] * .16) : 0;
    const baseY = placement.authored?.baseY
      ?? (ground.y - draft + (placement.role === 'road-fixture' ? .195 : .025));
    const supportY = supportYAt(placement.point, baseY) ?? ground.y;
    const source = objectSourceScale(placement.assetId);
    const axis = placement.authored?.axisScale ?? [1, 1, 1];
    seats.push({
      id: placement.id,
      x: placement.point.x, y: supportY, z: placement.point.z,
      yaw: placement.yaw + fixture.yawOffset,
      halfLength: fixture.halfLength * source[0] * axis[0]! * placement.scale,
      seatHeight: (baseY - supportY)
        + fixture.seatTop * source[1] * axis[1]! * placement.scale,
    });
  }
  return seats;
}

/** Seat prompt needs line of sight: a solid footprint (not the bench
 * itself) crossing the player-to-seat segment at capsule height
 * blocks the prompt, so benches behind walls do not offer sitting. */
export function cityBenchLineOfSight(
    solids: { near(point: { x: number; z: number }): readonly {
      building: boolean; blocks: boolean; bottom: number; top: number;
      corners: readonly { x: number; z: number }[];
      placement: { id: string };
    }[] },
    from: { x: number; y: number; z: number },
    seat: Pick<CityBenchSeat,'id'|'x'|'z'>): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(seat.x - from.x, seat.z - from.z) / .25));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const point = { x: from.x + (seat.x - from.x) * t, z: from.z + (seat.z - from.z) * t };
    for (const solid of solids.near(point)) {
      if (!solid.blocks || solid.placement.id === seat.id) continue;
      if (solid.top <= from.y - .6 || solid.bottom >= from.y + .6) continue;
      const inside = [1, -1].some(sign => solid.corners.every((corner, j) => {
        const next = solid.corners[(j + 1) % solid.corners.length]!;
        return sign * ((next.x - corner.x) * (point.z - corner.z)
          - (next.z - corner.z) * (point.x - corner.x)) >= 0;
      }));
      if (inside) return false;
    }
  }
  return true;
}

/** Swimming environment from the shared WorldSource water-volume
 * contract: the common `isSwimmableAt` predicate decides (authored
 * volume plus standing exclusion), so a bridge deck over water never
 * makes the water dry, a low causeway dam does, and standing on a
 * placed deck/pier solid (its `solidsNear` top) is walking, not
 * swimming. Outside the playable bounds the water ends, so the
 * swimmer stops at the ocean boundary instead of leaving the map.
 * Shore exit needs a dry support low enough to climb and a validated
 * stand (residency/collision are the caller's gate through `readyAt`). */
export function citySwimEnvironment(
    source: {
      layersAt(point: { x: number; z: number }): WorldLayer[];
      waterAt(point: { x: number; z: number }): WaterVolume | null;
      waterLevelAt(point: { x: number; z: number }): number;
      solidsNear?(point: { x: number; z: number }, radius: number):
        readonly { top: number;
          bounds: { min: { x: number; z: number };
            max: { x: number; z: number } } }[];
      readonly bounds: { min: { x: number; z: number }; max: { x: number; z: number } };
    },
    readyAt: (point: { x: number; z: number }, supportY: number) => boolean) {
  const drySupport = (point: { x: number; z: number }) => {
    const waterLevel = source.waterLevelAt(point);
    let best: number | null = null;
    for (const hit of source.layersAt(point)) {
      const dry = hit.role === 'ground'
        ? hit.y > waterLevel + .05
        : hit.role === 'road' && hit.y > waterLevel + .05
          && hit.y < waterLevel + 1.6;
      if (dry && (best === null || hit.y < best)) best = hit.y;
    }
    return best;
  };
  const inside = (point: { x: number; z: number }) =>
    point.x > source.bounds.min.x + 2 && point.x < source.bounds.max.x - 2
    && point.z > source.bounds.min.z + 2 && point.z < source.bounds.max.z - 2;
  // Placed deck/pier tops under the point join the standing exclusion.
  const placedTops = (point: { x: number; z: number }) =>
    (source.solidsNear?.(point, 0) ?? [])
      .filter(solid => point.x >= solid.bounds.min.x
        && point.x <= solid.bounds.max.x
        && point.z >= solid.bounds.min.z
        && point.z <= solid.bounds.max.z)
      .map(solid => solid.top);
  return {
    // Standing capsule: centre is the pose, bottom 0.9 below it.
    isWater: (point: { x: number; y: number; z: number }) =>
      inside(point) && isSwimmableAt(source, point,
        point.y, point.y - .9, placedTops(point)),
    isShore: (point: { x: number; z: number }) => {
      const y = drySupport(point);
      return y !== null && y <= source.waterLevelAt(point) + 2.2;
    },
    shoreSupportAt: (point: { x: number; z: number }) =>
      drySupport(point) ?? undefined,
    isReady: (point: { x: number; z: number }) => {
      if (!inside(point)) return false;
      const y = drySupport(point);
      return y !== null && y <= source.waterLevelAt(point) + 2.2 && readyAt(point, y);
    },
    swimCenterY: source.waterLevelAt({ x: 0, z: 0 }) + .35,
  };
}

/**
 * Spawn stand search: the exact authored point first, then widening
 * rings (16 directions, out to ~3.2 m) so a parked car or traffic
 * body on the spawn shifts the respawn beside it instead of spawning
 * inside it. Pure search over injected validators: `validate` is the
 * document standing check, `capsuleStand` the installed-collider
 * capsule check. Null means every candidate is blocked right now;
 * the caller keeps a pending respawn and retries.
 */
export function findSpawnStand(
    spawnPoint: { x: number; z: number }, spawnSupportY: number,
    validate: (point: { x: number; z: number }, preferredY: number) =>
      { ok: boolean; y?: number },
    capsuleStand: (point: { x: number; z: number }, supportY: number) =>
      { x: number; y: number; z: number } | null):
    { stand: { x: number; y: number; z: number }; supportY: number } | null {
  const exact = capsuleStand(spawnPoint, spawnSupportY);
  if (exact) return { stand: exact, supportY: spawnSupportY };
  for (const radius of [.3, .6, .9, 1.2, 1.6, 2, 2.5, 3.2])
    for (let i = 0; i < 16; i++) {
      const at = {
        x: spawnPoint.x + Math.cos(i / 16 * Math.PI * 2) * radius,
        z: spawnPoint.z + Math.sin(i / 16 * Math.PI * 2) * radius,
      };
      const result = validate(at, spawnSupportY);
      if (!result.ok || result.y === undefined) continue;
      const stand = capsuleStand(at, result.y);
      if (stand) return { stand, supportY: result.y };
    }
  return null;
}
