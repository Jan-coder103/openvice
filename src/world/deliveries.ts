import type { Delivery } from '../gameplay/deliveries.ts';
import { DISTRICT_BUILDINGS } from './island.ts';

function frontage(id: string) {
  const plot = DISTRICT_BUILDINGS.find(plot => plot.id === id);
  const a = plot?.approach[0], b = plot?.approach[1];
  if (!a || !b) throw new Error('Missing delivery frontage: ' + id);
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
}

export const ISLAND_DELIVERIES: readonly Delivery[] = [{
  id:'harbor-parcel', title:'Harbor delivery', reward:150,
  pickup:{ ...frontage('supermarket'),name:'Supermarket' },
  dropoff:{ ...frontage('marina'),name:'Marina office' },
}];
