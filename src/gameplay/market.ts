import type { LightPhase } from '../rendering/day-night.ts';
import type { ResidentPose } from '../pedestrians/index.ts';
import { MARKET, MARKET_STALLS, MARKET_TRUCKS } from '../world/market.ts';
import type { Point } from '../world/island.ts';

/** F120: weekly market. The world has no weekday calendar, so the
 * persisted world-day counter is the week: day 0 is a Saturday (market
 * day, discoverable in the first session), then every seventh day.
 * Stalls and trucks stand dawn through day; dusk/night the square is
 * clear again. Food heals; there is no stamina system to feed. */
export const WEEKDAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday',
  'Wednesday', 'Thursday', 'Friday'] as const;

export interface MarketSchedule {
  readonly weekday: string;
  readonly marketDay: boolean;
  readonly open: boolean;
  /** Days until the next market day; 0 on market day itself. */
  readonly nextMarketInDays: number;
}

export function marketSchedule(worldDay: number, phase: LightPhase): MarketSchedule {
  const day = Number.isSafeInteger(worldDay) && worldDay > 0 ? worldDay : 0;
  const index = day % WEEKDAYS.length;
  const marketDay = index === 0;
  return {
    weekday: WEEKDAYS[index]!,
    marketDay,
    open: marketDay && (phase === 'dawn' || phase === 'day'),
    nextMarketInDays: marketDay ? 0 : WEEKDAYS.length - index,
  };
}

export interface MarketItem {
  readonly id: string;
  readonly vendorId: string;
  readonly name: string;
  readonly price: number;
  readonly heal: number;
}

export const MARKET_ITEMS: readonly MarketItem[] = [
  { id: 'citrus-cup', vendorId: 'market:fruit-west', name: 'Citrus cup', price: 6, heal: 15 },
  { id: 'mango-box', vendorId: 'market:fruit-west', name: 'Mango box', price: 12, heal: 35 },
  { id: 'grilled-fish', vendorId: 'market:fish-west', name: 'Grilled fish', price: 14, heal: 40 },
  { id: 'fish-sandwich', vendorId: 'market:fish-west', name: 'Fish sandwich', price: 9, heal: 25 },
  { id: 'fruit-salad', vendorId: 'market:fruit-east', name: 'Fruit salad', price: 8, heal: 22 },
  { id: 'orange-bag', vendorId: 'market:fruit-east', name: 'Bag of oranges', price: 10, heal: 30 },
  { id: 'shrimp-skewer', vendorId: 'market:fish-east', name: 'Shrimp skewer', price: 13, heal: 36 },
  { id: 'catch-of-the-day', vendorId: 'market:fish-east', name: 'Catch of the day', price: 16, heal: 48 },
  { id: 'burger', vendorId: 'market:truck-burger', name: 'Burger', price: 11, heal: 35 },
  { id: 'fries', vendorId: 'market:truck-burger', name: 'Fries', price: 5, heal: 14 },
  { id: 'hotdog', vendorId: 'market:truck-hotdog', name: 'Hotdog', price: 8, heal: 25 },
  { id: 'corn-dog', vendorId: 'market:truck-hotdog', name: 'Corn dog', price: 7, heal: 20 },
  { id: 'muffin', vendorId: 'market:truck-bakery', name: 'Muffin', price: 5, heal: 12 },
  { id: 'baguette-sandwich', vendorId: 'market:truck-bakery', name: 'Baguette sandwich', price: 10, heal: 30 },
];

export interface MarketVendor {
  readonly id: string;
  readonly name: string;
  readonly counter: Point;
  readonly items: readonly MarketItem[];
}

export const MARKET_VENDORS: readonly MarketVendor[] = [
  ...MARKET_STALLS, ...MARKET_TRUCKS,
].map(vendor => ({
  id: vendor.id, name: vendor.name, counter: vendor.counter,
  items: MARKET_ITEMS.filter(item => item.vendorId === vendor.id),
}));

export type MarketBuyResult =
  | { readonly ok: true; readonly item: MarketItem; readonly healed: number }
  | { readonly ok: false; readonly reason: 'unknown' | 'unaffordable' | 'full' };

export function createMarket(
  spend: (amount: number) => boolean,
  heal: (amount: number) => number,
) {
  return {
    buy(itemId: string, health: { current: number; max: number }): MarketBuyResult {
      const item = MARKET_ITEMS.find(candidate => candidate.id === itemId);
      if (!item) return { ok: false, reason: 'unknown' };
      if (health.current >= health.max) return { ok: false, reason: 'full' };
      if (!spend(item.price)) return { ok: false, reason: 'unaffordable' };
      return { ok: true, item, healed: heal(item.heal) };
    },
  };
}

/** Vendor + visitor poses while the market stands. Vendors stay behind
 * their counters; visitors stroll the fountain loop and pause to browse
 * facing the rows. Pure sampling, cast ownership stays in main. */
export function sampleMarketCast(seconds: number): readonly {
  readonly id: string; readonly vendor: boolean; readonly pose: ResidentPose;
}[] {
  const cast: { id: string; vendor: boolean; pose: ResidentPose }[] = [];
  for (const stall of MARKET_STALLS)
    cast.push({ id: `${stall.id}:vendor`, vendor: true,
      pose: { ...stall.vendor, yaw: 0, seconds, motion: 'idle', shopPose: 'serve' } });
  for (const truck of MARKET_TRUCKS)
    cast.push({ id: `${truck.id}:vendor`, vendor: true,
      pose: { ...truck.vendor, yaw: Math.PI, seconds, motion: 'idle', shopPose: 'serve' } });
  const loop = MARKET.visitorLoop;
  const legSeconds = 7;
  for (let i = 0; i < 6; i++) {
    const local = ((seconds + i * legSeconds) % (legSeconds * loop.length)
      + legSeconds * loop.length) % (legSeconds * loop.length);
    const leg = Math.floor(local / legSeconds);
    const t = (local - leg * legSeconds) / legSeconds;
    const from = loop[leg]!, to = loop[(leg + 1) % loop.length]!;
    // Walk the first 70% of a leg, then browse facing the nearest row.
    const walk = Math.min(1, t / .7);
    const x = from.x + (to.x - from.x) * walk;
    const z = from.z + (to.z - from.z) * walk;
    const browsing = t >= .7;
    cast.push({ id: `market:visitor-${i}`, vendor: false, pose: {
      x, z, seconds,
      yaw: browsing ? (z < MARKET.center.z ? Math.PI : 0)
        : Math.atan2(to.x - from.x, to.z - from.z),
      motion: browsing ? 'idle' : 'walk',
      ...(browsing ? { shopPose: 'order' as const } : {}),
    } });
  }
  return cast;
}
