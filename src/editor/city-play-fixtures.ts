import type { EditorCatalog } from '../assets/catalog.ts';
import type { CityDocument, Placement } from './city.ts';
import { objectEntry, objectSourceScale } from './city-objects.ts';
import { cityGround } from './city-view-data.ts';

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
