import { consumeFuel, fuelPower, FULL_TANK } from '../gameplay/fuel.ts';
import { stepHelicopter } from './aircraft.ts';
import type { AircraftState, FlightEnvironment } from './aircraft.ts';
import { stepBoating } from './boating.ts';
import { applyVehicleImpact, DAMAGE_TUNING, UNDAMAGED_VEHICLE, vehicleDamageAt } from './damage.ts';
import type { VehicleDamage } from './damage.ts';
import { vehicleDefinitionFor } from './definitions.ts';
import type { VehicleKindDefinition } from './definitions.ts';
import type { DrivingInput } from './driving.ts';
import { createWheelVehicle, resetWheelVehicle, stepWheelVehicle } from './wheel-physics.ts';
import type { WheelSampler, WheelVehicleState } from './wheel-physics.ts';

/** F149: the one vehicle controller both runtimes consume.
 *
 * Pure logic over the shared definition table: wheel physics for land
 * kinds (car/motorcycle/bicycle), boating for boat/jet-ski, the
 * helicopter step for air, plus the shared damage/explosion/wreck
 * countdown and fuel policy. Adapters (main.ts, city-play.ts) own
 * bodies, art and collision: they sync the collision-resolved pose and
 * velocity in with syncVehicleController, step, then command their body
 * from the resulting velocity/yaw. Neither runtime keeps a second
 * driving/damage/fuel implementation.
 *
 * Position integration is the controller's by default (kinematic city
 * play, tests). A physics adapter that integrates itself passes
 * integratePosition: false and syncs the resolved pose each step; it may
 * also pass fuelMetres to charge fuel for the resolved distance exactly
 * as the original world does.
 */
export interface VehicleControllerInput extends DrivingInput {
  /** Helicopter lift, -1..1; ignored by other kinds. */
  readonly lift?: number;
}

export interface VehicleControllerEnvironment {
  /** Land kinds: per-wheel surface/curb sampler. Default flat asphalt. */
  readonly sampleWheel?: WheelSampler;
  /** Helicopter: landing/terrain/clearance adapter. Required to fly. */
  readonly flight?: FlightEnvironment;
  /** False disables the fuel policy (original fuel toggle). Default true. */
  readonly fuelEnabled?: boolean;
  /** Default true; false when the adapter's body integrates position. */
  readonly integratePosition?: boolean;
  /** Resolved metres to charge fuel for, overriding integrated travel. */
  readonly fuelMetres?: number;
  /** Skip the damage countdown in this step; the adapter runs
   * stepVehicleDamageCountdown itself after its physics step. The
   * original world explodes after contacts resolve, so the motion
   * step still uses the pre-explosion power exactly as before. */
  readonly deferDamageCountdown?: boolean;
}

export type VehicleControllerEvent = 'exploded' | 'wreck-expired';

/** Seconds a burned-out wreck stays before the adapter despawns it. */
export const WRECK_DESPAWN_SECONDS = 6;

export interface VehicleControllerState {
  readonly definition: VehicleKindDefinition;
  x: number; y: number; z: number; yaw: number;
  vx: number; vz: number; yawRate: number; steer: number;
  /** Helicopter forward speed and vertical speed; 0 for other kinds. */
  speed: number; verticalSpeed: number; grounded: boolean;
  /** Fuel fraction 0..1; stays FULL_TANK when the kind has no tank. */
  fuel: number;
  damage: VehicleDamage;
  smokingSeconds: number;
  wreckSeconds: number;
  /** Damage x fuel power scale applied by the last step, 0..1. */
  accelerationScale: number;
  /** Per-wheel state for land kinds (heave/pitch/roll/slip for art/audio). */
  readonly wheels: WheelVehicleState | null;
}

export interface VehicleControllerPose {
  readonly x: number; readonly y?: number; readonly z: number; readonly yaw: number;
  readonly vx?: number; readonly vz?: number; readonly yawRate?: number;
}

const FLAT_ASPHALT: WheelSampler = () => ({ traction: { longitudinal: 1, lateral: 1 }, height: 0 });

