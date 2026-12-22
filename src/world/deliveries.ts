import type { Delivery } from '../gameplay/deliveries.ts';
import { DISTRICT_BUILDINGS } from './island.ts';
import { PORTSIDE } from './portside.ts';

function frontage(id: string) {
  const plot = DISTRICT_BUILDINGS.find(plot => plot.id === id);
  const a = plot?.approach[0], b = plot?.approach[1];
  if (!a || !b) throw new Error('Missing delivery frontage: ' + id);
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
}

const supermarket = { ...frontage('supermarket'), name: 'Supermarket' };

/** Base pay grows with the straight-line haul, in five-dollar steps. */
function job(id: string, plot: string, name: string): Delivery {
  return pointJob(id, { ...frontage(plot), name });
}

function pointJob(id: string, dropoff: Delivery['dropoff']): Delivery {
  const metres = Math.hypot(dropoff.x - supermarket.x, dropoff.z - supermarket.z);
  return {
    id, title: 'Supermarket delivery',
    reward: 35 + Math.round(metres * 0.4 / 5) * 5,
    pickup: supermarket, dropoff,
  };
}

/**
 * F087 routes: every job is collected at the supermarket frontage and handed
 * over on a real concrete frontage elsewhere in town. The rotation mixes
 * shops, houses and the F121 Portside Works dock/office at varied
 * distances; the old F058 harbor parcel is the
 * first route, now repeatable like the rest.
 */
export const ISLAND_DELIVERIES: readonly Delivery[] = [
  job('harbor-parcel', 'marina', 'Marina office'),
  job('cafe-crates', 'north-front-5', 'Palm Cup Café'),
  job('harbor-shop-stock', 'harbor-east-7', 'Harbor shop'),
  job('south-house-groceries', 'south-front-9', 'South house'),
  job('ocean-house-groceries', 'ocean-front-7', 'Ocean house'),
  job('north-house-groceries', 'north-back-10', 'North house'),
  // F121: the loading dock and the packing office join the rotation.
  pointJob('portside-crates', { ...PORTSIDE.dock, name: 'Portside Works dock' }),
  pointJob('portside-office', { ...PORTSIDE.office, name: 'Heron Bay Packing office' }),
];
