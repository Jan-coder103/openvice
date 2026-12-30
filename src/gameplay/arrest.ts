/**
 * F126: arrest settlement. A one-star suspect the responding
 * officer can hold at arm's length is arrested instead of shot:
 * a flat fine per star, capped at the cash on hand so the player
 * can never go into debt, then release outside the police HQ
 * entrance (main.ts restarts the session there, mirroring the
 * F117 death respawn at the hospital).
 */
export const ARREST_FINE_PER_STAR = 50;
/** Seconds the officer must hold a one-star suspect to arrest. */
export const ARREST_HOLD_SECONDS = 3;

/** The fine actually charged: per star, capped at the balance. */
export function arrestFine(balance: number, stars: number): number {
  if (!Number.isSafeInteger(balance) || balance <= 0) return 0;
  if (!Number.isSafeInteger(stars) || stars <= 0) return 0;
  return Math.min(ARREST_FINE_PER_STAR * stars, balance);
}

export function applyArrestSettlement(
  balance: number,
  stars: number,
  spend: (amount: number) => boolean,
): number {
  const fine = arrestFine(balance, stars);
  if (fine > 0 && !spend(fine)) return 0;
  return fine;
}
