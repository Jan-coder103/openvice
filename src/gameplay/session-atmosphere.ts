import {
  CLEAR_ATMOSPHERE, DRY_WEATHER, outdoorAtmosphere, outdoorSurfaceWater,
  outdoorWeather,
} from './weather.ts';
import type { AtmosphereSample, SurfaceWaterSample, WeatherSample } from './weather.ts';

/**
 * F147 shared session atmosphere clock (D-203 gate): one owner for
 * outdoor simulation seconds, weather/atmosphere sampling, the
 * thunder edge and surface-water film, used by the original runtime
 * and custom-map play instead of two copied wirings. The runtimes
 * decide when time advances (pause, collision waits, inspection
 * presets); the clock decides what the sky is at that second.
 */
export function createAtmosphereClock(options: {
  /** Inspection/benchmark reference presets may override the schedule. */
  inspecting?: boolean;
  preset?: string | null;
  /** Disabled worlds stay dry/clear and time does not advance. */
  enabled?: boolean;
} = {}) {
  const inspecting = options.inspecting ?? false;
  const preset = options.preset ?? null;
  const enabled = options.enabled ?? true;
  let seconds = 0;
  let weather: WeatherSample = enabled
    ? outdoorWeather(inspecting, preset, 0) : DRY_WEATHER;
  let atmosphere: AtmosphereSample = enabled
    ? outdoorAtmosphere(inspecting, preset, 0) : CLEAR_ATMOSPHERE;
  return {
    get seconds() { return seconds; },
    get weather() { return weather; },
    get atmosphere() { return atmosphere; },
    /**
     * Advance outdoor time; returns the thunder intensity when a
     * thunder edge starts this step, otherwise null.
     */
    advance(dt: number): number | null {
      if (!enabled) return null;
      seconds += dt;
      weather = outdoorWeather(inspecting, preset, seconds);
      const next = outdoorAtmosphere(inspecting, preset, seconds);
      const thunder = next.thunder && !atmosphere.thunder ? next.thunder : null;
      atmosphere = next;
      return thunder;
    },
    surfaceWater(atSeconds = seconds): SurfaceWaterSample {
      return outdoorSurfaceWater(inspecting, preset, atSeconds);
    },
  };
}
export type AtmosphereClock = ReturnType<typeof createAtmosphereClock>;

/**
 * F147 shared pause gate: named suspension sources (pause menu,
 * teleport transition, map dialog, external shell pause) composed in
 * one place, so input suspension and simulation pause cannot drift
 * between the original runtime and custom-map play. Sources may be
 * booleans set by the runtime or predicates over live view state.
 */
export function createPauseGate() {
  const sources = new Map<string, boolean | (() => boolean)>();
  return {
    set(name: string, active: boolean | (() => boolean)) {
      sources.set(name, active);
    },
    isActive(name: string): boolean {
      const source = sources.get(name);
      return typeof source === 'function' ? source() : source === true;
    },
    get paused(): boolean {
      for (const source of sources.values())
        if (typeof source === 'function' ? source() : source) return true;
      return false;
    },
  };
}
export type PauseGate = ReturnType<typeof createPauseGate>;
