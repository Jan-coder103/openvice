import type { EditorCatalog } from '../assets/catalog.ts';
import type { Point } from '../world/island.ts';
import type { WorldSource } from '../world/world-source.ts';
import type { CityDocument, Zone } from './city.ts';
import { objectEntry } from './city-objects.ts';
import { pointInLot } from './city-zoning.ts';

/**
 * F148 semantic life context for a city point: zone density/kind,
 * town/coastal/industrial/nature ambience inputs and traffic density,
 * all derived from the document (zones, parcels, placements) and the
 * world source surface — never from original-world coordinates.
 * Harbour ambience has no zone kind of its own; marina placements are
 * its semantic source, industrial zones/placements the hum source.
 */
export type CityLifeContext = {
  readonly zoneKind: Zone['kind'] | null;
  /** Pedestrian density input 1..3 (baseline 2 in built-up areas). */
  readonly zoneDensity: number;
  /** Ambience town input: 0 = no town, else zone density. */
  readonly townDensity: number;
  /** Dense traffic variant mix (downtown equivalent). */
  readonly dense: boolean;
  readonly coastal: boolean;
  readonly industrialDistance: number;
  readonly natureDensity: number;
};

const TOWN_KINDS = new Set<Zone['kind']>(['residential', 'commercial', 'office']);

function segmentDistance(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dz = b.z - a.z;
  const length2 = dx * dx + dz * dz;
  const t = length2 > 0
    ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / length2))
    : 0;
  return Math.hypot(point.x - (a.x + dx * t), point.z - (a.z + dz * t));
}

function polygonDistance(point: Point, points: readonly Point[]): number {
  if (points.length < 3) return Infinity;
  if (pointInLot(point, points)) return 0;
  let best = Infinity;
  for (let i = 0; i < points.length; i++)
    best = Math.min(best, segmentDistance(point, points[i]!, points[(i + 1) % points.length]!));
  return best;
}

/** Zone owning a point: parcel first, then standalone zone polygons. */
export function cityZoneAt(doc: CityDocument, point: Point): Zone | null {
  const parcel = doc.parcels.find(candidate => pointInLot(point, candidate.points));
  if (parcel) {
    const zone = doc.zones.find(candidate => candidate.id === parcel.zoneId);
    if (zone) return zone;
  }
  return doc.zones.find(zone => pointInLot(point, zone.points)) ?? null;
}

export function createCityLifeContext(
  doc: CityDocument, catalog: EditorCatalog, source: WorldSource,
): (point: Point) => CityLifeContext {
  const industrialZones = doc.zones.filter(zone => zone.kind === 'industrial');
  const industrialPoints: Point[] = [];
  const buildingPoints: Point[] = [];
  const vegetationPoints: Point[] = [];
  for (const placement of doc.placements) {
    const entry = objectEntry(catalog, placement.assetId);
    if (!entry) continue;
    if (entry.category === 'props/marina' || entry.category === 'props/industrial')
      industrialPoints.push(placement.point);
    else if (entry.category === 'buildings') buildingPoints.push(placement.point);
    else if (entry.category === 'vegetation') vegetationPoints.push(placement.point);
  }
  const nearCount = (points: readonly Point[], at: Point, radius: number) =>
    points.reduce((count, point) =>
      count + (Math.hypot(point.x - at.x, point.z - at.z) <= radius ? 1 : 0), 0);
  return point => {
    const zone = cityZoneAt(doc, point);
    const builtUp = nearCount(buildingPoints, point, 50) > 0;
    const townDensity = zone && TOWN_KINDS.has(zone.kind) ? zone.density
      : builtUp ? 2 : 0;
    const zoneDensity = zone?.density ?? (builtUp ? 2 : 1);
    const dense = zone !== null && (zone.density === 3
      || ((zone.kind === 'commercial' || zone.kind === 'office') && zone.density >= 2));
    const offsets = [[0, 0], [18, 0], [-18, 0], [0, 18], [0, -18],
      [13, 13], [13, -13], [-13, 13], [-13, -13]] as const;
    const coastal = offsets.some(([dx, dz]) => {
      const at = { x: point.x + dx, z: point.z + dz };
      if (Math.abs(at.x) >= doc.extent / 2 || Math.abs(at.z) >= doc.extent / 2)
        return false;
      const kind = source.surfaceAt(at).kind;
      return kind === 'sand' || kind === 'water';
    });
    let industrialDistance = Infinity;
    for (const candidate of industrialZones)
      industrialDistance = Math.min(industrialDistance,
        polygonDistance(point, candidate.points));
    for (const at of industrialPoints)
      industrialDistance = Math.min(industrialDistance,
        Math.hypot(at.x - point.x, at.z - point.z));
    const natureDensity = zone?.kind === 'vegetation' ? zone.density
      : Math.min(3, Math.floor(nearCount(vegetationPoints, point, 40) / 4));
    return {
      zoneKind: zone?.kind ?? null, zoneDensity, townDensity, dense,
      coastal, industrialDistance, natureDensity,
    };
  };
}
