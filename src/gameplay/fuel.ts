export const FULL_TANK = 1;
export const FUEL_PER_METRE = .00011;
export const LOW_FUEL = .20;
export const EMERGENCY_FUEL = .08;
export const MINIMUM_FUEL_PRICE = 3;
export const EFFECTIVELY_FULL = .995;
const FUEL_PORTION = .05;
const EPSILON = 1e-8;

export type FuelQuote = Readonly<{ price: number; filledTo: number; kind: 'paid' | 'emergency' }>;
export const isFuelFraction = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= FULL_TANK;

export function fuelStatus(fraction: number) {
  return fraction <= EPSILON ? 'reserve' : fraction <= LOW_FUEL ? 'low' : 'normal';
}

/** Use resolved distance, never time at idle or an accelerator command. */
export function consumeFuel(fraction: number, metres: number): number {
  return Number.isFinite(metres) && metres > 0 ? Math.max(0, fraction - metres * FUEL_PER_METRE) : fraction;
}

/** Graded power limiter, not a velocity clamp; opposing controls still brake normally. */
export function fuelPower(fraction: number, speed: number): number {
  return fuelStatus(fraction) === 'reserve' ? .64 * Math.min(1, Math.max(0, (4 - Math.abs(speed)) / 1.6)) : 1;
}

export function quoteFuel(fraction: number, cash: number): FuelQuote | null {
  if (fraction >= EFFECTIVELY_FULL) return null;
  const portions = Math.min(Math.ceil((FULL_TANK - fraction - EPSILON) / FUEL_PORTION),
    Math.floor(cash / MINIMUM_FUEL_PRICE));
  if (portions > 0) return { price: portions * MINIMUM_FUEL_PRICE,
    filledTo: Math.min(FULL_TANK, fraction + portions * FUEL_PORTION), kind: 'paid' };
  return fraction < EMERGENCY_FUEL - EPSILON
    ? { price: 0, filledTo: EMERGENCY_FUEL, kind: 'emergency' } : null;
}

/** Reject a stale quote rather than changing the agreed price after confirmation. */
export function confirmFuel(fraction: number, cash: number, quote: FuelQuote,
  spend: (amount: number) => boolean): number | null {
  const valid = quoteFuel(fraction, cash);
  if (!valid || valid.kind !== quote.kind || valid.price !== quote.price ||
    Math.round(valid.filledTo * 100) !== Math.round(quote.filledTo * 100)) return null;
  return valid.price && !spend(valid.price) ? null : valid.filledTo;
}
