import { CITY_CAPABILITIES } from '../world/world-source.ts';
import type { WorldSource, WorldSurface } from '../world/world-source.ts';
import type { Point } from '../world/island.ts';
import type { CityDocument } from './city.ts';
import { cityGround } from './city-view-data.ts';
import { joinedRoadView, roadDeckY, roadRoute } from './city-road-network.ts';
import { project, roadHalf } from './city-road-profiles.ts';

/**
 * F147 city adapter over the existing compiler data. Surface/support
 * answers are exact document queries (terrain triangle interpolation and
 * road/bridge decks), independent of which detail tiles are resident, so
 * swimming, tracks, wet ground and teleport validation never depend on
 * streaming state. No original-coordinate site is ever consulted.
 */
export function cityWorldSource(doc: CityDocument): WorldSource {
  const joined = joinedRoadView(doc);
  const routes = joined.roadEdges.flatMap(edge => {
    const route = roadRoute(edge);
    return route ? [route] : [];
  });
  const half = doc.extent / 2;
  const surfaceAt = (point: Point): WorldSurface => {
    const ground = cityGround(doc, point);
    return { kind: ground.surface, y: ground.y, water: ground.surface === 'water' };
  };
  const supportY = (point: Point): number | null => {
    const ground = cityGround(doc, point);
    let y = ground.surface === 'water' ? null : ground.y;
    for (const route of routes) {
      const hit = project(route.points, point);
      if (hit && hit.d <= roadHalf(route.profile))
        y = Math.max(y ?? -Infinity, roadDeckY(doc, route, hit.s, point));
    }
    return y;
  };
  return {
    kind: 'city',
    id: doc.id,
    name: doc.name,
    revision: doc.revision,
    bounds: { min: { x: -half, z: -half }, max: { x: half, z: half } },
    spawn: doc.spawn ? { ...doc.spawn } : null,
    waterLevel: doc.settings.waterLevel,
    capabilities: CITY_CAPABILITIES,
    surfaceAt,
    supportY,
    isWater: point => supportY(point) === null,
  };
}
