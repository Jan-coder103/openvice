/** Pure fixed-step arcade handling. Feed back collision-resolved world velocities.
 * F149: stepDriving has no productive caller left (both runtimes drive
 * through vehicles/controller.ts over wheel-physics); it remains as
 * the reference model the driving/traction/fuel/damage tests pin, and
 * initialDrivingState as the motor-reset shape for tests. */
export interface DrivingState {
  readonly vx: number;
  readonly vz: number;
  /** Radians, positive towards +X from +Z. */
  readonly yaw: number;
  readonly yawRate: number;
  readonly steer: number;
}

export interface DrivingInput {
  readonly throttle: number;
  /** Brake while moving forward, reverse near a stop. */
  readonly brake: number;
  /** Positive increases world yaw in forward motion (driver's left). */
  readonly steer: number;
}
export interface DrivingTraction {
  readonly longitudinal: number;
  readonly lateral: number;
}
export interface DrivingTuning {
  readonly massKg: number;
  readonly wheelbase: number;
}
export const DEFAULT_DRIVING_TUNING: DrivingTuning = Object.freeze({ massKg: 1500, wheelbase: 2.7 });
export const ASPHALT_TRACTION: DrivingTraction = Object.freeze({ longitudinal: 1, lateral: 1 });
export const initialDrivingState = (yaw: number): DrivingState => ({ vx: 0, vz: 0, yaw, yawRate: 0, steer: 0 });

// Small playtest adjustments apply to every player-controlled car, including
// adopted traffic and garage cars, without changing the separate bike policy.
const LONGITUDINAL_GRIP = 1.04;
const LATERAL_GRIP = 1.06;
const STEER_ANGLE = .54;
const REVERSE_SCALE = 1.10;

const clamp = (n: number, low: number, high: number): number => Math.max(low, Math.min(high, n));
const control = (n: number, low: number, high: number): number => Number.isFinite(n) ? clamp(n, low, high) : 0;
const towardZero = (n: number, distance: number): number => Math.sign(n) * Math.max(0, Math.abs(n) - distance);
const blend = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** Returns the desired horizontal velocity and heading. The world adapter
 * retains ownership of position, blocking/contacts and vertical support. */
export function stepDriving(
  state: DrivingState, input: DrivingInput, dt: number,
  traction: DrivingTraction = ASPHALT_TRACTION, tuning: DrivingTuning = DEFAULT_DRIVING_TUNING,
  accelerationScale = 1,
): DrivingState {
  if (!Number.isFinite(dt) || dt <= 0 || dt > .1) return state;
  const throttle = control(input.throttle, 0, 1);
  const brake = control(input.brake, 0, 1);
  const steer = state.steer + (control(input.steer, -1, 1) - state.steer) * blend(8, dt);
  const sin = Math.sin(state.yaw), cos = Math.cos(state.yaw);
  const forward = state.vx * sin + state.vz * cos;
  const lateral = state.vx * cos - state.vz * sin;
  const speed = Math.abs(forward);
  const mass = Math.max(300, tuning.massKg);
  const grip = traction.longitudinal * LONGITUDINAL_GRIP;
  const lateralGrip = traction.lateral * LATERAL_GRIP;
  const drive = throttle * (1 - brake);
  const power = control(accelerationScale, 0, 1);
  const braking = forward > .35 ? brake : forward < -.35 ? drive : 0;
  let longitudinal = towardZero(forward, (.23 + .0045 * forward ** 2) * dt);
  if (brake > 0) {
    longitudinal = forward > .35
      ? towardZero(longitudinal, 14700 / mass * grip * brake * dt)
      : Math.max(-8 * REVERSE_SCALE, longitudinal - 4500 * REVERSE_SCALE / mass * grip * brake * power * dt);
  } else if (drive > 0) {
    longitudinal = forward < -.35
      ? towardZero(longitudinal, 13500 / mass * grip * drive * dt)
      : Math.min(36, longitudinal + 9150 / mass * grip * drive * power
        * (1 - .55 * clamp(speed / 36, 0, 1)) * dt);
  }

  // At speed or under hard braking, front slip limits the achievable turn.
  // High power in a sustained corner reduces rear grip and increases rotation.
  const speedLoss = 1 / (1 + (speed / 13) ** 2);
  const rearSlip = drive * power * Math.abs(steer) * clamp((speed - 4) / 10, 0, 1);
  const frontGrip = lateralGrip * speedLoss * (1 - .58 * braking);
  const targetYawRate = clamp(longitudinal / Math.max(1, tuning.wheelbase)
    * Math.tan(steer * STEER_ANGLE) * (frontGrip + .32 * rearSlip), -2.2, 2.2);
  const yawRate = state.yawRate + (targetYawRate - state.yawRate) * blend(6 * 1500 / mass, dt);
  const yaw = state.yaw + yawRate * dt;
  const damping = (5.8 * lateralGrip) * (1 - .68 * rearSlip);
  // Dampen side-slip towards the new heading without rotating the momentum
  // with the chassis. This preserves sideways travel through a slide.
  const vx = sin * longitudinal + cos * lateral;
  const vz = cos * longitudinal - sin * lateral;
  const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
  const slide = (vx * rightX + vz * rightZ) * blend(damping, dt);
  return { vx: vx - rightX * slide, vz: vz - rightZ * slide, yaw, yawRate, steer };
}
