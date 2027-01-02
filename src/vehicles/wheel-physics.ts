import type { DrivingInput, DrivingState, DrivingTraction, DrivingTuning } from './driving.ts';

/** F093: per-wheel player-vehicle physics.
 *
 * Only the vehicle the player drives uses this model; NPC traffic, police
 * and parked cars keep their cheap policies. Entering a vehicle creates
 * (or resets) this state from the body's actual velocity and heading, and
 * leaving hands the same velocity back to the frozen body, so switching
 * simulation systems never jumps.
 *
 * Each wheel (two on the sport bike) carries its own load, slip angle,
 * surface grip and ground height. Longitudinal and lateral forces share
 * one friction ellipse per wheel, so braking or driving hard spends the
 * grip that cornering needs: front-drive cars push wide under power,
 * rear-drive cars rotate. Load transfers with acceleration, braking and
 * cornering, and a wheel that climbs the sidewalk curb gains load,
 * lifts its corner of the body and costs climbing energy.
 *
 * Suspension honesty: there are no simulated springs or dampers per
 * wheel. Vertical load transfer is analytic (acceleration, braking,
 * cornering, curb height), and the visible body heave/pitch/roll is a
 * spring-damper visual driven by the sampled wheel heights plus that
 * load transfer, so the body leans outward in corners, dives under
 * braking and squats under power without feeding back into grip.
 *
 * The step is deterministic, allocation-free after creation and runs two
 * fixed substeps so the stiff lateral tire force stays stable at 60 Hz.
 * Rapier still owns position, contacts and crash resolution; this model
 * only commands horizontal velocity and yaw rate, like the old policy.
 */

export type Drivetrain = 'front' | 'rear';

export interface WheelProfile {
  readonly drivetrain: Drivetrain;
  /** Fraction of static weight on the front axle. */
  readonly frontWeight: number;
  readonly cgHeight: number;
  /** Peak drive force at the contact patches, newtons. */
  readonly driveForce: number;
  /** Peak brake deceleration the pedal asks for, m/s^2 before grip. */
  readonly brakeDecel: number;
  /** Fraction of brake force on the front axle. */
  readonly brakeBiasFront: number;
  readonly maxSteer: number;
  readonly gripScale: number;
  readonly topSpeed: number;
  readonly reverseTopSpeed: number;
  readonly wheelRadius: number;
}

/** Central tuning per vehicle type (owner decisions, 2026-12-15):
 * minivan/taxi front-drive, pickup/delivery van rear-drive, sport bike
 * rear wheel. No handbrake. Values are provisional pending owner feel. */
