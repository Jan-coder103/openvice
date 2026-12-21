import type { Bounds, Point } from './island.ts';

/** F120: weekly market layout on the F104 civic square. North row:
 * fruit/fish stalls. South row: three food trucks (registered model,
 * leased only while the market is present). Fountain, pergolas and the
 * east/west entrances stay clear; aisles run between the rows. */
export interface MarketStall {
  readonly id: string;
  readonly kind: 'fruit' | 'fish';
  readonly name: string;
  readonly center: Point;
  /** Where the vendor stands, behind the counter. */
  readonly vendor: Point;
  /** Where the player stands to buy, in front of the counter. */
  readonly counter: Point;
  readonly bounds: Bounds;
}
export interface MarketTruck {
  readonly id: string;
  readonly name: string;
  readonly center: Point;
  readonly vendor: Point;
  readonly counter: Point;
  readonly bounds: Bounds;
}

const stall = (id: string, kind: 'fruit' | 'fish', name: string, x: number): MarketStall => ({
  id, kind, name,
  center: { x, z: -157 },
  vendor: { x, z: -158.6 },
  counter: { x, z: -155.2 },
  bounds: { min: { x: x - 2.3, z: -158.1 }, max: { x: x + 2.3, z: -155.9 } },
});
const truck = (id: string, name: string, x: number): MarketTruck => ({
  id, name,
  center: { x, z: -130 },
  vendor: { x: x - 1.6, z: -132.4 },
  counter: { x, z: -132.7 },
  bounds: { min: { x: x - 2.96, z: -131.71 }, max: { x: x + 2.96, z: -128.29 } },
});

export const MARKET_STALLS: readonly MarketStall[] = [
  stall('market:fruit-west', 'fruit', 'Citrus & Mango', 1175),
  stall('market:fish-west', 'fish', 'Harbor Catch', 1180.6),
  stall('market:fruit-east', 'fruit', 'Palms Fruit Co.', 1187.4),
  stall('market:fish-east', 'fish', 'Sunset Fish Market', 1193),
];
export const MARKET_TRUCKS: readonly MarketTruck[] = [
  truck('market:truck-burger', 'Burger Truck', 1176),
  truck('market:truck-hotdog', 'Hotdog Truck', 1184),
  truck('market:truck-bakery', 'Bakery Truck', 1192),
];

export const MARKET = {
  center: { x: 1184, z: -144.5 },
  bounds: { min: { x: 1170, z: -163.25 }, max: { x: 1198, z: -126 } } satisfies Bounds,
  /** South square sign: schedule board when the market is closed. */
  sign: { x: 1188.2, z: -128.6 },
  preview: { x: 1184, z: -136 },
  /** Visitor browsing loop around the fountain, clear of both rows. */
  visitorLoop: [
    { x: 1177, z: -152 }, { x: 1184, z: -151 }, { x: 1191, z: -152 },
    { x: 1191, z: -137 }, { x: 1184, z: -136 }, { x: 1177, z: -137 },
  ] as readonly Point[],
} as const;

/** True when a point stands inside a stall/truck footprint. Market
 * collision is only leased in while the player is clear of these, so a
 * phase change never spawns a solid around the player. */
export function insideMarketFootprint(point: Point, padding = 0): boolean {
  return [...MARKET_STALLS, ...MARKET_TRUCKS].some(({ bounds }) =>
    point.x >= bounds.min.x - padding && point.x <= bounds.max.x + padding
    && point.z >= bounds.min.z - padding && point.z <= bounds.max.z + padding);
}
