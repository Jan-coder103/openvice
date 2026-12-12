import { hold, place as p, walk } from './retail.ts';
import type { RetailLeg, RetailSite } from './retail.ts';
import { getIslandInterior } from '../world/island-interiors.ts';

const outside = 'exterior', inside = 'interior';
const supermarket = getIslandInterior('supermarket')!;
const marketFront = p(supermarket.entrance.x, supermarket.entrance.z + 10.1);
const marketDoor = p(-.65, 4.75), marketAisle = p(-1.03, 1.25), groceries = p(-1.03, -.8);
const checkout = p(3.12, 2.8);
const marketRoute = [
  ...walk(outside, 'approach', [marketFront, supermarket.entrance]),
  ...walk(inside, 'browse', [marketDoor, p(-.66, 2.5), marketAisle, groceries]),
  hold(inside, 'browse', groceries, 2.6, -Math.PI / 2),
  ...walk(inside, 'browse', [groceries, marketAisle, p(3.12, 1.3), checkout]),
  hold(inside, 'order', checkout, 2.8, Math.PI / 2),
  ...walk(inside, 'leave', [checkout, p(3.12, 4.5), marketDoor]),
  ...walk(outside, 'leave', [supermarket.entrance, marketFront]),
] satisfies RetailLeg[];

export const MARKET_RETAIL: RetailSite = {
  id: supermarket.id, name: supermarket.name, anchor: supermarket.entrance,
  staff: { zone: inside, point: p(2.77, 3.48), yaw: -.75 }, routes: [marketRoute],
};

export const ISLAND_RETAIL: readonly RetailSite[] = [MARKET_RETAIL];
