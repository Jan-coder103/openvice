/** The first showroom uses the three land models that already fit the garage. */
export const DEALER_OFFERS = [
  { id: 'minivan', name: 'Family minivan', description: 'Easygoing island cruiser', price: 150, paint: 'teal' },
  { id: 'pickup', name: 'Coastal pickup', description: 'A practical all-rounder', price: 200, paint: 'coral' },
  { id: 'delivery-van', name: 'Delivery van', description: 'Room for the next job', price: 350, paint: 'blue' },
] as const;

export type DealerModel = typeof DEALER_OFFERS[number]['id'];
export const isDealerSource = (source: string, model: DealerModel) => source === 'dealer:' + model;

/** Shared whole-dollar road vehicle sales; city leases use one fifth of the same sale price. */
export function dealerPrice(model:string,kind:'owned'|'rented'='owned'):number|null {const offer=DEALER_OFFERS.find(option=>option.id===model);return offer?kind==='owned'?offer.price:Math.ceil(offer.price/5):null;}
export function payDealerPrice(model:string,kind:'owned'|'rented',spend:(n:number)=>boolean):boolean {const price=dealerPrice(model,kind);return price!==null&&spend(price);}
