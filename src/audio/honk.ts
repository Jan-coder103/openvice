/**
 * Blocked-traffic horn: pure timing logic plus a procedural dual-tone synth.
 *
 * A traffic car that wants to drive but is held by the player (on foot or in
 * a driven vehicle) honks once after 3 s, then every 4 s until the way is
 * free. Cars queued behind another traffic car, waiting at a junction/signal
 * stop, or held by props/police do not honk: only the front car facing the
 * player does, and a global gap staggers simultaneous honks.
 */
import type {
  EngineAudioContext, EngineAudioNode,
} from './engine-voice.ts';

export interface HonkCandidate {
  readonly id: string;
  /** True while this car wants to drive but the player blocks its lane. */
  readonly blocked: boolean;
  /** Distance to the listener in metres. */
  readonly distance: number;
  /** Stereo position, -1 (left) to 1 (right). */
  readonly pan: number;
}

export interface HonkEvent {
  readonly id: string;
  readonly distance: number;
  readonly pan: number;
}

export const HONK_FIRST_AFTER_SECONDS = 3;
export const HONK_REPEAT_SECONDS = 4;
export const HONK_RANGE = 60;
const HONK_GLOBAL_GAP_SECONDS = 1.2;

export interface BlockedHonkTracker {
  /** Advance timers; returns at most one honk, nearest blocked car first. */
  update(dt: number, candidates: readonly HonkCandidate[]): HonkEvent | null;
  reset(): void;
}

export function createBlockedHonkTracker(): BlockedHonkTracker {
  const state = new Map<string, { blockedFor: number; nextHonkAt: number }>();
  let globalCooldown = 0;

  return {
    update(dt, candidates) {
      if (!Number.isFinite(dt) || dt <= 0) return null;
      globalCooldown = Math.max(0, globalCooldown - dt);
      const seen = new Set<string>();
      const due: HonkCandidate[] = [];
      for (const candidate of candidates) {
        seen.add(candidate.id);
        if (!candidate.blocked || candidate.distance > HONK_RANGE) {
          state.delete(candidate.id);
          continue;
        }
        let entry = state.get(candidate.id);
        if (!entry) {
          entry = { blockedFor: 0, nextHonkAt: HONK_FIRST_AFTER_SECONDS };
          state.set(candidate.id, entry);
        }
        entry.blockedFor += dt;
        if (entry.blockedFor >= entry.nextHonkAt) due.push(candidate);
      }
      for (const id of state.keys()) if (!seen.has(id)) state.delete(id);
      if (!due.length || globalCooldown > 0) return null;
      due.sort((a, b) => a.distance - b.distance);
      const winner = due[0]!;
      const entry = state.get(winner.id)!;
      entry.nextHonkAt = entry.blockedFor + HONK_REPEAT_SECONDS;
      globalCooldown = HONK_GLOBAL_GAP_SECONDS;
      return { id: winner.id, distance: winner.distance, pan: winner.pan };
    },
    reset() {
      state.clear();
      globalCooldown = 0;
    },
  };
}

export interface HonkObstacle {
  readonly x: number;
  readonly z: number;
  readonly halfWidth: number;
  readonly halfLength: number;
  /** Only player/driven-vehicle obstacles provoke a honk. */
  readonly honk?: boolean;
}

/**
 * True when a honk-tagged obstacle sits close ahead in this car's lane
 * corridor, mirroring the gap maths trafficCommand brakes with.
 */
export function blockedByPlayerObstacle(
  pose: { readonly x: number; readonly z: number },
  direction: { readonly dx: number; readonly dz: number },
  obstacles: readonly HonkObstacle[],
): boolean {
  for (const obstacle of obstacles) {
    if (!obstacle.honk) continue;
    const x = obstacle.x - pose.x, z = obstacle.z - pose.z;
    const longitudinal = x * direction.dx + z * direction.dz;
    const lateral = Math.abs(x * direction.dz - z * direction.dx);
    if (lateral > 1.12 + obstacle.halfWidth || longitudinal < 0 || longitudinal > 14) continue;
    const gap = longitudinal - obstacle.halfLength - 3.5;
    if (gap < 1.2) return true;
  }
  return false;
}

const clamp = (value: number, low: number, high: number): number =>
  Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low;

/** Short dual-tone horn blast with distance gain and stereo pan. */
export function playHonk(
  context: EngineAudioContext,
  destination: EngineAudioNode,
  event: HonkEvent,
): void {
  const at = context.currentTime;
  const distanceGain = Math.pow(clamp(1 - event.distance / HONK_RANGE, 0, 1), 1.4);
  const level = .5 * distanceGain;
  if (level <= .004) return;

  const gain = context.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + .02);
  gain.gain.setValueAtTime(level, at + .26);
  gain.gain.linearRampToValueAtTime(0, at + .38);

  const dull = context.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 950;
  dull.Q.value = .5;
  dull.connect(gain);

  let tail: EngineAudioNode = gain;
  const panner = context.createStereoPanner?.();
  if (panner) {
    panner.pan.value = clamp(event.pan, -1, 1);
    gain.connect(panner);
    tail = panner;
  }
  tail.connect(destination);

  for (const frequency of [392, 494]) {
    const oscillator = context.createOscillator();
    oscillator.type = 'square';
    oscillator.frequency.value = frequency;
    const partialGain = context.createGain();
    partialGain.gain.value = .5;
    oscillator.connect(partialGain);
    partialGain.connect(dull);
    oscillator.onended = () => {
      oscillator.disconnect(); partialGain.disconnect();
    };
    oscillator.start(at);
    oscillator.stop(at + .42);
  }
  // Release the shared chain once the blast is over.
  const cleanup = context.createOscillator();
  cleanup.frequency.value = 1;
  const cleanupGain = context.createGain();
  cleanupGain.gain.value = 0;
  cleanup.connect(cleanupGain);
  cleanupGain.connect(destination);
  cleanup.onended = () => {
    cleanup.disconnect(); cleanupGain.disconnect();
    dull.disconnect(); gain.disconnect(); panner?.disconnect();
  };
  cleanup.start(at);
  cleanup.stop(at + .45);
}
