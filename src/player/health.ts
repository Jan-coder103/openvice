/** F053: session-local player health, independent of the physics engine and view. */
export interface HealthSnapshot {
  readonly current: number;
  readonly max: number;
}

export const MAX_PLAYER_HEALTH = 100;

export function createPlayerHealth() {
  let state: HealthSnapshot = Object.freeze({ current: MAX_PLAYER_HEALTH, max: MAX_PLAYER_HEALTH });
  return {
    /** Returns the health actually lost. Zero health alone does not change player ownership. */
    damage(amount: number): number {
      if (!Number.isFinite(amount) || amount <= 0) return 0;
      const current = Math.max(0, state.current - amount);
      const lost = state.current - current;
      if (lost > 0) state = Object.freeze({ current, max: MAX_PLAYER_HEALTH });
      return lost;
    },
    /** Returns the health actually restored, capped at the maximum. */
    heal(amount: number): number {
      if (!Number.isFinite(amount) || amount <= 0) return 0;
      const current = Math.min(MAX_PLAYER_HEALTH, state.current + amount);
      const healed = current - state.current;
      if (healed > 0) state = Object.freeze({ current, max: MAX_PLAYER_HEALTH });
      return healed;
    },
    snapshot: () => state,
  };
}

/** Game-only tuning: minor contact has no cost; a meaningful hit loses a bounded amount. */
export function impactHealthCost(speed: number, protectedByCar: boolean): number {
  const threshold=protectedByCar?3.5:2.8;
  if(!Number.isFinite(speed)||speed<=threshold)return 0;
  return Math.min(protectedByCar?28:55,Math.ceil((speed-threshold)*(protectedByCar?3.2:5.1)));
}
