/**
 * F076: pure virtual gearbox / engine-speed model for procedural engine audio.
 *
 * The model only turns vehicle speed and pedal input into a gear, an engine
 * speed, a load estimate and discrete shift/pop events. It owns no audio
 * nodes, so it can be unit tested and stepped at a throttled rate without
 * allocating in the hot loop (the state object is mutated in place).
 */

export type EngineVehicleId = 'minivan' | 'pickup' | 'delivery-van' | 'sport-bike' | 'taxi' | 'ambulance'
  | 'police-cruiser' | 'compact-sedan' | 'sports-coupe' | 'supercar'
  | 'food-truck' | 'garbage-truck' | 'city-bus' | 'cargo-forklift'
  | 'motor-scooter';

export interface EngineProfile {
  readonly id: EngineVehicleId;
  /** Cylinder count; drives the firing frequency in the synth. */
  readonly cylinders: number;
  readonly idleRpm: number;
  readonly redlineRpm: number;
  /** Forward speed (m/s) at the top of each gear, ascending. */
  readonly gearTopSpeeds: readonly number[];
  /** Exhaust pops/bangs on downshifts and overrun (sport-bike and pickup). */
  readonly pops: boolean;
  /** Relative voice level before master volume, kept subtle. */
  readonly gain: number;
  /** Lowpass range (Hz) mapped from load in the synth. */
  readonly filterMinHz: number;
  readonly filterMaxHz: number;
}

export const ENGINE_PROFILES: Readonly<Record<EngineVehicleId, EngineProfile>> = Object.freeze({
  minivan: Object.freeze({
    id: 'minivan', cylinders: 6, idleRpm: 700, redlineRpm: 5200,
    gearTopSpeeds: [10, 16, 22, 28, 34], pops: false, gain: .42,
    filterMinHz: 320, filterMaxHz: 1800,
  }),
  taxi: Object.freeze({
    id: 'taxi', cylinders: 6, idleRpm: 700, redlineRpm: 5200,
    gearTopSpeeds: [10, 16, 22, 28, 34], pops: false, gain: .42,
    filterMinHz: 320, filterMaxHz: 1800,
  }),
  pickup: Object.freeze({
    id: 'pickup', cylinders: 8, idleRpm: 650, redlineRpm: 5500,
    gearTopSpeeds: [11, 17, 24, 30, 36], pops: true, gain: .52,
    filterMinHz: 300, filterMaxHz: 2400,
  }),
  'delivery-van': Object.freeze({
    id: 'delivery-van', cylinders: 4, idleRpm: 750, redlineRpm: 4200,
    gearTopSpeeds: [9, 14, 20, 26, 32], pops: false, gain: .46,
    filterMinHz: 260, filterMaxHz: 1300,
  }),
  ambulance: Object.freeze({
    id: 'ambulance', cylinders: 6, idleRpm: 720, redlineRpm: 4800,
    gearTopSpeeds: [10, 16, 22, 29, 35], pops: false, gain: .46,
    filterMinHz: 280, filterMaxHz: 1500,
  }),
  'sport-bike': Object.freeze({
    id: 'sport-bike', cylinders: 4, idleRpm: 1300, redlineRpm: 11500,
    gearTopSpeeds: [13, 19, 24, 29, 32], pops: true, gain: .44,
    filterMinHz: 500, filterMaxHz: 4200,
  }),
  // F149 catalog kinds, derived from the profiles above by role/mass;
  // gear tops stay at or below each kind's wheel-profile top speed.
  'police-cruiser': Object.freeze({
    id: 'police-cruiser', cylinders: 8, idleRpm: 680, redlineRpm: 5800,
    gearTopSpeeds: [11, 18, 25, 32, 38], pops: false, gain: .5,
    filterMinHz: 300, filterMaxHz: 2300,
  }),
  'compact-sedan': Object.freeze({
    id: 'compact-sedan', cylinders: 4, idleRpm: 720, redlineRpm: 5600,
    gearTopSpeeds: [9, 15, 21, 27, 33], pops: false, gain: .38,
    filterMinHz: 300, filterMaxHz: 1700,
  }),
  'sports-coupe': Object.freeze({
    id: 'sports-coupe', cylinders: 6, idleRpm: 750, redlineRpm: 6800,
    gearTopSpeeds: [12, 19, 26, 33, 40], pops: true, gain: .48,
    filterMinHz: 340, filterMaxHz: 3000,
  }),
  supercar: Object.freeze({
    id: 'supercar', cylinders: 10, idleRpm: 900, redlineRpm: 8200,
    gearTopSpeeds: [14, 22, 30, 39, 48], pops: true, gain: .52,
    filterMinHz: 380, filterMaxHz: 3800,
  }),
  'food-truck': Object.freeze({
    id: 'food-truck', cylinders: 6, idleRpm: 700, redlineRpm: 4200,
    gearTopSpeeds: [7, 11, 16, 21, 26], pops: false, gain: .48,
    filterMinHz: 240, filterMaxHz: 1200,
  }),
  'garbage-truck': Object.freeze({
    id: 'garbage-truck', cylinders: 6, idleRpm: 620, redlineRpm: 3600,
    gearTopSpeeds: [6, 10, 14, 19, 24], pops: false, gain: .52,
    filterMinHz: 220, filterMaxHz: 1000,
  }),
  'city-bus': Object.freeze({
    id: 'city-bus', cylinders: 6, idleRpm: 600, redlineRpm: 3400,
    gearTopSpeeds: [6, 10, 15, 20, 25], pops: false, gain: .5,
    filterMinHz: 210, filterMaxHz: 950,
  }),
  'cargo-forklift': Object.freeze({
    id: 'cargo-forklift', cylinders: 4, idleRpm: 800, redlineRpm: 3200,
    gearTopSpeeds: [3, 5, 8], pops: false, gain: .4,
    filterMinHz: 260, filterMaxHz: 900,
  }),
  'motor-scooter': Object.freeze({
    id: 'motor-scooter', cylinders: 1, idleRpm: 1500, redlineRpm: 8000,
    gearTopSpeeds: [7, 12, 18], pops: false, gain: .34,
    filterMinHz: 420, filterMaxHz: 2600,
  }),
});

