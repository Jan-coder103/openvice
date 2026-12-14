import { isFuelFraction } from './fuel.ts';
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
    suppresses: (id: string) => slot?.source === id,
    repair(damage: VehicleDamage, apply: () => void) {
      if (damage.integrity >= 1 || !spend(SERVICE_PRICES.repair)) return false;
      apply();
      return true;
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
    // The slot represents a stored car, not a way to respawn a car abandoned outside.
    releaseCheckout() {
      if (!checkedOut) return;
      slot = null;
      checkedOut = false;
    },
  };
}
