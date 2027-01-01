import type { EditorCatalog } from '../assets/catalog.ts';
import type { WildlifeSite } from '../wildlife/index.ts';
import type { Point } from '../world/island.ts';
import type { CityDocument } from './city.ts';
import { objectEntry } from './city-objects.ts';

/**
 * F148 actor markers become fixed figures/animals: each marker
 * placement patrols a small loop around its authored point with its
 * own catalog model and Walk clip, through the shared wildlife
 * controller both runtimes use. Wildlife exists only where a marker
 * seeds it; no marker, no animal. Characters patrol tighter than
 * animals. Support height is sampled per patrol corner so figures
 * follow terrain/decks instead of floating at the marker height.
 */
export function cityActorMarkerSites(
  doc: CityDocument, catalog: EditorCatalog,
  supportY: (point: Point) => number | null,
): WildlifeSite[] {
  const sites: WildlifeSite[] = [];
  for (const placement of doc.placements) {
    if (placement.role !== 'actor-marker') continue;
    const entry = objectEntry(catalog, placement.assetId);
    if (!entry || entry.source.kind !== 'model') continue;
    if (entry.category !== 'characters' && entry.category !== 'wildlife') continue;
    const homeY = supportY(placement.point);
    if (homeY === null) continue;
    const radius = entry.category === 'characters' ? 2.2 : 3.6;
    const cos = Math.cos(placement.yaw), sin = Math.sin(placement.yaw);
    const corner = (u: number, v: number) => {
      const point = {
        x: placement.point.x + u * cos + v * sin,
        z: placement.point.z - u * sin + v * cos,
      };
      return { ...point, y: supportY(point) ?? homeY };
    };
    const clips = entry.animationClips;
    sites.push({
      id: 'actor-marker:' + placement.id,
      model: entry.source.modelId,
      clip: clips.includes('Walk') ? 'Walk' : clips[0] ?? 'Walk',
      scale: placement.scale,
      speed: entry.category === 'characters' ? .8 : 1,
      pause: 4,
      radius: Math.max(.35, entry.dimensions[0] * placement.scale / 2),
      path: [
        corner(-radius, -radius), corner(radius, -radius),
        corner(radius, radius), corner(-radius, radius),
      ],
    });
  }
  return sites;
}
