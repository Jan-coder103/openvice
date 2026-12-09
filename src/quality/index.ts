export type QualityTier = 'high' | 'balanced' | 'low';
export type QualityMode = 'auto' | QualityTier;

export const QUALITY_TIERS = ['low', 'balanced', 'high'] as const;
export const QUALITY_SETTINGS = {
  high: { pixelScale: 1, optionalDetails: true, shadows: true },
  balanced: { pixelScale: 1, optionalDetails: false, shadows: false },
  low: { pixelScale: .75, optionalDetails: false, shadows: false },
} as const;

export function parseQualityMode(value: string | null): QualityMode | undefined {
  return value === 'auto' || value === 'high' || value === 'balanced' || value === 'low' ? value : undefined;
}

const WINDOW_MS = 1000;
const SLOW_MS = 22.5;
const FAST_MS = 18.5;
const COOLDOWN_MS = 3000;
const UPGRADE_TRIAL_MS = 10000;
const MAX_RETRY_MS = 120000;

/** Delivered frame intervals, not GPU timing. Only sustained load changes a tier. */
export function createQualityController(initialMode: QualityMode = 'auto') {
  let mode = initialMode;
  let tier: QualityTier = mode === 'auto' ? 'high' : mode;
  let prior: number | undefined, elapsed = 0, intervals = 0, slow = 0, fast = 0;
  let changedAt = -Infinity, upgradeAt = -Infinity, retryAt = -Infinity, retryDelay = 6000;
  const reset = () => { prior = undefined; elapsed = intervals = slow = fast = 0; };
  return {
    getTier: () => tier,
    setMode(next: QualityMode): QualityTier {
      if (next === mode) return tier;
      mode = next;
      // Preserve current settings when returning to Auto; relearn from clean samples.
      if (mode !== 'auto') tier = mode;
      reset();
      changedAt = upgradeAt = retryAt = -Infinity;
      retryDelay = 6000;
      return tier;
    },
    reset,
    sample(time: number): QualityTier | undefined {
      if (mode !== 'auto') return;
      if (!Number.isFinite(time)) { reset(); return; }
      const dt = prior === undefined ? 0 : time - prior;
      if (dt <= 0 || dt > 250) { reset(); prior = time; return; }
      prior = time;
      elapsed += dt;
      intervals++;
      if (elapsed < WINDOW_MS) return;
      const frameMs = elapsed / intervals;
      elapsed = intervals = 0;
      slow = frameMs >= SLOW_MS ? Math.min(slow + 1, 2) : 0;
      fast = frameMs <= FAST_MS ? Math.min(fast + 1, 5) : 0;
      if (time - changedAt < COOLDOWN_MS) return;
      const index = QUALITY_TIERS.indexOf(tier);
      if (slow >= 2 && index > 0) {
        if (time - upgradeAt <= UPGRADE_TRIAL_MS) {
          retryDelay = Math.min(MAX_RETRY_MS, retryDelay * 2);
          retryAt = time + retryDelay;
        }
        upgradeAt = -Infinity;
        tier = QUALITY_TIERS[index - 1]!;
      } else if (fast >= 5 && index < QUALITY_TIERS.length - 1 && time >= retryAt) {
        if (time - upgradeAt > 30000 && time - retryAt > 30000) retryDelay = 6000;
        upgradeAt = time;
        tier = QUALITY_TIERS[index + 1]!;
      } else return;
      changedAt = time;
      reset();
      prior = time;
      return tier;
    },
  };
}
