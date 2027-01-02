import {
  CITY_CAPABILITIES, layerQueries, projectToBounds, readinessBinding,
} from '../world/world-source.ts';
import type {
  WaterVolume, WorldLayer, WorldMapLayer, WorldSite, WorldSource,
} from '../world/world-source.ts';
import type { Point } from '../world/island.ts';
import { CITY_TILE_CELLS, expandRle, tileKey } from './city.ts';
import type { CityDocument } from './city.ts';
import { SURFACES } from './map.ts';
import { cityLaneGraph, joinedRoadView, roadRoute } from './city-road-network.ts';
import { roadHalf } from './city-road-profiles.ts';
import { createCitySupportIndex } from './city-support.ts';
import type { CitySolidIndex, CitySupportIndex } from './city-support.ts';

/**
 * F147 city adapter over the existing compiler data. Layer answers are
 * exact document queries (terrain triangle interpolation, road/bridge
 * decks, local water level) through the immutable spatial support
 * index, independent of which detail tiles are resident, so swimming,
 * tracks, wet ground and teleport validation never depend on streaming
 * state and never scan the whole road graph per actor. A bridge over
 * water yields deck + water layers: driving on it, walking under it
 * (where ground exists) and swimming under it resolve by contact
 * height. No original-coordinate site is ever consulted. Callers that
 * already built indexes (play session) pass them in to share one
 * construction; without a solid index `solidsNear` is empty and
 * readiness stays unbound until the session binds residency.
 */
export function cityWorldSource(doc: CityDocument,
    index: CitySupportIndex = createCitySupportIndex(doc),
    solids?: CitySolidIndex): WorldSource {
  const half = doc.extent / 2;
  const bounds = { min: { x: -half, z: -half }, max: { x: half, z: half } };
  const level = doc.settings.waterLevel;
  /**
   * Layer stack plus authored water volume from one support query.
   * Terrain below the document level is lake bed, terrain above it is
   * dry ground that displaces the volume; a bridge profile is a deck
   * over the volume, a road profile is a solid causeway dam (no
   * volume where the road layer lies, even over a submerged bed).
   * The volume is present at a bridge, or over a submerged bed /
   * water cell without a road; dry land never gets invented water.
   */
  const analyze = (point: Point):
      { layers: WorldLayer[]; volume: WaterVolume | null } => {
    const ground = index.groundAt(point);
    const waterCell = ground.surface === 'water';
    const layers: WorldLayer[] = index.supports(point).map(hit => {
      if (hit.kind === 'ground' && index.lotPatchAt) {
        const patch = index.lotPatchAt(point);
        if (patch) {
          const y = hit.y + patch.lift;
          return {
            kind: patch.surface, y, water: false,
            role: y < level ? 'bed' as const : 'ground' as const,
          };
        }
      }
      return {
        kind: hit.surface, y: hit.y, water: false,
        role: hit.kind === 'bridge' ? 'deck' as const
          : hit.kind === 'road' ? 'road' as const
          : hit.y < level ? 'bed' as const : 'ground' as const,
      };
    });
    const hasRoad = layers.some(layer => layer.role === 'road');
    const hasDeck = layers.some(layer => layer.role === 'deck');
    const bedY = waterCell ? null : ground.y;
    const volume: WaterVolume | null = hasRoad ? null
      : hasDeck || waterCell || ground.y < level
        ? { level, bedY } : null;
    if (volume) layers.push({
      kind: 'water', y: level, water: true, role: 'water',
    });
    layers.sort((a, b) => b.y - a.y);
    return { layers, volume };
  };
  const queries = layerQueries(
    point => analyze(point).layers,
    point => analyze(point).volume,
    level);
  const readiness = readinessBinding();
  let lanes: ReturnType<WorldSource['lanes']> | null = null;
  let mapLayers: readonly WorldMapLayer[] | null = null;
  const sites: WorldSite[] = [
    ...(doc.spawn ? [{
      id: 'spawn', role: 'spawn', point: { ...doc.spawn },
      bounds: {
        min: { x: doc.spawn.x - 1, z: doc.spawn.z - 1 },
        max: { x: doc.spawn.x + 1, z: doc.spawn.z + 1 },
      },
    }] : []),
    ...doc.placements
      .filter(placement => placement.poi || placement.role !== 'static')
      .map(placement => ({
        id: placement.id, role: placement.poi ?? placement.role, point: { ...placement.point },
        bounds: {
          min: { x: placement.point.x - 1, z: placement.point.z - 1 },
          max: { x: placement.point.x + 1, z: placement.point.z + 1 },
        },
      })),
  ];
  return {
    kind: 'city',
    id: doc.id,
    name: doc.name,
    revision: doc.revision,
    bounds,
    spawn: doc.spawn ? { ...doc.spawn } : null,
    waterLevel: doc.settings.waterLevel,
    capabilities: CITY_CAPABILITIES,
    ...queries,
    ...readiness,
    sites: () => sites,
    sitesByRole: role => sites.filter(site => site.role === role),
    lanes: () => {
      if (!lanes) {
        const graph = cityLaneGraph(doc);
        lanes = {
          vehicle: graph.lanes.map(lane => ({
            id: lane.id, kind: 'vehicle' as const, points: lane.points,
            next: (graph.next.get(lane.id) ?? []).map(next => next.id),
            speed: lane.speed,
          })),
          foot: graph.foot.map(lane => ({
            id: lane.id, kind: 'foot' as const, points: lane.points,
            next: (graph.walking.get(lane.to) ?? [])
              .filter(next => next.id !== lane.id).map(next => next.id),
            speed: lane.speed,
          })),
        };
      }
      return lanes;
    },
    solidsNear: (point, radius) => (solids?.near(point) ?? [])
      .filter(solid => {
        const xs = solid.corners.map(corner => corner.x);
        const zs = solid.corners.map(corner => corner.z);
        return Math.max(...xs) >= point.x - radius
          && Math.min(...xs) <= point.x + radius
          && Math.max(...zs) >= point.z - radius
          && Math.min(...zs) <= point.z + radius;
      })
      .map(solid => ({
        id: solid.placement.id,
        bounds: {
          min: {
            x: Math.min(...solid.corners.map(corner => corner.x)),
            z: Math.min(...solid.corners.map(corner => corner.z)),
          },
          max: {
            x: Math.max(...solid.corners.map(corner => corner.x)),
            z: Math.max(...solid.corners.map(corner => corner.z)),
          },
        },
        bottom: solid.bottom, top: solid.top, building: solid.building,
      })),
    project: point => projectToBounds(bounds, point),
    mapLayers: () => mapLayers ??= cityMapLayers(doc),
    landmarks: () => doc.spawn
      ? [{ x: doc.spawn.x, z: doc.spawn.z, label: 'S' }] : [],
  };
}

