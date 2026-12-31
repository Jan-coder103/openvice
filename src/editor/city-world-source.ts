import { CITY_CAPABILITIES } from '../world/world-source.ts';
import type { WorldSource, WorldSurface } from '../world/world-source.ts';
import type { CityDocument } from './city.ts';
import { createCitySupportIndex } from './city-support.ts';
import type { CitySupportIndex } from './city-support.ts';

/**
 * F147 city adapter over the existing compiler data. Surface/support
 * answers are exact document queries (terrain triangle interpolation and
 * road/bridge decks) through the immutable spatial support index,
 * independent of which detail tiles are resident, so swimming, tracks,
 * wet ground and teleport validation never depend on streaming state
 * and never scan the whole road graph per actor. No original-coordinate
 * site is ever consulted. Callers that already built an index (play
 * session, standing validator) pass it in to share one construction.
 */
export function cityWorldSource(doc: CityDocument,
    index: CitySupportIndex = createCitySupportIndex(doc)): WorldSource {
  const half = doc.extent / 2;
  const surfaceAt = (point: { x: number; z: number }): WorldSurface => {
    const support = index.surfaceAt(point);
    return support
      ? { kind: support.surface, y: support.y, water: false }
      : { kind: 'water', y: doc.settings.waterLevel, water: true };
  };
  const supportY = (point: { x: number; z: number }): number | null =>
    index.supportY(point);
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
