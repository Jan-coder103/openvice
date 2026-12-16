import { DOWNTOWN_SHOPS } from '../world/downtown-shops.ts';
import { hold, place as p, walk } from './retail.ts';
import type { RetailLeg, RetailSite } from './retail.ts';
import { FOOD_TRUCK, STAND } from '../world/retail-fixtures.ts';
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

const cafe = getIslandInterior('north-front-5')!;
const cafeFront = p(cafe.entrance.x, cafe.entrance.z - 3.25);
const cafeDoor = p(-.65, 3.47), order = p(1.48, -1), seat = p(-3.10, 1.80);
const cafeArrive = [
  ...walk(outside, 'approach', [cafeFront, cafe.entrance]),
  ...walk(inside, 'approach', [cafeDoor, p(-.65, .25), order]),
  hold(inside, 'order', order, 2.8, Math.PI),
];
const cafeLeave = walk(outside, 'leave', [cafe.entrance, cafeFront]);
const withSeat = [
  ...cafeArrive,
  ...walk(inside, 'carry', [order, p(-1.45, .70), p(-1.94, 1.8), seat]),
  hold(inside, 'sit', seat, 6, Math.PI),
  ...walk(inside, 'carry', [seat, p(-1.94, 1.8), cafeDoor]),
  ...cafeLeave,
];
const takeaway = [...cafeArrive, ...walk(inside, 'carry', [order, p(-.65, .25), cafeDoor]),
  ...walk(outside, 'carry', [cafe.entrance, cafeFront])];

export const CAFE_RETAIL: RetailSite = {
  id: cafe.id, name: cafe.name, anchor: cafe.entrance,
  staff: { zone: inside, point: p(1.48, -2.72), yaw: 0 }, routes: [withSeat, takeaway],
};

function sidewalkService(fixture: typeof STAND, name: string, staff: ReturnType<typeof p>,
  counter: ReturnType<typeof p>, approach: readonly ReturnType<typeof p>[], carry: boolean): RetailSite {
  const arrive = [...approach, counter];
  return { id: fixture.id, name, anchor: fixture.anchor,
    staff: { zone: outside, point: staff, yaw: 0 },
    routes: [[...walk(outside, 'approach', arrive), hold(outside, 'order', counter, 3, Math.PI),
      ...walk(outside, carry ? 'carry' : 'leave', [...arrive].reverse())]] };
}

export const STAND_RETAIL = sidewalkService(STAND, 'Sunset Snacks', p(232, -92.94), p(232, -91.57),
  [p(227.75, -90.04), p(230.40, -90.76)], false);
export const TRUCK_RETAIL = sidewalkService(FOOD_TRUCK, 'Boulevard Food Truck', p(246, -95.25), p(246, -93.91),
  [p(255.08, -92.50), p(251.6, -93.2), p(247.45, -93.5)], true);
export const DOWNTOWN_RETAIL: readonly RetailSite[] = DOWNTOWN_SHOPS.map(shop=>{
  const { entrance } = shop.door;
  const front=p(entrance.x,-124.05);
  const door=p(.65,5.25);
  const aisle=p(.65,2.4);
  const counter=shop.diner?p(3.12,-.55):p(3.4,3.54);
  const browse=p(1.61,-2.14);
  const boothApproach=p(-4.02,1.72), boothSeat=p(-4.78,1.72);
  // Only the sit pose may slide onto this specific cushion. Walking
  // ends in the aisle so neither approach nor exit cuts through a bench.
  const sitSlide = (from: ReturnType<typeof p>, to: ReturnType<typeof p>) => ({
    ...hold(inside,'sit',to,.48,0), from,
  });
  const boothRoute = shop.diner ? [
    ...walk(inside,'carry',[counter,p(2.8,1.72),boothApproach]),
    sitSlide(boothApproach,boothSeat), hold(inside,'sit',boothSeat,7.5,0),
    sitSlide(boothSeat,boothApproach), ...walk(inside,'leave',[boothApproach,aisle,door]),
  ] : walk(inside,'leave',[counter,aisle,door]);
  return { id:shop.id,name:shop.name,anchor:entrance,
    staff:{zone:inside,point:shop.diner?p(6.97,-.55):p(5.35,5.23),yaw:shop.diner?-Math.PI/2:Math.PI},
    routes:[[
      ...walk(outside,'approach',[front,entrance]),
      ...walk(inside,shop.diner?'approach':'browse',[door,aisle,shop.diner?p(2.8,1.9):browse]),
      ...(shop.diner?[]:[hold(inside,'browse',browse,3,Math.PI/2)]),
      ...walk(inside,'order',shop.diner?[p(2.8,1.9),counter]:[browse,p(1.58,3.54),counter]),
      hold(inside,'order',counter,3,shop.diner?Math.PI/2:0),
      ...boothRoute,
      ...walk(outside,'leave',[entrance,front]),
    ]] };
});
export const ISLAND_RETAIL: readonly RetailSite[] = [MARKET_RETAIL, CAFE_RETAIL, STAND_RETAIL, TRUCK_RETAIL, ...DOWNTOWN_RETAIL];