export const WHEEL_PROFILES: Readonly<Record<string, WheelProfile>> = Object.freeze({
  minivan: Object.freeze({ drivetrain: 'front', frontWeight: .58, cgHeight: .62,
    driveForce: 8400, brakeDecel: 8.6, brakeBiasFront: .64, maxSteer: .54,
    gripScale: .98, topSpeed: 34, reverseTopSpeed: 8.8, wheelRadius: .34 }),
  taxi: Object.freeze({ drivetrain: 'front', frontWeight: .58, cgHeight: .62,
    driveForce: 8800, brakeDecel: 8.6, brakeBiasFront: .64, maxSteer: .54,
    gripScale: .98, topSpeed: 35, reverseTopSpeed: 8.8, wheelRadius: .34 }),
  pickup: Object.freeze({ drivetrain: 'rear', frontWeight: .54, cgHeight: .68,
    driveForce: 11200, brakeDecel: 8.4, brakeBiasFront: .62, maxSteer: .52,
    gripScale: 1, topSpeed: 36, reverseTopSpeed: 8.8, wheelRadius: .37 }),
  'delivery-van': Object.freeze({ drivetrain: 'rear', frontWeight: .52, cgHeight: .82,
    driveForce: 10200, brakeDecel: 8, brakeBiasFront: .6, maxSteer: .5,
    gripScale: .94, topSpeed: 31, reverseTopSpeed: 8, wheelRadius: .36 }),
  ambulance: Object.freeze({ drivetrain: 'rear', frontWeight: .53, cgHeight: .8,
    driveForce: 11800, brakeDecel: 8.4, brakeBiasFront: .61, maxSteer: .52,
    gripScale: .96, topSpeed: 35, reverseTopSpeed: 8.4, wheelRadius: .36 }),
  'sport-bike': Object.freeze({ drivetrain: 'rear', frontWeight: .48, cgHeight: .55,
    driveForce: 2500, brakeDecel: 9.2, brakeBiasFront: .72, maxSteer: .48,
    gripScale: 1.04, topSpeed: 34, reverseTopSpeed: 3, wheelRadius: .31 }),
  // F149: remaining catalog kinds, plausible from mass/role; the shared
  // definition table (definitions.ts) references these values, so both
  // runtimes tune identically. Provisional pending owner feel, as above.
  'police-cruiser': Object.freeze({ drivetrain: 'rear', frontWeight: .53, cgHeight: .58,
    driveForce: 12500, brakeDecel: 9, brakeBiasFront: .65, maxSteer: .55,
    gripScale: 1.02, topSpeed: 38, reverseTopSpeed: 9, wheelRadius: .34 }),
  'compact-sedan': Object.freeze({ drivetrain: 'front', frontWeight: .59, cgHeight: .55,
    driveForce: 6800, brakeDecel: 8.8, brakeBiasFront: .66, maxSteer: .56,
    gripScale: 1, topSpeed: 33, reverseTopSpeed: 8.5, wheelRadius: .32 }),
  'sports-coupe': Object.freeze({ drivetrain: 'rear', frontWeight: .52, cgHeight: .5,
    driveForce: 10500, brakeDecel: 9.4, brakeBiasFront: .64, maxSteer: .55,
    gripScale: 1.06, topSpeed: 40, reverseTopSpeed: 8.5, wheelRadius: .34 }),
  supercar: Object.freeze({ drivetrain: 'rear', frontWeight: .42, cgHeight: .45,
    driveForce: 15000, brakeDecel: 10, brakeBiasFront: .62, maxSteer: .5,
    gripScale: 1.12, topSpeed: 48, reverseTopSpeed: 8, wheelRadius: .35 }),
  'food-truck': Object.freeze({ drivetrain: 'rear', frontWeight: .5, cgHeight: .95,
    driveForce: 15000, brakeDecel: 7.4, brakeBiasFront: .58, maxSteer: .46,
    gripScale: .92, topSpeed: 26, reverseTopSpeed: 6.5, wheelRadius: .4 }),
  'garbage-truck': Object.freeze({ drivetrain: 'rear', frontWeight: .42, cgHeight: 1.1,
    driveForce: 34000, brakeDecel: 6.8, brakeBiasFront: .55, maxSteer: .42,
    gripScale: .9, topSpeed: 24, reverseTopSpeed: 6, wheelRadius: .48 }),
  'city-bus': Object.freeze({ drivetrain: 'rear', frontWeight: .38, cgHeight: 1.05,
    driveForce: 30000, brakeDecel: 6.6, brakeBiasFront: .54, maxSteer: .44,
    gripScale: .9, topSpeed: 25, reverseTopSpeed: 6, wheelRadius: .48 }),
  'cargo-forklift': Object.freeze({ drivetrain: 'front', frontWeight: .62, cgHeight: .7,
    driveForce: 5500, brakeDecel: 6, brakeBiasFront: .7, maxSteer: .85,
    gripScale: .95, topSpeed: 8, reverseTopSpeed: 6, wheelRadius: .3 }),
  'motor-scooter': Object.freeze({ drivetrain: 'rear', frontWeight: .45, cgHeight: .5,
    driveForce: 1100, brakeDecel: 7.5, brakeBiasFront: .65, maxSteer: .55,
    gripScale: .98, topSpeed: 18, reverseTopSpeed: 2, wheelRadius: .25 }),
  // Pedal power: driveForce is the rider, mass includes the rider.
  bicycle: Object.freeze({ drivetrain: 'rear', frontWeight: .42, cgHeight: .95,
    driveForce: 210, brakeDecel: 5.5, brakeBiasFront: .6, maxSteer: .6,
    gripScale: .95, topSpeed: 9, reverseTopSpeed: .5, wheelRadius: .35 }),
});
const FALLBACK_PROFILE = WHEEL_PROFILES.minivan!;

