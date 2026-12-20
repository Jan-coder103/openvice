/** Access to the single private slip; the public skiff is not part of this ledger. */
export type MarinaCharter = 'owned' | 'rented';
export type MarinaAction = 'buy' | 'rent' | 'return' | 'rent-jet-ski' | 'return-jet-ski';
export const MARINA_PRICES = { buy: 350, rent: 60, jetSkiRent: 40 } as const;

export function isMarinaCharter(value: unknown): value is MarinaCharter {
  return value === 'owned' || value === 'rented';
}

export type MarinaResult = Readonly<
  { ok: true; charter: MarinaCharter | null } |
  { ok: false; reason: 'unaffordable' | 'unavailable' }
>;

/** The caller supplies authoritative current state and verifies physical docking for a return. */
export function applyMarinaAction(
  current: MarinaCharter | null,
  action: MarinaAction,
  spend: (amount: number) => boolean,
): MarinaResult {
  if (action === 'return') {
    return current === 'rented' ? { ok: true, charter: null } : { ok: false, reason: 'unavailable' };
  }
  if (current !== null || (action !== 'buy' && action !== 'rent')) return { ok: false, reason: 'unavailable' };
  if (!spend(MARINA_PRICES[action])) return { ok: false, reason: 'unaffordable' };
  return { ok: true, charter: action === 'buy' ? 'owned' : 'rented' };
}

/** F115: the jet ski is a separate rental ledger beside the charter boat. */
export type JetSkiResult = Readonly<
  { ok: true; rented: boolean } |
  { ok: false; reason: 'unaffordable' | 'unavailable' }
>;

export function applyJetSkiAction(
  rented: boolean,
  action: 'rent-jet-ski' | 'return-jet-ski',
  spend: (amount: number) => boolean,
): JetSkiResult {
  if (action === 'return-jet-ski') {
    return rented ? { ok: true, rented: false } : { ok: false, reason: 'unavailable' };
  }
  if (rented) return { ok: false, reason: 'unavailable' };
  if (!spend(MARINA_PRICES.jetSkiRent)) return { ok: false, reason: 'unaffordable' };
  return { ok: true, rented: true };
}
