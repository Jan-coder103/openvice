import type { DrivingInput, DrivingState } from './driving.ts';

/** R041/R056: water thrust and resistance; no road traction or tire steering. */
export const BOAT_TUNING = Object.freeze({ massKg: 1100, thrustN: 2700, reverseN: 1500,
  drag: .025, quadraticDrag: .003, lateralDrag: .42, rudder: .24, yawDrag: 1.8,
  topSpeed: 12, reverseSpeed: 5, steerResponse: 4 });
/** F115: light hull, strong jet thrust and a much keener rudder than the boat. */
export const JET_SKI_TUNING = Object.freeze({ massKg: 320, thrustN: 2600, reverseN: 700,
  drag: .035, quadraticDrag: .0022, lateralDrag: .9, rudder: .16, yawDrag: 2.6,
  topSpeed: 21, reverseSpeed: 3, steerResponse: 7 });
export type BoatingTuning = Readonly<{ massKg: number; thrustN: number; reverseN: number;
  drag: number; quadraticDrag: number; lateralDrag: number; rudder: number; yawDrag: number;
  topSpeed: number; reverseSpeed: number; steerResponse: number }>;

export function stepBoating(state: DrivingState, input: DrivingInput, dt: number,
  tuning: BoatingTuning = BOAT_TUNING): DrivingState {
  if (!Number.isFinite(dt) || dt <= 0 || dt > .1) return state;
  const control = (n: number, lo: number, hi: number) => Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : 0;
  const throttle = control(input.throttle, 0, 1), reverse = control(input.brake, 0, 1);
  const steer = state.steer + (control(input.steer, -1, 1) - state.steer) * (1 - Math.exp(-tuning.steerResponse * dt));
  const sin = Math.sin(state.yaw), cos = Math.cos(state.yaw);
  const forward = state.vx * sin + state.vz * cos;
  const lateral = state.vx * cos - state.vz * sin;
  const t = tuning;
  // S applies reverse thrust, including while moving ahead. Momentum survives a turn.
  const thrust = (throttle * (1 - reverse) * t.thrustN * Math.max(0, 1 - Math.max(0, forward) / t.topSpeed)
    - reverse * t.reverseN * Math.max(0, 1 - Math.max(0, -forward) / t.reverseSpeed)) / t.massKg;
  const longitudinal = (forward + thrust * dt) * Math.exp(-(t.drag + t.quadraticDrag * Math.abs(forward)) * dt);
  const slip = lateral * Math.exp(-t.lateralDrag * dt);
  // A stern rudder requires water flow; reverse motion reverses its steering.
  const targetYawRate = steer * Math.max(-1, Math.min(1, longitudinal * t.rudder));
  const yawRate = state.yawRate + (targetYawRate - state.yawRate) * (1 - Math.exp(-t.yawDrag * dt));
  return { vx: sin * longitudinal + cos * slip, vz: cos * longitudinal - sin * slip,
    yaw: state.yaw + yawRate * dt, yawRate, steer };
}
