/** The first showroom uses the three land models that already fit the garage. */
export const DEALER_OFFERS = [
  { id: 'minivan', name: 'Family minivan', description: 'Easygoing island cruiser', price: 150, paint: 'teal' },
  { id: 'pickup', name: 'Coastal pickup', description: 'A practical all-rounder', price: 200, paint: 'coral' },
  { id: 'delivery-van', name: 'Delivery van', description: 'Room for the next job', price: 350, paint: 'blue' },
] as const;

export type DealerModel = typeof DEALER_OFFERS[number]['id'];
export const isDealerSource = (source: string, model: DealerModel) => source === 'dealer:' + model;
