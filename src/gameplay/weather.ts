export type WeatherSample = Readonly<{
  phase: 'dry' | 'shower' | 'drying';
  precipitation: number;
  asphaltWetness: number;
}>;

export const DRY_WEATHER = Object.freeze({ phase: 'dry', precipitation: 0, asphaltWetness: 0 }) satisfies WeatherSample;
const FULL_RAIN = Object.freeze({ phase: 'shower', precipitation: 1, asphaltWetness: 1 }) satisfies WeatherSample;
const DRYING_SECONDS = 28;
const showers = [{ calm:58, rain:24 }, { calm:82, rain:34 }, { calm:69, rain:27 }] as const;
const CYCLE_SECONDS = showers.reduce((total, entry) => total + entry.calm + entry.rain + DRYING_SECONDS, 0);
const fade = (fraction: number) => {
  const value = Math.max(0, Math.min(1, fraction));
  return value * value * (3 - 2 * value);
};

/** Pure outdoor-time sample. Precipitation ends before grip recovers. */
export function sampleWeather(seconds: number): WeatherSample {
  if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Invalid weather clock.');
  let here = seconds % CYCLE_SECONDS;
  for (const { calm, rain } of showers) {
    if (here < calm) return DRY_WEATHER;
    here -= calm;
    if (here < rain) return {
      phase: 'shower', precipitation: fade(here / 3) * fade((rain - here) / 3),
      asphaltWetness: fade(here / 8),
    };
    here -= rain;
    if (here < DRYING_SECONDS) return { phase: 'drying', precipitation: 0,
      asphaltWetness: 1 - fade(here / DRYING_SECONDS) };
    here -= DRYING_SECONDS;
  }
  return DRY_WEATHER;
}

/** Reference views only exist in inspection and cannot alter normal play. */
export function outdoorWeather(inspecting: boolean, preset: string | null, seconds: number): WeatherSample {
  if (!inspecting) return sampleWeather(seconds);
  switch (preset) {
    case 'rain': return FULL_RAIN;
    case 'storm': return FULL_RAIN;
    case 'ending': return sampleWeather(showers[0].calm + showers[0].rain - 1 + seconds);
    case 'cycle': return sampleWeather(showers[0].calm - 1 + seconds);
    case 'drying': return sampleWeather(showers[0].calm + showers[0].rain + DRYING_SECONDS * .55);
    default: return DRY_WEATHER;
  }
}

export type SurfaceWaterSample = Readonly<{ opacity: number; seed: number }>;
export const SURFACE_WATER_HOLD = 30;
export const SURFACE_WATER_FADE = 3;
const NO_SURFACE_WATER: SurfaceWaterSample = Object.freeze({ opacity: 0, seed: 0 });

/** Share the outdoor schedule, without changing precipitation or tire grip.
 * The 33-second tail includes five seconds in the next dry phase. */
export function sampleSurfaceWater(seconds: number): SurfaceWaterSample {
  if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Invalid weather clock.');
  const cycle = Math.floor(seconds / CYCLE_SECONDS);
  let start = cycle * CYCLE_SECONDS;
  for (const [i, { calm, rain }] of showers.entries()) {
    const age = seconds - (start + calm);
    if (age >= 0 && age < rain + SURFACE_WATER_HOLD + SURFACE_WATER_FADE) return {
      opacity: fade(age / 7) * (1 - fade((age - rain - SURFACE_WATER_HOLD) / SURFACE_WATER_FADE)),
      seed: (cycle * showers.length + i) % 997 + 1,
    };
    start += calm + rain + DRYING_SECONDS;
  }
  // The final shower's film can carry into the first five seconds of a cycle.
  const trail = seconds - (cycle * CYCLE_SECONDS - DRYING_SECONDS);
  if (cycle > 0 && trail < SURFACE_WATER_HOLD + SURFACE_WATER_FADE) return {
    opacity: 1 - fade((trail - SURFACE_WATER_HOLD) / SURFACE_WATER_FADE),
    seed: (cycle * showers.length - 1) % 997 + 1,
  };
  return NO_SURFACE_WATER;
}

export function outdoorSurfaceWater(inspecting: boolean, preset: string | null, seconds: number): SurfaceWaterSample {
  if (!inspecting) return sampleSurfaceWater(seconds);
  const first = showers[0];
  switch (preset) {
    case 'rain': case 'storm': return { opacity: 1, seed: 1 };
    case 'ending': return sampleSurfaceWater(first.calm + first.rain - 1 + seconds);
    case 'cycle': return sampleSurfaceWater(first.calm - 1 + seconds);
    case 'drying': return sampleSurfaceWater(first.calm + first.rain + DRYING_SECONDS * .55);
    default: return NO_SURFACE_WATER;
  }
}

export type AtmosphereSample = Readonly<{
  fog: number;
  lightning: number;
  thunder: number;
}>;
export const CLEAR_ATMOSPHERE = Object.freeze({ fog: 0, lightning: 0, thunder: 0 }) satisfies AtmosphereSample;

const fogPulse = (seconds: number, length: number) => fade(seconds / 4) * fade((length - seconds) / 5);
const flashPulse = (seconds: number) => fade(seconds / .075) * fade((.39 - seconds) / .315);
const hashUnit = (index: number) => {
  const x = Math.imul((index + 1) ^ 0x4f89d239, 0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 0x100000000;
};

function withStorm(fog: number, relative: number, thunderDelay: number, strength: number): AtmosphereSample {
  const lightning = flashPulse(relative);
  // A fixed-step consumer reacts on the rising edge, not every frame in this window.
  const thunder = relative >= thunderDelay && relative < thunderDelay + .24 ? strength : 0;
  return fog || lightning || thunder ? { fog, lightning, thunder } : CLEAR_ATMOSPHERE;
}

/** One faint single flash in some showers, and occasional independent dry/coastal fog. */
export function outdoorAtmosphere(inspecting: boolean, preset: string | null, seconds: number): AtmosphereSample {
  if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Invalid atmosphere clock.');
  if (inspecting) {
    if (preset === 'fog') {
      const fog = fogPulse(seconds, 24);
      return fog ? { ...CLEAR_ATMOSPHERE, fog } : CLEAR_ATMOSPHERE;
    }
    if (preset === 'storm') return withStorm(.64 * fogPulse(seconds, 26), seconds - 3.8, .83, .78);
    return CLEAR_ATMOSPHERE;
  }
  let elapsed = seconds % CYCLE_SECONDS;
  const cycle = Math.floor(seconds / CYCLE_SECONDS);
  for (const [i, { calm, rain }] of showers.entries()) {
    const length = calm + rain + DRYING_SECONDS;
    if (elapsed < length) {
      const event = cycle * showers.length + i;
      const chance = hashUnit(event * 3);
      if (elapsed < calm) {
        const fog = hashUnit(event * 3 + 1) < .63 ? fogPulse(elapsed - calm * .47, 21) * .79 : 0;
        return fog ? { ...CLEAR_ATMOSPHERE, fog } : CLEAR_ATMOSPHERE;
      }
      if (elapsed >= calm + rain || chance >= .52) return CLEAR_ATMOSPHERE;
      const variant = hashUnit(event * 3 + 2);
      const during = elapsed - calm;
      return withStorm(.45 * fogPulse(during - 2, rain - 4),
        during - rain * (.44 + .16 * variant), .62 + .73 * variant, .61 + .24 * variant);
    }
    elapsed -= length;
  }
  return CLEAR_ATMOSPHERE;
}