/**
 * Minimap layers from the document alone: terrain cells aggregated
 * into dominant-surface blocks (run-merged per row, bounded rect
 * count), roads as asphalt ribbons along their routes. Building
 * footprints stay a session concern (they need the catalog).
 */
export function cityMapLayers(doc: CityDocument): WorldMapLayer[] {
  const half = doc.extent / 2;
  const cells = Math.round(doc.extent / doc.cellSize);
  const block = doc.extent >= 2048 ? 8 : doc.extent >= 1024 ? 4 : 2;
  const grid = new Map<string, number[]>();
  for (const tile of doc.tiles)
    grid.set(tileKey(tile.tx, tile.tz), expandRle(tile.surfaces, CITY_TILE_CELLS ** 2));
  const surfaceAtCell = (cx: number, cz: number): number => {
    const tile = grid.get(tileKey(Math.floor(cx / CITY_TILE_CELLS), Math.floor(cz / CITY_TILE_CELLS)));
    return tile ? tile[(cz % CITY_TILE_CELLS) * CITY_TILE_CELLS + cx % CITY_TILE_CELLS]! : 0;
  };
  const layers: WorldMapLayer[] = [];
  for (let bz = 0; bz < cells; bz += block) {
    let runKind: string | null = null, runStart = 0;
    const flush = (endX: number) => {
      if (!runKind) return;
      const x0 = -half + runStart * doc.cellSize, x1 = -half + endX * doc.cellSize;
      const z0 = -half + bz * doc.cellSize, z1 = -half + Math.min(cells, bz + block) * doc.cellSize;
      layers.push({ kind: runKind, polygon: [
        { x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }] });
      runKind = null;
    };
    for (let bx = 0; bx < cells; bx += block) {
      const counts = new Array<number>(SURFACES.length).fill(0);
      for (let dz = 0; dz < block && bz + dz < cells; dz++)
        for (let dx = 0; dx < block && bx + dx < cells; dx++)
          counts[surfaceAtCell(bx + dx, bz + dz)]!++;
      let best = 0;
      for (let i = 1; i < counts.length; i++) if (counts[i]! > counts[best]!) best = i;
      const kind = best === 0 ? null : SURFACES[best]!;
      if (kind !== runKind) { flush(bx); runKind = kind; runStart = bx; }
    }
    flush(cells);
  }
  let roadQuads = 0;
  for (const edge of joinedRoadView(doc).roadEdges) {
    const route = roadRoute(edge);
    if (!route) continue;
    const halfWidth = roadHalf(route.profile);
    for (let i = 1; i < route.points.length && roadQuads < 6000; i++, roadQuads++) {
      const a = route.points[i - 1]!, b = route.points[i]!;
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      if (length < .5) continue;
      const nx = -(b.z - a.z) / length * halfWidth, nz = (b.x - a.x) / length * halfWidth;
      layers.push({ kind: 'asphalt', polygon: [
        { x: a.x + nx, z: a.z + nz }, { x: b.x + nx, z: b.z + nz },
        { x: b.x - nx, z: b.z - nz }, { x: a.x - nx, z: a.z - nz }] });
    }
  }
  return layers;
}