/** Every land kind's engineId resolves to its own profile (F149);
 * the minivan fallback only guards unknown/legacy ids. */
export function engineProfileFor(vehicleId: string): EngineProfile {
  return (ENGINE_PROFILES as Readonly<Record<string, EngineProfile>>)[vehicleId]
    ?? ENGINE_PROFILES.minivan;
}

export interface EngineInput {
  /** Signed forward speed in m/s (negative while reversing). */
  readonly speed: number;
  /** 0..1 accelerator. */
  readonly throttle: number;
  /** 0..1 brake (also the reverse pedal near a stop). */
  readonly brake: number;
}

export type EngineShift = 'up' | 'down' | null;

export interface EngineState {
  profile: EngineProfile;
  /** -1 reverse, 1..n forward gears. */
  gear: number;
  rpm: number;
  /** Smoothed 0..1 engine load estimate. */
  load: number;
  /** Shift that happened in the most recent step, if any. */
  shifted: EngineShift;
  /** True only in the step a pop/bang should be triggered. */
  pop: boolean;
  time: number;
  shiftCooldown: number;
  popCooldown: number;
  previousThrottle: number;
  previousRpm: number;
}

const clamp = (value: number, low: number, high: number): number =>
  Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low;
const blend = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** Speed (m/s) at the bottom of a forward gear's useful band. */
function gearBottomSpeed(profile: EngineProfile, gear: number): number {
  if (gear <= 1) return 0;
  // Bands overlap so an upshift lands mid-range instead of at idle.
  return profile.gearTopSpeeds[gear - 2]! * .62;
}

/** Steady-state RPM for a speed inside a forward gear, before smoothing. */
export function rpmForSpeed(profile: EngineProfile, gear: number, speed: number): number {
  const top = profile.gearTopSpeeds[clamp(gear, 1, profile.gearTopSpeeds.length) - 1]!;
  const bottom = gearBottomSpeed(profile, gear);
  const ratio = clamp((speed - bottom) / Math.max(1, top - bottom), 0, 1);
  // Keep a floor above idle once rolling so shifts stay audible.
  const floor = profile.idleRpm + (profile.redlineRpm - profile.idleRpm) * .12;
  return floor + (profile.redlineRpm - floor) * ratio;
}

export function createEngineState(profile: EngineProfile): EngineState {
  return {
    profile, gear: 1, rpm: profile.idleRpm, load: 0, shifted: null, pop: false,
    time: 0, shiftCooldown: 0, popCooldown: 0, previousThrottle: 0,
    previousRpm: profile.idleRpm,
  };
}

export function resetEngineState(state: EngineState, profile: EngineProfile): void {
  state.profile = profile;
  state.gear = 1;
  state.rpm = profile.idleRpm;
  state.load = 0;
  state.shifted = null;
  state.pop = false;
  state.shiftCooldown = 0;
  state.popCooldown = 0;
  state.previousThrottle = 0;
  state.previousRpm = profile.idleRpm;
}

/**
 * Advance the gearbox. `random` is injectable for deterministic tests and is
 * only consulted for pop probability.
 */