export function createVehicleController(
  definitionOrId: VehicleKindDefinition | string,
  pose: VehicleControllerPose,
  options: { readonly fuel?: number; readonly integrity?: number;
    /** Adapter site geometry (original parked scale .84, traffic
     * takeover scale, authored placement scale): wheelbase/track of
     * the actual body, overriding the definition's nominal values so
     * the original handling is reproduced exactly. */
    readonly wheelbase?: number; readonly track?: number } = {},
): VehicleControllerState {
  const definition = typeof definitionOrId === 'string'
    ? vehicleDefinitionFor(definitionOrId) : definitionOrId;
  if (!definition) throw new Error(`Unknown vehicle kind: ${String(definitionOrId)}`);
  if (!definition.available)
    throw new Error(`${definition.id} is unavailable: ${definition.unavailableReason ?? ''}`);
  const wheels = definition.wheelProfile
    ? createWheelVehicle(definition.wheelProfile,
      { massKg: definition.massKg,
        wheelbase: options.wheelbase ?? definition.tuning.wheelbase },
      options.track ?? definition.tuning.track,
      { twoWheel: definition.twoWheel })
    : null;
  const state: VehicleControllerState = {
    definition,
    x: pose.x, y: pose.y ?? 0, z: pose.z, yaw: pose.yaw,
    vx: pose.vx ?? 0, vz: pose.vz ?? 0, yawRate: pose.yawRate ?? 0, steer: 0,
    speed: 0, verticalSpeed: 0, grounded: definition.kind === 'helicopter',
    fuel: definition.fuelTankLitres > 0
      ? Math.max(0, Math.min(FULL_TANK, options.fuel ?? FULL_TANK)) : FULL_TANK,
    damage: options.integrity === undefined ? UNDAMAGED_VEHICLE
      : vehicleDamageAt(options.integrity),
    smokingSeconds: 0, wreckSeconds: 0, accelerationScale: 1, wheels,
  };
  if (wheels) resetWheelVehicle(wheels,
    { vx: state.vx, vz: state.vz, yawRate: state.yawRate }, state.yaw);
  return state;
}

/** Adopt the adapter body's collision-resolved pose/velocity before a
 * step, so switching systems or resolving contacts never jumps. */
export function syncVehicleController(
  state: VehicleControllerState, pose: VehicleControllerPose,
): VehicleControllerState {
  state.x = pose.x; state.z = pose.z; state.yaw = pose.yaw;
  if (pose.y !== undefined) state.y = pose.y;
  if (pose.vx !== undefined) state.vx = pose.vx;
  if (pose.vz !== undefined) state.vz = pose.vz;
  if (pose.yawRate !== undefined) state.yawRate = pose.yawRate;
  if (state.wheels) {
    state.wheels.vx = state.vx; state.wheels.vz = state.vz;
    state.wheels.yawRate = state.yawRate; state.wheels.yaw = state.yaw;
  }
  return state;
}

/** Collision impact from the adapter; non-damageable kinds ignore it. */
export function applyVehicleControllerImpact(
  state: VehicleControllerState, impactSpeed: number,
): VehicleControllerState {
  if (state.definition.damageable && !state.damage.exploded)
    state.damage = applyVehicleImpact(state.damage, impactSpeed);
  return state;
}

export function repairVehicleController(state: VehicleControllerState): VehicleControllerState {
  state.damage = UNDAMAGED_VEHICLE;
  state.smokingSeconds = 0;
  state.wreckSeconds = 0;
  return state;
}

/** Set the fuel fraction (refuel/recovery); tankless kinds stay full. */
export function setVehicleControllerFuel(
  state: VehicleControllerState, fraction: number,
): VehicleControllerState {
  if (state.definition.fuelTankLitres > 0 && Number.isFinite(fraction))
    state.fuel = Math.max(0, Math.min(FULL_TANK, fraction));
  return state;
}

/** Entry reset: adopt the body's motion, clear steer/visual springs,
 * exactly the original resetWheelVehicle on boarding. */
export function resetVehicleControllerMotion(
  state: VehicleControllerState,
  velocity: { readonly vx: number; readonly vz: number;
    readonly yawRate: number }, yaw: number,
): VehicleControllerState {
  state.vx = velocity.vx; state.vz = velocity.vz;
  state.yawRate = velocity.yawRate; state.yaw = yaw; state.steer = 0;
  if (state.wheels) resetWheelVehicle(state.wheels, velocity, yaw);
  return state;
}

/** Charge fuel for resolved metres after the adapter's physics step
 * (the original order: power from pre-step fuel, charge afterwards
 * for the exact resolved distance). stepVehicleController's own
 * fuelMetres path is this same function. */
export function chargeVehicleControllerFuel(
  state: VehicleControllerState, metres: number, fuelEnabled = true,
): VehicleControllerState {
  if (fuelEnabled && state.definition.fuelTankLitres > 0)
    state.fuel = consumeFuel(state.fuel, metres);
  return state;
}

/** Damage countdown alone: smoking explodes once after
 * DAMAGE_TUNING.explosionDelaySeconds, the wreck then expires once
 * WRECK_DESPAWN_SECONDS later. Repair above the smoke threshold
 * cancels; impacts never restart it. Parked vehicles and adapters
 * that defer the countdown past their physics step call this;
 * stepVehicleController runs it first unless deferred. */
