/** Road impact reported by physics: approach speed and knock direction. */
export interface PlayerRoadImpact {
  readonly speed: number;
  readonly away: { readonly x: number; readonly z: number };
}

export interface PlayerKnockdownReaction {
  readonly stage: 'fall' | 'get-up';
  readonly progress: number;
}

export interface PlayerKnockdownSnapshot {
  readonly active: boolean;
  readonly reaction?: PlayerKnockdownReaction;
  readonly away: { readonly x: number; readonly z: number };
  readonly yaw: number;
  /** Low capsule from mid-fall through get-up, mirroring resident bodies. */
  readonly prone: boolean;
}

/** Same threshold at which a road impact starts costing health. */
export const PLAYER_KNOCKDOWN_THRESHOLD = 2.8;
export const PLAYER_FALL_SECONDS = .42;
export const PLAYER_DOWN_SECONDS = .33;
export const PLAYER_GET_UP_SECONDS = .66;
const TOTAL_SECONDS = PLAYER_FALL_SECONDS + PLAYER_DOWN_SECONDS + PLAYER_GET_UP_SECONDS;
const HOLD_PROGRESS = .85;

/**
 * Player fall/down/get-up state, timed like a struck resident. While active
 * the caller blocks movement, combat and boarding; recovery additionally
 * waits until the tall capsule fits again (`canStand`).
 */
export function createPlayerKnockdown() {
  let elapsed: number | null = null;
  let away = { x: 0, z: 1 };
  let yaw = 0;
  const snapshot = (): PlayerKnockdownSnapshot => {
    if (elapsed === null) return { active: false, away, yaw, prone: false };
    const reaction: PlayerKnockdownReaction = elapsed < PLAYER_FALL_SECONDS + PLAYER_DOWN_SECONDS
      ? { stage: 'fall', progress: Math.min(1, elapsed / PLAYER_FALL_SECONDS) }
      : { stage: 'get-up',
          progress: Math.min(1, (elapsed - PLAYER_FALL_SECONDS - PLAYER_DOWN_SECONDS) / PLAYER_GET_UP_SECONDS) };
    return { active: true, reaction, away, yaw,
      prone: reaction.stage === 'get-up' || reaction.progress >= .5 };
  };
  return {
    active: () => elapsed !== null,
    snapshot,
    /** Returns true only for a fresh knockdown above the threshold. */
    trigger(impact: PlayerRoadImpact): boolean {
      if (elapsed !== null || !Number.isFinite(impact.speed) ||
        impact.speed <= PLAYER_KNOCKDOWN_THRESHOLD) return false;
      const length = Math.hypot(impact.away.x, impact.away.z);
      away = length > .001 && Number.isFinite(length)
        ? { x: impact.away.x / length, z: impact.away.z / length } : { x: 0, z: 1 };
      // Face the vehicle and fall away from it, like a resident.
      yaw = Math.atan2(-away.x, -away.z);
      elapsed = 0;
      return true;
    },
    step(dt: number, canStand: () => boolean = () => true): PlayerKnockdownSnapshot {
      if (elapsed === null) return snapshot();
      if (!Number.isFinite(dt) || dt < 0) throw new Error('Invalid knockdown timestep.');
      elapsed += dt;
      const up = (elapsed - PLAYER_FALL_SECONDS - PLAYER_DOWN_SECONDS) / PLAYER_GET_UP_SECONDS;
      if (up >= HOLD_PROGRESS && !canStand()) {
        // Hold the low capsule near upright until there is room to stand.
        elapsed = PLAYER_FALL_SECONDS + PLAYER_DOWN_SECONDS + HOLD_PROGRESS * PLAYER_GET_UP_SECONDS;
      } else if (elapsed >= TOTAL_SECONDS) {
        elapsed = null;
      }
      return snapshot();
    },
    reset(): void { elapsed = null; },
  };
}