export function stepEngine(
  state: EngineState, input: EngineInput, dt: number,
  random: () => number = Math.random,
): EngineState {
  const profile = state.profile;
  const step = clamp(dt, 0, .1);
  const speed = Number.isFinite(input.speed) ? input.speed : 0;
  const throttle = clamp(input.throttle, 0, 1);
  const brake = clamp(input.brake, 0, 1);
  state.time += step;
  state.shifted = null;
  state.pop = false;
  state.shiftCooldown = Math.max(0, state.shiftCooldown - step);
  state.popCooldown = Math.max(0, state.popCooldown - step);
  const rpmBefore = state.rpm;
  const loadBefore = state.load;

  const reversing = speed < -.3 || (speed <= .3 && brake > .05 && throttle === 0 && state.gear === -1);
  if (reversing) {
    state.gear = -1;
  } else if (state.gear === -1 && speed > -.1) {
    state.gear = 1;
    state.shiftCooldown = Math.max(state.shiftCooldown, .25);
  }

  if (state.gear > 0) {
    const gears = profile.gearTopSpeeds.length;
    if (state.shiftCooldown <= 0 && state.gear < gears) {
      // Light throttle shifts early; full throttle holds the gear longer.
      const upSpeed = profile.gearTopSpeeds[state.gear - 1]! * (.8 + .2 * throttle);
      if (speed > upSpeed) {
        state.gear += 1;
        state.shifted = 'up';
        state.shiftCooldown = .45;
      }
    }
    if (state.shifted === null && state.shiftCooldown <= 0 && state.gear > 1) {
      // Braking downshifts happen earlier than coasting downshifts, and
      // harder braking earlier still: revs jump up into the lower gear and
      // then fall with road speed, giving audible engine braking. The wide
      // gap to the upshift speed plus the cooldown prevents hunting.
      const brakeStrength = speed > 2.5 && throttle < .2
        ? clamp((brake - .12) / .88, 0, 1) : 0;
      const coastDownSpeed = gearBottomSpeed(profile, state.gear) - 1.6;
      const downSpeed = coastDownSpeed + brakeStrength * 4.4;
      const lowerGearRpm = rpmForSpeed(profile, state.gear - 1, speed);
      const brakeDownshift = brakeStrength > 0 && speed < downSpeed
        && lowerGearRpm < profile.redlineRpm * .94
        && lowerGearRpm > rpmForSpeed(profile, state.gear, speed) + 250;
      const kickdown = throttle > .85
        && speed < profile.gearTopSpeeds[state.gear - 2]! * .94
        && lowerGearRpm < profile.redlineRpm * .97;
      if (speed < coastDownSpeed || brakeDownshift || kickdown) {
        state.gear -= 1;
        state.shifted = 'down';
        state.shiftCooldown = kickdown ? .6 : brakeDownshift ? .32 : .45;
      }
    }
  }

  // Target RPM: gear band while rolling, pedal flare at a standstill,
  // a shallow band in reverse, idle (with a gentle wobble) otherwise.
  let targetRpm: number;
  if (state.gear === -1) {
    const ratio = clamp(Math.abs(speed) / 8.8, 0, 1);
    targetRpm = profile.idleRpm + (profile.redlineRpm * .55 - profile.idleRpm) * ratio
      + throttle * 0 + brake * 500;
  } else if (speed > .4) {
    targetRpm = rpmForSpeed(profile, state.gear, speed);
    // A little extra rev under load, fading out as speed takes over.
    targetRpm += throttle * 350 * clamp(1 - speed / 12, 0, 1);
  } else {
    targetRpm = profile.idleRpm + throttle * (profile.redlineRpm * .45)
      + Math.sin(state.time * 7.3) * 22 + Math.sin(state.time * 13.1) * 10;
  }
  targetRpm = clamp(targetRpm, profile.idleRpm * .92, profile.redlineRpm);
  // Revs climb faster than they fall; a shift drop should still be quick.
  const rate = state.shifted === 'down' ? 11
    : state.shifted === 'up' ? 8
    : targetRpm > state.rpm ? 5.5 : 7;
  state.rpm += (targetRpm - state.rpm) * blend(rate, step);
  state.rpm = clamp(state.rpm, profile.idleRpm * .9, profile.redlineRpm);

  const loadTarget = state.gear === -1
    ? brake * .6
    : clamp(throttle * (speed > .4 ? 1 : .7) + (brake > 0 && speed > 2 ? brake * .28 : 0), 0, 1);
  state.load += (loadTarget - state.load) * blend(loadTarget > state.load ? 6 : 3.5, step);

  // Pops & bangs: sport profiles only, after real load/revs, rate limited.
  if (profile.pops && state.popCooldown <= 0) {
    const hot = rpmBefore > profile.redlineRpm * .52 || loadBefore > .55;
    const downshiftPop = state.shifted === 'down' && hot && random() < .8;
    const overrunPop = state.previousThrottle > .6 && throttle < .15
      && rpmBefore > profile.redlineRpm * .58 && speed > 4 && random() < .7;
    if (downshiftPop || overrunPop) {
      state.pop = true;
      state.popCooldown = .5;
    }
  }

  state.previousThrottle = throttle;
  state.previousRpm = rpmBefore;
  return state;
}

/**
 * Cheap stateless approximation for traffic cars: estimate a gear band from
 * speed alone and map it to RPM. No per-car state, no events, no pops.
 */
export function trafficEngineRpm(profile: EngineProfile, speed: number): number {
  const forward = Math.abs(Number.isFinite(speed) ? speed : 0);
  if (forward < .4) return profile.idleRpm;
  let gear = 1;
  while (gear < profile.gearTopSpeeds.length && forward > profile.gearTopSpeeds[gear - 1]! * .88) {
    gear += 1;
  }
  return rpmForSpeed(profile, gear, forward);
}

/** Four-stroke firing frequency in Hz for a given engine speed. */
export function firingFrequencyHz(profile: EngineProfile, rpm: number): number {
  return Math.max(8, (rpm / 60) * (profile.cylinders / 2));
}
