import type { Point } from '../world/island.ts';
import type { Reward } from './wallet.ts';

/** F119: small gilded palms float at notable places on both islands.
 * Exploration reward only: no map marker, no mission point, walk-through
 * collection on foot. Collected IDs persist in the save; the counter is
 * the length of that list. */
export interface GoldenPalmSite {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly z: number;
}

export const GOLDEN_PALM_REWARD = 100;
export const GOLDEN_PALM_RANGE = 1.6;

export const GOLDEN_PALMS: readonly GoldenPalmSite[] = [
  // West island.
  { id: 'west-bridge', label: 'West bridge shoulder', x: -430, z: 101.6 },
  { id: 'airport', label: 'Palm Field apron', x: 21.4, z: -81.6 },
  { id: 'motel', label: 'Palms Motel pool deck', x: 67.74, z: 5.44 },
  { id: 'dealership', label: 'Suncoast Motors walkway', x: 187.2, z: -75 },
  { id: 'cafe', label: 'Palm Cup Café patio', x: 248.1, z: -167.7 },
  { id: 'workshop', label: 'Beachside Workshop approach', x: 227, z: 12 },
  { id: 'hospital', label: 'Town Hospital garden', x: 243, z: 32 },
  { id: 'lifeguard', label: 'South Beach lifeguard post', x: 296.5, z: 8.6 },
  { id: 'marina-pier', label: 'Public pier end', x: 310.6, z: -237.24 },
  { id: 'lighthouse', label: 'Lighthouse terrace path', x: 363, z: -190 },
  // East island.
  { id: 'east-arrival', label: 'East bridge landing', x: 597, z: -128 },
  { id: 'farm', label: 'Heron Key Farm gate track', x: 808, z: -256 },
  { id: 'prison', label: 'Prison entry apron', x: 902, z: -320 },
  { id: 'rural-construction', label: 'Rural construction path', x: 936, z: -121 },
  { id: 'skyline', label: 'Marlin Tower arcade', x: 1184, z: -201 },
  { id: 'city-construction', label: 'Downtown construction gate', x: 1178, z: -264 },
  { id: 'civic-square', label: 'Civic Square fountain', x: 1184, z: -138.5 },
  { id: 'diner', label: 'Sunline Diner approach', x: 1140, z: -126.5 },
  { id: 'parking-deck', label: 'Public parking foot ramp', x: 1216.4, z: -104 },
  { id: 'waterfront', label: 'Sunset lookout pier', x: 1184, z: 126.9 },
];

const known = new Set(GOLDEN_PALMS.map(site => site.id));
export const isGoldenPalmId = (value: unknown): value is string =>
  typeof value === 'string' && known.has(value);

export function createGoldenPalms(
  credit: (reward: Reward) => boolean,
  restored: readonly string[] = [],
) {
  const collected = new Set(restored.filter(isGoldenPalmId));
  return {
    /** Walk-through collection; returns the site when this call collected it. */
    collect(point: Point): GoldenPalmSite | null {
      for (const site of GOLDEN_PALMS) {
        if (collected.has(site.id)) continue;
        if (Math.hypot(point.x - site.x, point.z - site.z) > GOLDEN_PALM_RANGE) continue;
        const count = collected.size + 1;
        const label = count >= GOLDEN_PALMS.length
          ? `Golden palm · ${count}/${GOLDEN_PALMS.length} · all found!`
          : `Golden palm · ${count}/${GOLDEN_PALMS.length}`;
        if (!credit({ id: `golden-palm:${site.id}`, amount: GOLDEN_PALM_REWARD, label })) return null;
        collected.add(site.id);
        return site;
      }
      return null;
    },
    snapshot: () => ({
      collected: GOLDEN_PALMS.filter(site => collected.has(site.id)).map(site => site.id),
      count: collected.size,
      total: GOLDEN_PALMS.length,
    }),
  };
}
