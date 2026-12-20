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

/**
 * F116 bed: at dusk or night the suite bed skips to just after dawn
 * (the 480 s day cycle starts at dawn); in the morning or daytime it is
 * a short nap instead of skipping a whole day. The caller advances the
 * daylight accumulator by the returned seconds and heals the player.
 */
export function sleepAdvance(offsetSeconds: number): Readonly<{ seconds: number; kind: 'night' | 'nap' }> {
  if (!Number.isFinite(offsetSeconds)) throw Error('Invalid sleep time.');
  const cycle = 480;
  const time = ((offsetSeconds % cycle) + cycle) % cycle;
  return time >= 240
    ? { seconds: cycle - time + 20, kind: 'night' }
    : { seconds: 60, kind: 'nap' };
}