export interface WheelSample {
  readonly traction: DrivingTraction;
  /** Ground height relative to carriageway grade, metres (curb > 0). */
  readonly height: number;
}
export type WheelSampler = (x: number, z: number) => WheelSample;

export interface WheelState {
  /** Local offsets: a = metres ahead of the centre, b = metres to the left. */
  readonly a: number;
  readonly b: number;
  readonly driven: boolean;
  readonly steered: boolean;
  steerAngle: number;
  /** Vertical load, newtons. */
  load: number;
  slipAngle: number;
  /** Longitudinal slip demand beyond grip, 0 = hooked up. */
  slipRatio: number;
  /** Smoothed ground height under this wheel, metres. */
  height: number;
  /** Wheel spin, rad/s, for telemetry and future art. */
  spin: number;
  tractionLong: number;
  tractionLat: number;
  targetHeight: number;
}

export interface WheelVehicleState extends Omit<DrivingState, 'vx' | 'vz' | 'yaw' | 'yawRate' | 'steer'> {
  vx: number;
  vz: number;
  yaw: number;
  yawRate: number;
  steer: number;
  readonly profile: WheelProfile;
  readonly massKg: number;
  readonly wheelbase: number;
  readonly track: number;
  readonly wheels: WheelState[];
  /** Body lift/pitch/roll from wheel heights and load transfer, visual.
   * Pitch > 0 is nose up, roll > 0 lifts the left side (outward lean in
   * a left turn). Velocities belong to the visual spring-damper. */
  heave: number;
  pitch: number;
  roll: number;
  heaveVel: number;
  pitchVel: number;
  rollVel: number;
  /** Largest |slip angle| this step, radians (tire audio/telemetry). */
  slip: number;
  /** Driven-wheel slip beyond grip this step, 0 = hooked up. */
  drivenSlip: number;
  prevAx: number;
  prevAy: number;
  seeded: boolean;
}

const GRAVITY = 9.81;
const BASE_MU = 1.02;
/** Cornering stiffness: lateral force per radian of slip, in units of mu*N. */
const CORNERING_STIFFNESS = 7;
const clamp = (n: number, low: number, high: number): number =>
  Number.isFinite(n) ? Math.max(low, Math.min(high, n)) : 0;

/** Ackermann: the inner front wheel steers more than the outer one.
 * `b` is the wheel's left offset; positive steer turns left. */
export function ackermannAngle(wheelbase: number, b: number, steerAngle: number): number {
  if (Math.abs(steerAngle) < 1e-6) return steerAngle;
  return Math.atan(wheelbase / (wheelbase / Math.tan(steerAngle) - b));
}

/** F149: profile values may be passed directly (shared definition table);
 * the id form keeps the original behaviour exactly, including the minivan
 * fallback for unknown ids and the sport bike's two wheels. */
export function createWheelVehicle(
  definitionId: string, tuning: DrivingTuning, track: number,
): WheelVehicleState;
export function createWheelVehicle(
  profile: WheelProfile, tuning: DrivingTuning, track: number,
  options?: { readonly twoWheel?: boolean },
): WheelVehicleState;
export function createWheelVehicle(
  definitionIdOrProfile: string | WheelProfile, tuning: DrivingTuning, track: number,
  options?: { readonly twoWheel?: boolean },
): WheelVehicleState {
  const profile = typeof definitionIdOrProfile === 'string'
    ? WHEEL_PROFILES[definitionIdOrProfile] ?? FALLBACK_PROFILE : definitionIdOrProfile;
  const bike = typeof definitionIdOrProfile === 'string'
    ? definitionIdOrProfile === 'sport-bike' : options?.twoWheel === true;
  const wheelbase = Math.max(.8, tuning.wheelbase);
  const front = wheelbase * (1 - profile.frontWeight);
  const rear = -wheelbase * profile.frontWeight;
  const halfTrack = bike ? 0 : Math.max(.5, track) / 2;
  const wheel = (a: number, b: number, driven: boolean, steered: boolean): WheelState => ({
    a, b, driven, steered, steerAngle: 0, load: 0, slipAngle: 0, slipRatio: 0,
    height: 0, spin: 0, tractionLong: 1, tractionLat: 1, targetHeight: 0,
  });
  const frontDriven = profile.drivetrain === 'front';
  return {
    vx: 0, vz: 0, yaw: 0, yawRate: 0, steer: 0,
    profile, massKg: Math.max(40, tuning.massKg), wheelbase,
    track: halfTrack * 2,
    wheels: bike
      ? [wheel(front, 0, false, true), wheel(rear, 0, true, false)]
      : [wheel(front, halfTrack, frontDriven, true), wheel(front, -halfTrack, frontDriven, true),
        wheel(rear, halfTrack, !frontDriven, false), wheel(rear, -halfTrack, !frontDriven, false)],
    heave: 0, pitch: 0, roll: 0, heaveVel: 0, pitchVel: 0, rollVel: 0,
    slip: 0, drivenSlip: 0,
    prevAx: 0, prevAy: 0, seeded: false,
  };
}

