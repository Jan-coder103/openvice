import type { SunVector } from './shadow-plan.ts';

export const PHASE_SECONDS = 120;
export const TRANSITION_SECONDS = 2;
export const DAY_LENGTH_SECONDS = 480;
export const LIGHT_PHASES = ['dawn', 'day', 'dusk', 'night'] as const;
export type LightPhase = typeof LIGHT_PHASES[number];
type RGB = readonly [number, number, number];

interface LightPalette {
  readonly direction: SunVector;
  readonly background: RGB;
  readonly beam: RGB;
  readonly sky: RGB;
  readonly ground: RGB;
  readonly beamIntensity: number;
  readonly fillIntensity: number;
  readonly terrainFill: RGB;
  readonly terrainBeam: RGB;
  readonly waterBlend: number;
  readonly shadowStrength: number;
}

const radians = Math.PI / 180;
const direction = (azimuth: number, elevation: number): SunVector => ({
  x: Math.sin(azimuth * radians) * Math.cos(elevation * radians),
  y: Math.sin(elevation * radians),
  z: -Math.cos(azimuth * radians) * Math.cos(elevation * radians),
});

// Linear RGB. The top-down view needs discernible ground and shallow water even at night.
const palettes: Readonly<Record<LightPhase, LightPalette>> = {
  dawn: { direction: direction(105, 15), background: [.027, .235, .282],
    beam: [1, .52, .31], sky: [.66, .76, 1], ground: [.25, .16, .15],
    beamIntensity: 2.2, fillIntensity: 1.65, terrainFill: [.67, .65, .71], terrainBeam: [1.50, .98, .51],
    waterBlend: .68, shadowStrength: .88 },
  day: { direction: direction(180, 66), background: [.024, .305, .35],
    beam: [1, .89, .72], sky: [.81, .91, 1], ground: [.25, .23, .19],
    beamIntensity: 2.25, fillIntensity: 1.85, terrainFill: [.72, .76, .80], terrainBeam: [.59, .54, .45],
    waterBlend: .65, shadowStrength: .46 },
  dusk: { direction: direction(253, 14), background: [.029, .171, .207],
    beam: [1, .41, .18], sky: [.69, .67, 1], ground: [.21, .12, .13],
    beamIntensity: 2.15, fillIntensity: 1.45, terrainFill: [.67, .55, .63], terrainBeam: [1.78, .85, .32],
    waterBlend: .75, shadowStrength: .84 },
  night: { direction: direction(341, 39), background: [.012, .044, .079],
    beam: [.42, .62, 1], sky: [.40, .53, .88], ground: [.17, .18, .25],
    beamIntensity: .82, fillIntensity: .88, terrainFill: [.25, .33, .47], terrainBeam: [.15, .24, .33],
    waterBlend: .88, shadowStrength: .35 },
};

export interface DayNightSample extends LightPalette {
  readonly phase: LightPhase;
  readonly transition: number;
  /** F078: 1 only in the night phase; fades with the existing 2 s phase transitions. */
  readonly nightFactor: number;
}
const fixed = LIGHT_PHASES.map((phase): DayNightSample => ({ ...palettes[phase], phase, transition: 0,
  nightFactor: phase === 'night' ? 1 : 0 }));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const rgb = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** The final two seconds belong to the outgoing phase. The holds reuse the same immutable sample. */
export function sampleDayNight(seconds: number): DayNightSample {
  if (!Number.isFinite(seconds)) throw new Error('Invalid day/night time.');
  const remainder = seconds % DAY_LENGTH_SECONDS;
  const time = remainder < 0 ? remainder + DAY_LENGTH_SECONDS : remainder;
  const index = Math.floor(time / PHASE_SECONDS);
  const a = fixed[index]!;
  const elapsed = time - index * PHASE_SECONDS;
  const t = (elapsed - (PHASE_SECONDS - TRANSITION_SECONDS)) / TRANSITION_SECONDS;
  if (t <= 0) return a;
  const b = fixed[(index + 1) % fixed.length]!;
  const blend = t * t * (3 - 2 * t);
  const x = mix(a.direction.x, b.direction.x, blend), y = mix(a.direction.y, b.direction.y, blend),
    z = mix(a.direction.z, b.direction.z, blend);
  const length = Math.hypot(x, y, z);
  return { phase: a.phase, transition: blend, nightFactor: mix(a.nightFactor, b.nightFactor, blend), direction: { x: x / length, y: y / length, z: z / length },
    background: rgb(a.background, b.background, blend), beam: rgb(a.beam, b.beam, blend),
    sky: rgb(a.sky, b.sky, blend), ground: rgb(a.ground, b.ground, blend),
    beamIntensity: mix(a.beamIntensity, b.beamIntensity, blend),
    fillIntensity: mix(a.fillIntensity, b.fillIntensity, blend),
    terrainFill: rgb(a.terrainFill, b.terrainFill, blend), terrainBeam: rgb(a.terrainBeam, b.terrainBeam, blend),
    waterBlend: mix(a.waterBlend, b.waterBlend, blend), shadowStrength: mix(a.shadowStrength, b.shadowStrength, blend) };
}

export interface DayNightClock { readonly offset: number; readonly running: boolean }

/** Fixed, named or second-offset times are available only in the inspection view. */
export function chooseDayNight(query: URLSearchParams, inspection: boolean, reference: boolean): DayNightClock | undefined {
  if (query.get('lighting') === 'neutral' && inspection) return undefined;
  if (inspection && query.has('time')) {
    const value = query.get('time')!;
    const index = LIGHT_PHASES.findIndex(phase => phase === value);
    const offset = index >= 0 ? index * PHASE_SECONDS
      : /^\d{1,3}(\.\d{1,3})?$/.test(value) ? Number(value) : NaN;
    if (Number.isFinite(offset) && offset < DAY_LENGTH_SECONDS) return { offset, running: query.get('clock') === 'run' };
  }
  return inspection || reference ? undefined : { offset: 0, running: true };
}
