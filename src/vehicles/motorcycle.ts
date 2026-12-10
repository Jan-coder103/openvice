import type { DrivingInput, DrivingState, DrivingTraction, DrivingTuning } from './driving';

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const approach = (n: number, amount: number) => Math.sign(n) * Math.max(0, Math.abs(n) - amount);

/** F043: upright arcade motorcycle, independent of car mass/slip tuning.
 * Rapier supplies actual velocity after contacts; no position is integrated here. */
export function stepMotorcycle(state: DrivingState, input: DrivingInput, dt: number,
  traction: DrivingTraction = { longitudinal: 1, lateral: 1 }, _tuning?: DrivingTuning,
  accelerationScale = 1): DrivingState {
  if (!Number.isFinite(dt) || dt <= 0 || dt > .1) return state;
  const axis = (n: number, lo = 0) => Number.isFinite(n) ? clamp(n, lo, 1) : 0;
  const throttle = axis(input.throttle), brake = axis(input.brake), power = axis(accelerationScale);
  const steer = state.steer + (axis(input.steer, -1) - state.steer) * (1 - Math.exp(-10 * dt));
  const sin = Math.sin(state.yaw), cos = Math.cos(state.yaw);
  const forward = state.vx * sin + state.vz * cos;
  const lateral = state.vx * cos - state.vz * sin;
  let speed = approach(forward, (.18 + .006 * forward ** 2) * dt);
  // Brakes retain authority with a disabled engine; backing is a slow maneuver.
  if (brake) speed = forward > .3 || power === 0 ? approach(speed, 11 * traction.longitudinal * brake * dt)
    : Math.max(-3, speed - 2 * traction.longitudinal * brake * power * dt);
  else if (throttle) speed = forward < -.3 ? approach(speed, 9 * traction.longitudinal * throttle * dt)
    : Math.min(32, speed + 8.5 * (1 - .65 * Math.min(1, Math.abs(forward) / 32))
      * traction.longitudinal * throttle * power * dt);
  const target = clamp(speed / 1.45 * Math.tan(steer * .48), -1.9, 1.9);
  // A lateral acceleration limit prevents instant high-speed direction changes.
  const limit = 7.5 * traction.lateral / Math.max(2, Math.abs(speed));
  const yawRate = state.yawRate + (clamp(target, -limit, limit) - state.yawRate) * (1 - Math.exp(-9 * dt));
  const yaw = state.yaw + yawRate * dt;
  const vx = sin * speed + cos * lateral, vz = cos * speed - sin * lateral;
  const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
  const slide = (vx * rightX + vz * rightZ) * (1 - Math.exp(-9 * traction.lateral * dt));
  return { vx: vx - rightX * slide, vz: vz - rightZ * slide, yaw, yawRate, steer };
}

/** Cosmetic banking only; the narrower upright collision proxy stays authoritative. */
export function motorcycleLean(velocity: { vx: number; vz: number; yawRate: number }, yaw: number): number {
  const forward = velocity.vx * Math.sin(yaw) + velocity.vz * Math.cos(yaw);
  return forward === 0 ? 0 : clamp(-Math.atan(forward * velocity.yawRate / 9.81), -.48, .48);
}