/** Adopt the body's actual motion on entry; no velocity or heading jump. */
export function resetWheelVehicle(
  state: WheelVehicleState, velocity: { vx: number; vz: number; yawRate: number }, yaw: number,
): WheelVehicleState {
  state.vx = clamp(velocity.vx, -60, 60);
  state.vz = clamp(velocity.vz, -60, 60);
  state.yawRate = clamp(velocity.yawRate, -4, 4);
  state.yaw = yaw;
  state.steer = 0;
  state.prevAx = 0;
  state.prevAy = 0;
  state.heaveVel = 0;
  state.pitchVel = 0;
  state.rollVel = 0;
  state.seeded = false;
  return state;
}

export function stepWheelVehicle(
  state: WheelVehicleState, input: DrivingInput, dt: number,
  position: { readonly x: number; readonly z: number },
  sample: WheelSampler, accelerationScale = 1,
): WheelVehicleState {
  if (!Number.isFinite(dt) || dt <= 0 || dt > .1) return state;
  const { profile, wheels } = state;
  const mass = state.massKg;
  const throttle = clamp(input.throttle, 0, 1);
  const brake = clamp(input.brake, 0, 1);
  const power = clamp(accelerationScale, 0, 1);
  state.steer += (clamp(input.steer, -1, 1) - state.steer) * (1 - Math.exp(-8 * dt));

  // Sample each contact patch once per fixed step, in world space.
  const sin = Math.sin(state.yaw), cos = Math.cos(state.yaw);
  let meanHeight = 0;
  for (const wheel of wheels) {
    const x = position.x + wheel.a * sin + wheel.b * cos;
    const z = position.z + wheel.a * cos - wheel.b * sin;
    const ground = sample(x, z);
    wheel.tractionLong = clamp(ground.traction.longitudinal, 0, 1.5);
    wheel.tractionLat = clamp(ground.traction.lateral, 0, 1.5);
    wheel.targetHeight = clamp(ground.height, -.2, .3);
    if (!state.seeded) wheel.height = wheel.targetHeight;
    meanHeight += wheel.height;
  }
  meanHeight /= wheels.length;
  state.seeded = true;

  const drivenCount = wheels.filter(wheel => wheel.driven).length;
  const substeps = 2, h = dt / substeps;
  let slip = 0, drivenSlip = 0;

  for (let sub = 0; sub < substeps; sub++) {
    const fSin = Math.sin(state.yaw), fCos = Math.cos(state.yaw);
    // Body-frame velocity: forward and left.
    let vF = state.vx * fSin + state.vz * fCos;
    let vL = state.vx * fCos - state.vz * fSin;
    const speed = Math.hypot(vF, vL);
    // Steering rack: full lock for parking, calmer at road speed.
    const steerAngle = state.steer * profile.maxSteer
      * (1 - .62 * clamp(Math.abs(vF) / profile.topSpeed, 0, 1));

    // Longitudinal demand shared by the driven wheels (open-differential
    // feel: a wheel that cannot use its share simply spins it away).
    const reversing = brake > 0 && vF <= .35;
    const braking = (brake > 0 && vF > .35) || (throttle > 0 && vF < -.35);
    let driveForce = 0;
    if (!braking && power > 0) {
      if (throttle > 0 && brake === 0) {
        driveForce = throttle * profile.driveForce * power
          * clamp(1 - .55 * Math.abs(vF) / profile.topSpeed, .22, 1);
      } else if (reversing && vF > -profile.reverseTopSpeed) {
        driveForce = -brake * profile.driveForce * .42 * power
          * clamp((profile.reverseTopSpeed + vF) / 2, 0, 1);
      }
    }
    const brakeForce = braking
      ? (brake > 0 ? brake : throttle) * mass * profile.brakeDecel : 0;

    // Load transfer from last substep's acceleration plus suspension
    // compression where a wheel rides up on the curb.
    const longTransfer = mass * state.prevAx * profile.cgHeight / state.wheelbase;
    const latTransfer = state.track > 0
      ? mass * state.prevAy * profile.cgHeight / state.track : 0;
    let forceF = 0, forceL = 0, torque = 0;

    for (const wheel of wheels) {
      const frontAxle = wheel.a > 0;
      const axleShare = frontAxle ? profile.frontWeight : 1 - profile.frontWeight;
      const sideShare = state.track > 0 ? .5 : 1;
      let load = mass * GRAVITY * axleShare * sideShare;
      load += (frontAxle ? -longTransfer : longTransfer) * sideShare;
      if (state.track > 0) load += (wheel.b > 0 ? -latTransfer : latTransfer) / 2;
      load *= clamp(1 + 2.2 * (wheel.height - meanHeight), .55, 1.8);
      wheel.load = Math.max(mass * GRAVITY * .02, load);

      wheel.steerAngle = wheel.steered
        ? ackermannAngle(state.wheelbase, wheel.b, steerAngle) : 0;
      const dSin = Math.sin(wheel.steerAngle), dCos = Math.cos(wheel.steerAngle);
      // Contact-patch velocity including yaw rotation, in wheel axes.
      const patchF = vF - state.yawRate * wheel.b;
      const patchL = vL + state.yawRate * wheel.a;
      const wheelF = patchF * dCos + patchL * dSin;
      const wheelL = -patchF * dSin + patchL * dCos;

      const muX = BASE_MU * profile.gripScale * wheel.tractionLong;
      const muY = BASE_MU * profile.gripScale * wheel.tractionLat;
      // Progressive lateral breakaway (Pacejka-lite saturation).
      wheel.slipAngle = Math.atan2(wheelL, Math.abs(wheelF) + 1.5);
      let fy = muY > 0
        ? -muY * wheel.load * Math.tanh(CORNERING_STIFFNESS * wheel.slipAngle / muY) : 0;
      // Longitudinal demand: drive, brake, rolling resistance.
      let fx = 0;
      if (wheel.driven) fx += driveForce / drivenCount;
      if (brakeForce > 0) {
        const bias = frontAxle ? profile.brakeBiasFront : 1 - profile.brakeBiasFront;
        const perWheel = brakeForce * bias / (state.track > 0 ? 2 : 1);
        fx -= Math.sign(wheelF || vF || 1) * perWheel;
      }
      fx -= Math.sign(wheelF) * .012 * wheel.load * clamp(Math.abs(wheelF) / 2, 0, 1);
      // Friction ellipse: combined slip spends one shared grip budget.
      const demand = Math.hypot(muY > 0 ? fx / (muX * wheel.load || 1) : 0,
        muX > 0 ? fy / (muY * wheel.load || 1) : 0);
      wheel.slipRatio = Math.max(0, demand - 1);
      if (demand > 1) { fx /= demand; fy /= demand; }
      wheel.spin = wheelF / profile.wheelRadius
        + (wheel.driven ? Math.sign(driveForce) * wheel.slipRatio * 18 : 0);
      slip = Math.max(slip, Math.abs(wheel.slipAngle));
      if (wheel.driven) drivenSlip = Math.max(drivenSlip, wheel.slipRatio);

      const bodyF = fx * dCos - fy * dSin;
      const bodyL = fx * dSin + fy * dCos;
      forceF += bodyF;
      forceL += bodyL;
      torque += wheel.a * bodyL - wheel.b * bodyF;
    }

    // Aerodynamic drag and a gentle yaw damper keep the car settleable.
    const drag = .34 + mass / 3200;
    forceF -= drag * vF * Math.abs(vF);
    forceL -= drag * .7 * vL * Math.abs(vL);
    torque -= state.yawRate * mass * state.wheelbase * .32;

    const ax = forceF / mass, ay = forceL / mass;
    state.prevAx = ax;
    state.prevAy = ay;
    // Integrate velocity in world space: the heading may rotate faster
    // than the velocity vector, which is exactly how slip angle builds.
    state.vx += (ax * fSin + ay * fCos) * h;
    state.vz += (ax * fCos - ay * fSin) * h;
    // No creep: a stopped car with no drive input stays stopped.
    if (driveForce === 0 && Math.hypot(state.vx, state.vz) < .12) {
      state.vx = 0; state.vz = 0;
    }
    const inertia = mass * (state.wheelbase ** 2 + Math.max(state.track, .6) ** 2) / 9;
    state.yawRate = clamp(state.yawRate + torque / inertia * h, -3.2, 3.2);
    if (Math.abs(vF) < .12 && driveForce === 0) state.yawRate *= Math.exp(-6 * h);
    state.yaw += state.yawRate * h;
    void speed;
  }

  // Suspension travel toward the sampled ground: the tire envelops the
  // curb over a few steps instead of teleporting, and climbing costs the
  // potential energy the body gains (arcade-light, capped).
  let climb = 0, frontH = 0, rearH = 0, leftH = 0, rightH = 0, frontN = 0, rearN = 0;
  for (const wheel of wheels) {
    const before = wheel.height;
    const travel = clamp(wheel.targetHeight - before, -1.6 * dt, 1.6 * dt);
    wheel.height = before + travel;
    if (travel > 0) climb += travel / wheels.length;
    if (wheel.a > 0) { frontH += wheel.height; frontN++; } else { rearH += wheel.height; rearN++; }
    if (wheel.b > 0) leftH += wheel.height; else if (wheel.b < 0) rightH += wheel.height;
  }
  const speedNow = Math.hypot(state.vx, state.vz);
  if (climb > 0 && speedNow > .4) {
    const loss = Math.min(speedNow * .25, GRAVITY * climb / speedNow);
    const scale = (speedNow - loss) / speedNow;
    state.vx *= scale;
    state.vz *= scale;
  }
  const targetHeave = wheels.reduce((sum, wheel) => sum + wheel.height, 0) / wheels.length;
  // Body targets: wheel-height geometry, softened because real springs
  // absorb part of a one-sided curb, plus load-transfer lean scaled by
  // centre-of-gravity height (the tall delivery van rolls most). Pitch
  // follows longitudinal acceleration directly: braking (prevAx < 0)
  // dives the nose down, power squats the rear. The earlier sign did
  // the opposite and the roll gain capped near 2.5 degrees, so the body
  // barely moved (owner feedback 2026-12-17); hard cornering now leans
  // about 5 degrees, hard braking dives about 3.5 degrees. The
  // bike keeps its separate banking lean and gets no load roll here.
  const cgScale = profile.cgHeight / .62;
  const targetPitch = .7 * Math.atan2(frontH / Math.max(1, frontN) - rearH / Math.max(1, rearN),
    state.wheelbase) + clamp(state.prevAx * .0058 * cgScale, -.055, .045);
  const targetRoll = state.track > 0
    ? .7 * Math.atan2(leftH / 2 - rightH / 2, state.track)
      + clamp(state.prevAy * .0105 * cgScale, -.095, .095)
    : 0;
  // Visual spring-damper per axis: a little overshoot and settle like a
  // real body, substepped so large frame steps stay stable. It never
  // feeds back into tire forces, so handling cannot destabilise.
  const spring = (axis: 'heave' | 'pitch' | 'roll', vel: 'heaveVel' | 'pitchVel' | 'rollVel',
    target: number, omega: number, zeta: number) => {
    const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const accel = omega * omega * (target - state[axis]) - 2 * zeta * omega * state[vel];
      state[vel] = clamp(state[vel] + accel * h, -2, 2);
      state[axis] += state[vel] * h;
    }
  };
  spring('heave', 'heaveVel', targetHeave, 9, .55);
  spring('pitch', 'pitchVel', targetPitch, 7, .38);
  spring('roll', 'rollVel', targetRoll, 7, .38);
  state.heave = clamp(state.heave, -.05, .25);
  state.pitch = clamp(state.pitch, -.12, .12);
  state.roll = clamp(state.roll, -.17, .17);
  state.slip = slip;
  state.drivenSlip = drivenSlip;
  return state;
}
