import type { Reward } from './wallet.ts';

type Point = Readonly<{ x: number; z: number }>;
export type EmergencyStop = Point & Readonly<{ name: string }>;
export type EmergencyCall = Readonly<{
  id: string;
  patient: string;
  pickup: EmergencyStop;
  hospital: EmergencyStop;
}>;
export type EmergencyStats = Readonly<{ completed: number; bestChain: number }>;
export const EMERGENCY_RANGE = 4.6;
export const EMERGENCY_STOP_SPEED = .85;

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const round5 = (value: number) => Math.round(value / 5) * 5;

/** Round trip the ambulance actually drives: bay -> patient -> bay. */
export function emergencyMetres(call: EmergencyCall) {
  return distance(call.hospital, call.pickup) * 2;
}
/** Base pay grows with the round trip and the current chain level. */
export function emergencyReward(call: EmergencyCall, level = 0) {
  return 40 + round5(emergencyMetres(call) * .22) + Math.min(50, Math.max(0, level) * 5);
}
/** Speed bonus is half the base pay, in five-dollar steps. */
export function emergencyBonus(call: EmergencyCall, level = 0) {
  return round5(emergencyReward(call, level) / 2);
}
/**
 * Bonus clock for the whole callout. Later chain levels tighten it a
 * little, but it only ever gates the bonus: a slow run still pays the
 * base reward, so there is no failure state or softlock (roadmap F118).
 */
export function emergencyParSeconds(call: EmergencyCall, level = 0) {
  const tighten = Math.max(.82, 1 - Math.max(0, level) * .02);
  return Math.ceil((emergencyMetres(call) / 8 + 35) * tighten);
}

export type EmergencyObjective = Readonly<{
  kind: 'emergency-pickup' | 'emergency-hospital';
  call: EmergencyCall;
  stop: EmergencyStop;
  reward: number;
  bonus: number;
  parSeconds: number;
  elapsed: number;
  bonusLeft: number;
  level: number;
  chain: number;
}>;

/**
 * F118 emergency callouts. Boarding the hospital ambulance dispatches
 * the next patient; stopping beside them loads them, stopping in the
 * hospital bay pays base + speed bonus and immediately dispatches the
 * next, slightly better-paid callout. The chain (level) grows with
 * consecutive deliveries and resets on cancel/failure. The active
 * callout is session-only; completed count and best chain persist.
 */
export function createEmergencyCalls(
  definitions: readonly EmergencyCall[],
  credit: (reward: Reward) => boolean,
  restored: { completed?: number | undefined; bestChain?: number | undefined } = {},
) {
  const ids = new Set<string>();
  const calls = definitions.map(call => {
    if (!call.id.trim() || ids.has(call.id) || !call.patient.trim() ||
        ![call.pickup, call.hospital].every(p => p.name.trim() && Number.isFinite(p.x) && Number.isFinite(p.z))) {
      throw new Error('Invalid emergency call definition.');
    }
    ids.add(call.id);
    return { ...call, pickup: { ...call.pickup }, hospital: { ...call.hospital } };
  });
  // Escalation: dispatch nearer patients first, farther ones as the
  // chain grows; the rotation then wraps so callouts never run out.
  const ordered = [...calls].sort((a, b) => emergencyMetres(a) - emergencyMetres(b));
  let completed = Number.isSafeInteger(restored.completed) && restored.completed! > 0 ? restored.completed! : 0;
  let bestChain = Number.isSafeInteger(restored.bestChain) && restored.bestChain! > 0 ? restored.bestChain! : 0;
  let index = ordered.length ? completed % ordered.length : 0;
  let active: EmergencyCall | null = null;
  let onboard = false;
  let elapsed = 0;
  let chain = 0;
  let serial = 0;
  let notice: string | null = null;
  let objective: EmergencyObjective | null = null;
  function refresh() {
    if (!active) { objective = null; return; }
    const parSeconds = emergencyParSeconds(active, chain);
    objective = {
      kind: onboard ? 'emergency-hospital' : 'emergency-pickup',
      call: active,
      stop: onboard ? active.hospital : active.pickup,
      reward: emergencyReward(active, chain),
      bonus: emergencyBonus(active, chain),
      parSeconds,
      elapsed,
      bonusLeft: Math.max(0, parSeconds - elapsed),
      level: chain,
      chain,
    };
  }
  function dispatch() {
    if (!ordered.length) return false;
    active = ordered[index % ordered.length]!;
    onboard = false;
    elapsed = 0;
    notice = null;
    refresh();
    return true;
  }
  function end(message: string) {
    active = null;
    onboard = false;
    elapsed = 0;
    chain = 0;
    notice = message;
    refresh();
  }
  const stoppedNear = (point: Point, speed: number) =>
    objective !== null && Number.isFinite(speed) && speed <= EMERGENCY_STOP_SPEED &&
    distance(point, objective.stop) <= EMERGENCY_RANGE;
  return {
    objective: () => objective,
    notice: () => notice,
    /** Start (or resume) the shift; no-op while a callout is active. */
    start() {
      if (active) return true;
      return dispatch();
    },
    step(seconds: number) {
      if (!active || !Number.isFinite(seconds) || seconds <= 0) return;
      elapsed += seconds;
      refresh();
    },
    /** True when the ambulance is stopped at the current objective. */
    atObjective(point: Point, speed: number) {
      return stoppedNear(point, speed);
    },
    /**
     * Load the patient, or hand them over at the hospital. Returns
     * 'loaded' | 'delivered' | null so the caller can play feedback.
     */
    interact(point: Point, speed: number): 'loaded' | 'delivered' | null {
      if (!objective || !stoppedNear(point, speed)) return null;
      if (!onboard) {
        onboard = true;
        refresh();
        return 'loaded';
      }
      const call = active!;
      const fast = elapsed <= objective.parSeconds;
      const amount = objective.reward + (fast ? objective.bonus : 0);
      const paid = credit({
        id: `emergency:${call.id}:${++serial}`,
        amount,
        label: fast ? 'Patient delivered · speed bonus' : 'Patient delivered',
      });
      if (!paid) return null;
      completed++;
      chain++;
      bestChain = Math.max(bestChain, chain);
      index++;
      // Next callout right away: the shift continues until cancelled.
      dispatch();
      return 'delivered';
    },
    cancel() {
      if (!active) return false;
      end('Shift ended. The ambulance is back on standby.');
      return true;
    },
    fail(reason: string) {
      if (!active) return false;
      end(reason);
      return true;
    },
    snapshot: () => ({
      active: active?.id ?? null,
      onboard,
      chain,
      completed,
      bestChain,
      objective,
      notice,
    }),
  };
}
