/**
 * F117: the town hospital is the death respawn point and a walk-in
 * treatment desk. Treatment is priced by the health it restores so a
 * scrape is cheap and a near-death visit costs real money; waking up
 * after death carries a flat bill, capped at the cash on hand so the
 * player can never go into debt.
 */
export const DEATH_FEE = 75;

/** Whole dollars for restoring `missing` health: $1 per two points. */
export function treatmentPrice(current: number, max: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(max)) return 0;
  const missing = Math.max(0, Math.min(max, max - current));
  return Math.ceil(missing / 2);
}

export type TreatmentResult = Readonly<
  { ok: true; healed: number; price: number } |
  { ok: false; reason: 'full' | 'unaffordable'; price: number }
>;

export function applyTreatment(
  current: number,
  max: number,
  spend: (amount: number) => boolean,
): TreatmentResult {
  const price = treatmentPrice(current, max);
  if (price <= 0) return { ok: false, reason: 'full', price: 0 };
  if (!spend(price)) return { ok: false, reason: 'unaffordable', price };
  return { ok: true, healed: Math.max(0, max - current), price };
}

/** The death bill actually charged: the flat fee, capped at the balance. */
export function deathFee(balance: number): number {
  if (!Number.isSafeInteger(balance) || balance <= 0) return 0;
  return Math.min(DEATH_FEE, balance);
}

export function applyDeathSettlement(
  balance: number,
  spend: (amount: number) => boolean,
): number {
  const fee = deathFee(balance);
  if (fee > 0 && !spend(fee)) return 0;
  return fee;
}
