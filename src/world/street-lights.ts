import type { PropDefinition } from '../props/index';
import { getTrafficLanePaths, isInsideBuildingSolid, PROMENADE, surfaceAt } from './island.ts';
import type { Point } from './island.ts';
import { CIVIC } from './civic-square.ts';

export interface StreetLightSite {
  readonly id: string;
  readonly definition: PropDefinition;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly yaw: number;
  readonly road: 'boulevard' | 'local' | 'promenade' | 'civic';
}

function samplePath(points: readonly Point[], spacing: number, offset: number,
  phase: number): { point: Point; yaw: number }[] {
  const result: { point: Point; yaw: number }[] = [];
  let travelled = 0, next = phase;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    while (next <= travelled + length) {
      const t = length === 0 ? 0 : (next - travelled) / length;
      const dx = (b.x - a.x) / (length || 1), dz = (b.z - a.z) / (length || 1);
      // Right of travel is the outside verge for the outer lane of each
      // road. The cobra-head arm runs along local +Z, so the lamp yaw is
      // the travel yaw turned 90 degrees: the arm reaches back over the
      // curb and carriageway instead of running parallel to the sidewalk
      // (owner feedback 2026-12-17).
      result.push({
        point: { x: a.x + (b.x - a.x) * t - dz * offset, z: a.z + (b.z - a.z) * t + dx * offset },
        yaw: Math.atan2(dx, dz) + Math.PI / 2,
      });
      next += spacing;
    }
    travelled += length;
  }
  return result;
}

/** F078: knockdown street lights, dense on the boulevard, sparse locally.
 * Sites sit beyond the sidewalk and clear buildings/planting; residency and
 * physics reuse the interactive-prop streaming in main. */
export function createStreetLightSites(get: (id: string) => PropDefinition): StreetLightSite[] {
  const definition = get('street-light');
  const sites: StreetLightSite[] = [];
  const clear = (point: Point): boolean => {
    const surface = surfaceAt(point);
    if (surface === 'asphalt' || surface === 'concrete' || surface === 'water') return false;
    if (isInsideBuildingSolid(point, .6)) return false;
    return sites.every(site => Math.hypot(site.position.x - point.x, site.position.z - point.z) >= 17);
  };
  for (const path of getTrafficLanePaths()) {
    const boulevard = path.kind === 'boulevard';
    if (boulevard && !path.id.endsWith(':1')) continue;
    if (path.kind === 'connector') continue;
    const spacing = boulevard ? 26 : 52;
    const offset = boulevard ? 5.6 : 3.6;
    const phase = path.id.includes('west') ? spacing / 2 : spacing * .25;
    for (const { point, yaw } of samplePath(path.points, spacing, offset, phase)) {
      // Prefer the verge; step outward/inward past driveways and
      // crossings. The arm direction (sin yaw, cos yaw) points from the
      // verge back toward the carriageway.
      const px = Math.sin(yaw), pz = Math.cos(yaw);
      const chosen = [0, 1.4, -1, 2.6].map(shift => ({ x: point.x + px * shift, z: point.z + pz * shift }))
        .find(candidate => clear(candidate));
      if (!chosen) continue;
      const placed = chosen;
      sites.push({
        id: `lamp:${sites.length}`, definition,
        position: { x: placed.x, y: .03, z: placed.z }, yaw,
        road: boulevard ? 'boulevard' : 'local',
      });
    }
  }
  // F092 promenade lamps join the same knockdown pool and night budget;
  // they stand on the paved band, so only spacing and solids filter them.
  for (const item of PROMENADE.furniture) {
    if (item.kind !== 'lamp') continue;
    if (isInsideBuildingSolid(item.position, .6)) continue;
    if (!sites.every(site => Math.hypot(site.position.x - item.position.x,
      site.position.z - item.position.z) >= 17)) continue;
    sites.push({
      id: item.id, definition,
      position: { x: item.position.x, y: .03, z: item.position.z }, yaw: item.yaw,
      road: 'promenade',
    });
  }
  // F104 square and park lamps join the same pool and night budget; they
  // stand on authored paving, so only spacing and solids filter them.
  for (const item of CIVIC.furniture) {
    if (item.kind !== 'lamp') continue;
    if (isInsideBuildingSolid(item.position, .6)) continue;
    if (!sites.every(site => Math.hypot(site.position.x - item.position.x,
      site.position.z - item.position.z) >= 17)) continue;
    sites.push({
      id: item.id, definition,
      position: { x: item.position.x, y: .03, z: item.position.z }, yaw: item.yaw,
      road: 'civic',
    });
  }
  return sites;
}
