export type TeleportPoint = { readonly x: number; readonly z: number };

/**
 * F146: resolve a map click to the nearest acceptable landing point.
 * `penalty` returns null for an unsafe point (water for a walker, land
 * for a boat, inside a building, ...) or a non-negative extra cost in
 * metres, so a road a few metres away can beat the grass under the
 * cursor while a distant road never beats nearby safe ground.
 * Deterministic expanding-ring search; null when nothing within
 * `maxRadius` metres is acceptable.
 */
export function resolveTeleportPoint(
  target: TeleportPoint,
  penalty: (point: TeleportPoint) => number | null,
  maxRadius = 320,
): TeleportPoint | null {
  if (!Number.isFinite(target.x) || !Number.isFinite(target.z)) return null;
  let best: TeleportPoint | null = null;
  let bestCost = Infinity;
  const consider = (point: TeleportPoint, distance: number) => {
    if (distance >= bestCost) return;
    const extra = penalty(point);
    if (extra === null || !Number.isFinite(extra) || extra < 0) return;
    const cost = distance + extra;
    if (cost < bestCost) { best = point; bestCost = cost; }
  };
  consider(target, 0);
  const radii = [2, 4, 6, 9, 13, 18, 24, 32, 42, 55, 70, 88, 110, 138, 172, 215, 270, 340];
  for (const [ring, radius] of radii.entries()) {
    if (radius > maxRadius || radius >= bestCost) break;
    const spokes = radius < 20 ? 12 : 28;
    const phase = ring * 0.37;
    for (let i = 0; i < spokes; i++) {
      const angle = phase + i / spokes * Math.PI * 2;
      consider({ x: target.x + Math.cos(angle) * radius, z: target.z + Math.sin(angle) * radius }, radius);
    }
  }
  return best;
}

/** Cloud cover/retract durations; a testing shortcut, not a cutscene. */
export const TELEPORT_COVER_MS = 550;
export const TELEPORT_RETRACT_MS = 550;

export type CloudPhase = 'idle' | 'covering' | 'covered' | 'retracting';

/**
 * Pure transition clock: clouds cover, the caller teleports while
 * `covered`, then `release` starts the retract. The covered phase is
 * held as long as the caller needs (tile streaming), so the teleport
 * itself can never become visible half-way.
 */
export function createCloudTransition(coverMs = TELEPORT_COVER_MS, retractMs = TELEPORT_RETRACT_MS) {
  let phase: CloudPhase = 'idle';
  let startedAt = 0;
  let releasedAt = 0;
  return {
    phase: () => phase,
    active: () => phase !== 'idle',
    /** False when a transition is already running (no double-trigger). */
    begin(now: number): boolean {
      if (phase !== 'idle') return false;
      phase = 'covering';
      startedAt = now;
      return true;
    },
    /** Advance time; returns the phase after advancing. */
    tick(now: number): CloudPhase {
      if (phase === 'covering' && now - startedAt >= coverMs) phase = 'covered';
      else if (phase === 'retracting' && now - releasedAt >= retractMs) phase = 'idle';
      return phase;
    },
    /** 0 = clear screen, 1 = fully covered by clouds. */
    cover(now: number): number {
      if (phase === 'covering') return Math.min(1, Math.max(0, (now - startedAt) / coverMs));
      if (phase === 'covered') return 1;
      if (phase === 'retracting') return Math.min(1, Math.max(0, 1 - (now - releasedAt) / retractMs));
      return 0;
    },
    /** Start retracting; only valid once fully covered. */
    release(now: number): boolean {
      if (phase !== 'covered') return false;
      phase = 'retracting';
      releasedAt = now;
      return true;
    },
    reset() { phase = 'idle'; },
  };
}
