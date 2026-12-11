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
    case 'ending': return sampleWeather(showers[0].calm + showers[0].rain - 1 + seconds);
    case 'cycle': return sampleWeather(showers[0].calm - 1 + seconds);
    case 'drying': return sampleWeather(showers[0].calm + showers[0].rain + DRYING_SECONDS * .55);
    default: return DRY_WEATHER;
  }
}
