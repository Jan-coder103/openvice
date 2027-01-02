import { isFuelFraction } from './fuel.ts';
import { DEALER_OFFERS, isDealerSource, payDealerPrice } from './dealership.ts';
import type { DealerModel } from './dealership.ts';
import type { VehicleDamage } from '../vehicles/index.ts';

export const GARAGE_VEHICLE_ID = 'garage:personal';
export const SERVICE_PRICES = { repair: 100, paint: 50 } as const;
export const PAINTS = [
  { id: 'teal', label: 'Lagoon teal', color: '#26978a' },
  { id: 'coral', label: 'Coral red', color: '#de6651' },
  { id: 'blue', label: 'Marina blue', color: '#567ad5' },
] as const;
export type Paint = typeof PAINTS[number]['id'];
const garageModels = ['minivan', 'pickup', 'delivery-van'] as const;
export type GarageCar = Readonly<{
  source: string;
  definition: typeof garageModels[number];
  scale: number;
  integrity: number;
  fuel?: number;
  paint: Paint | null;
}>;
export const isPaint = (value: string): value is Paint => PAINTS.some(p => p.id === value);

export function createGarage(spend: (amount: number) => boolean) {
  let slot: GarageCar | null = null;
  let checkedOut = false;
  return {
    snapshot: () => ({ slot, checkedOut }),
    persistentSlot: () => slot && (!checkedOut || isDealerSource(slot.source,slot.definition)) ? slot : null,
    purchase(model: DealerModel) {
      const offer = DEALER_OFFERS.find(option => option.id === model);
      if (slot || !offer || !payDealerPrice(model,'owned',spend)) return false;
      slot = Object.freeze({ source: 'dealer:' + offer.id, definition: offer.id, scale: .84, integrity: 1, paint: offer.paint });
      return true;
    },
    updateDealerCheckout(condition: Pick<GarageCar,'integrity' | 'paint' | 'fuel'>) {
      if (!slot || !checkedOut || !isDealerSource(slot.source,slot.definition) ||
        (condition.fuel !== undefined && !isFuelFraction(condition.fuel)) ||
        (slot.integrity === condition.integrity && slot.paint === condition.paint &&
          (condition.fuel === undefined || slot.fuel === condition.fuel))) return false;
      slot = Object.freeze({ ...slot, ...condition });
      return true;
    },
    suppresses: (id: string) => slot?.source === id,
    repair(damage: VehicleDamage, apply: () => void) {
      return payRepair(damage,spend,apply);
    },
    repaint(current: Paint | null, next: Paint, apply: () => void) {
      if (!isPaint(next) || current === next || !spend(SERVICE_PRICES.paint)) return false;
      apply();
      return true;
    },
    canStore(id: string) {
      return slot === null || (checkedOut && id === GARAGE_VEHICLE_ID);
    },
    store(id: string, car: GarageCar) {
      if ((slot !== null && (!checkedOut || id !== GARAGE_VEHICLE_ID)) ||
        !garageModels.includes(car.definition) ||
        !Number.isFinite(car.scale) || car.scale <= 0 ||
        !Number.isFinite(car.integrity) || car.integrity < 0 || car.integrity > 1 ||
        (car.fuel !== undefined && !isFuelFraction(car.fuel)) ||
        (car.paint !== null && !isPaint(car.paint))) return false;
      slot = Object.freeze({ ...car, source: slot?.source ?? car.source });
      checkedOut = false;
      return true;
    },
    retrieve(ready: (car: GarageCar) => boolean) {
      if (!slot || checkedOut || !ready(slot)) return false;
      checkedOut = true;
      return true;
    },
    // Purchased ownership survives offscreen cleanup; ordinary session cars still expire.
    releaseCheckout() {
      if (!checkedOut) return;
      if (slot && !isDealerSource(slot.source,slot.definition)) slot = null;
      checkedOut = false;
    },
  };
}

/** Same repair transaction for authored original and generated city workshops. */
export function payRepair(damage:VehicleDamage,spend:(amount:number)=>boolean,apply:()=>void):boolean {if(damage.integrity>=1||damage.exploded||!spend(SERVICE_PRICES.repair))return false;apply();return true;}
