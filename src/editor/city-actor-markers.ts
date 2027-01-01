import type { EditorCatalog } from '../assets/catalog.ts';
import type { WildlifeSite } from '../wildlife/index.ts';
import type { Point } from '../world/island.ts';
import type { CityDocument } from './city.ts';
import { objectEntry } from './city-objects.ts';

/**
 * F148 actor markers become fixed figures/animals. Each marker
 * patrols only a loop whose every segment is validated dry,
 * supported at the marker's level, gently sloped and clear of
 * solids; support is sampled along the loop so figures follow
 * terrain/decks. A marker with no valid loop (water edge, small
 * island, inside a building) stays visible as a stationary figure
 * at its authored point instead of walking over water or vanishing.
 * Human markers are living actors (collision/witness body in play);
 * animals are decorative wildlife. Wildlife exists only where a
 * marker seeds it; no marker, no animal.
 */
export function cityActorMarkerSites(
  doc: CityDocument, catalog: EditorCatalog,
  supportY: (point: Point, nearY?: number) => number | null,
  clear?: (point: Point, radius: number, y: number, ignoreId: string) => boolean,
): WildlifeSite[] {
  const sites: WildlifeSite[] = [];
  for (const placement of doc.placements) {
    if (placement.role !== 'actor-marker') continue;
    const entry = objectEntry(catalog, placement.assetId);
    if (!entry || entry.source.kind !== 'model') continue;
    if (entry.category !== 'characters' && entry.category !== 'wildlife') continue;
    const homeY = supportY(placement.point);
    if (homeY === null) continue;
    const human = entry.category === 'characters';
    const radius = Math.max(.35, entry.dimensions[0] * placement.scale / 2);
    const cos = Math.cos(placement.yaw), sin = Math.sin(placement.yaw);
    const at = (u: number, v: number): Point => ({
      x: placement.point.x + u * cos + v * sin,
      z: placement.point.z - u * sin + v * cos,
    });
    // Validate a candidate loop segment by segment; shrink until a
    // dry, clear, connected loop fits, else stand at home.
    const loop = (reach: number) => {
      const corners = [at(-reach, -reach), at(reach, -reach),
        at(reach, reach), at(-reach, reach)];
      const points: { x: number; z: number; y: number }[] = [];
      for (let i = 0; i < corners.length; i++) {
        const a = corners[i]!, b = corners[(i + 1) % corners.length]!;
        const span = Math.hypot(b.x - a.x, b.z - a.z);
        const samples = Math.max(2, Math.ceil(span / .6));
        for (let j = 0; j < samples; j++) {
          const point = {
            x: a.x + (b.x - a.x) * j / samples,
            z: a.z + (b.z - a.z) * j / samples,
          };
          const y = supportY(point, homeY);
          if (y === null || Math.abs(y - homeY) > 1.6) return null;
          const previous = points.at(-1);
          if (previous && Math.abs(y - previous.y) > .55) return null;
          if (clear && !clear(point, radius, y, placement.id)) return null;
          // Keep intermediate support samples so height follows the
          // ground along the segment, not corner interpolation.
          if (j % 3 === 0 || j === samples - 1) points.push({ ...point, y });
        }
      }
      return points;
    };
    const reach = human ? 2.2 : 3.6;
    const path = loop(reach) ?? loop(reach * .6) ?? loop(reach * .35)
      ?? [{ ...placement.point, y: homeY }, { ...placement.point, y: homeY }];
    const clips = entry.animationClips;
    sites.push({
      id: 'actor-marker:' + placement.id,
      model: entry.source.modelId,
      clip: clips.includes('Walk') ? 'Walk' : clips[0] ?? 'Walk',
      scale: placement.scale,
      speed: human ? .8 : 1,
      pause: 4,
      radius,
      ...(human ? { living: true as const, yaw: placement.yaw } : {}),
      path,
    });
  }
  return sites;
}