export function stepVehicleDamageCountdown(
  state: VehicleControllerState, dt: number,
): readonly VehicleControllerEvent[] {
  if (!Number.isFinite(dt) || dt <= 0 || dt > .1) return [];
  const events: VehicleControllerEvent[] = [];
  if (state.definition.damageable && !state.damage.exploded) {
    if (state.damage.smoking) {
      state.smokingSeconds += dt;
      if (state.smokingSeconds >= DAMAGE_TUNING.explosionDelaySeconds - 1e-9) {
        state.damage = vehicleDamageAt(0, true);
        state.wreckSeconds = 0;
        events.push('exploded');
      }
    } else state.smokingSeconds = 0;
  }
  // The explosion step itself does not count toward the wreck timer:
  // the original despawns exactly WRECK_DESPAWN_SECONDS after it.
  if (!events.includes('exploded') && state.damage.exploded
      && state.wreckSeconds < WRECK_DESPAWN_SECONDS) {
    state.wreckSeconds += dt;
    if (state.wreckSeconds >= WRECK_DESPAWN_SECONDS - 1e-9) {
      state.wreckSeconds = WRECK_DESPAWN_SECONDS;
      events.push('wreck-expired');
    }
  }
  return events;
}

const clamp01 = (n: number) => Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;

export function stepVehicleController(
  state: VehicleControllerState, input: VehicleControllerInput, dt: number,
  env: VehicleControllerEnvironment = {},
): readonly VehicleControllerEvent[] {
  if (!Number.isFinite(dt) || dt <= 0 || dt > .1) return [];
  const { definition } = state;
  const events: VehicleControllerEvent[] = [];

  if (!env.deferDamageCountdown)
    events.push(...stepVehicleDamageCountdown(state, dt));

  const speed = Math.hypot(state.vx, state.vz);
  const fuelScale = env.fuelEnabled === false || definition.fuelTankLitres === 0
    ? 1 : fuelPower(state.fuel, speed);
  const power = clamp01(state.damage.accelerationScale * fuelScale);
  state.accelerationScale = power;

  const startX = state.x, startZ = state.z;
  const integrate = env.integratePosition !== false;
  if (state.wheels) {
    const motion = stepWheelVehicle(state.wheels, input, dt,
      { x: state.x, z: state.z }, env.sampleWheel ?? FLAT_ASPHALT, power);
    state.vx = motion.vx; state.vz = motion.vz;
    state.yaw = motion.yaw; state.yawRate = motion.yawRate; state.steer = motion.steer;
    if (integrate) { state.x += state.vx * dt; state.z += state.vz * dt; }
  } else if (definition.boating) {
    // Reverse is also powered thrust, not a conventional brake. Keep
    // full opposing thrust for braking forward, but never let holding
    // reverse propel a disabled hull or evade the reserve power limit.
    const motion = stepBoating(
      { vx: state.vx, vz: state.vz, yaw: state.yaw, yawRate: state.yawRate, steer: state.steer },
      { throttle: clamp01(input.throttle) * power,
        brake: clamp01(input.brake) * (state.vx * Math.sin(state.yaw)
          + state.vz * Math.cos(state.yaw) > 0 ? 1 : power), steer: input.steer },
      dt, definition.boating);
    state.vx = motion.vx; state.vz = motion.vz;
    state.yaw = motion.yaw; state.yawRate = motion.yawRate; state.steer = motion.steer;
    if (integrate) { state.x += state.vx * dt; state.z += state.vz * dt; }
  } else if (definition.kind === 'helicopter') {
    if (!env.flight) throw new Error('Helicopter step needs a flight environment.');
    const before: AircraftState = { x: state.x, y: state.y, z: state.z, yaw: state.yaw,
      speed: state.speed, verticalSpeed: state.verticalSpeed, grounded: state.grounded };
    const after = stepHelicopter(before, {
      throttle: (clamp01(input.throttle) - clamp01(input.brake)) * power,
      turn: input.steer,
      // A disabled/empty craft cannot climb; descending stays allowed.
      lift: (input.lift ?? 0) > 0 ? (input.lift ?? 0) * power : (input.lift ?? 0),
    }, dt, env.flight);
    state.x = after.x; state.y = after.y; state.z = after.z; state.yaw = after.yaw;
    state.speed = after.speed; state.verticalSpeed = after.verticalSpeed;
    state.grounded = after.grounded;
    state.vx = Math.sin(state.yaw) * state.speed;
    state.vz = Math.cos(state.yaw) * state.speed;
    state.yawRate = dt > 0 ? (after.yaw - before.yaw) / dt : 0;
    state.steer = clamp01(Math.abs(input.steer)) * Math.sign(input.steer || 0);
  }

  chargeVehicleControllerFuel(state, env.fuelMetres ?? (integrate
    ? Math.hypot(state.x - startX, state.z - startZ)
    : Math.hypot(state.vx, state.vz) * dt), env.fuelEnabled !== false);
  return events;
}
