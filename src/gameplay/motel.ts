/**
 * F116: the Palms Motel is the large savings goal beside the $350 boat
 * and the $150-$350 dealer cars. One purchase, permanent ownership in
 * the save, no rent and no resale.
 */
export const MOTEL_PRICE = 1500;

export type MotelPurchaseResult = Readonly<
  { ok: true; owned: true } |
  { ok: false; reason: 'unaffordable' | 'unavailable' }
>;

export function applyMotelPurchase(
  owned: boolean,
  spend: (amount: number) => boolean,
): MotelPurchaseResult {
  if (owned) return { ok: false, reason: 'unavailable' };
  if (!spend(MOTEL_PRICE)) return { ok: false, reason: 'unaffordable' };
  return { ok: true, owned: true };
}
