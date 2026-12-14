/** Access to the single private slip; the public skiff is not part of this ledger. */
export type MarinaCharter = 'owned' | 'rented';
export type MarinaAction = 'buy' | 'rent' | 'return';
export const MARINA_PRICES = { buy: 350, rent: 60 } as const;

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
