/**
 * Procedural tire squeal plus road/wind rush for the driven road vehicle.
 *
 * Squeal follows lateral slip, hard braking and cornering load with
 * hysteresis so it does not chatter at a threshold. Levels are capped low:
 * this layer should read as feedback under the engine, not as an alarm.
 */
import { createNoiseBuffer } from './engine-voice.ts';
import type {
  EngineAudioContext, EngineAudioNode, EngineGain, EngineOscillator, NoiseBufferHolder,
} from './engine-voice.ts';

export type TireSurface = 'asphalt' | 'concrete' | 'grass' | 'dirt' | 'sand' | 'wood' | 'water';

export interface TireInput {
  /** Signed forward speed in m/s. */
  readonly forwardSpeed: number;
  /** Signed lateral (side-slip) speed in m/s. */
  readonly lateralSpeed: number;
  readonly yawRate: number;
  readonly steer: number;
  readonly brake: number;
  readonly throttle: number;
  readonly surface: TireSurface;
}

export interface TireLevels {
  readonly squeal: number;
  readonly road: number;
  readonly wind: number;
  readonly slip: number;
}

const clamp = (value: number, low: number, high: number): number =>
  Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low;

const SURFACE = {
  asphalt: { squeal: 1, road: 1, bandHz: 320 },
  concrete: { squeal: .92, road: .92, bandHz: 300 },
  wood: { squeal: .35, road: .8, bandHz: 240 },
  dirt: { squeal: 0, road: .62, bandHz: 190 },
  grass: { squeal: 0, road: .48, bandHz: 160 },
  sand: { squeal: 0, road: .42, bandHz: 145 },
  water: { squeal: 0, road: .25, bandHz: 180 },
} as const;

/** Normalized tire slip from side-slip, braking and cornering load. */
export function tireSlip(input: TireInput): number {
  const speed = Math.abs(input.forwardSpeed);
  if (speed < 3) return 0;
  const lateral = clamp(Math.abs(input.lateralSpeed) / (speed + 2.5), 0, 1);
  const braking = clamp(input.brake, 0, 1) ** 1.5 * clamp((speed - 7) / 17, 0, 1);
  const cornering = clamp(Math.abs(input.yawRate) * speed / 26, 0, 1)
    * clamp(Math.abs(input.steer), 0, 1);
  const wheelspin = clamp(input.throttle, 0, 1) * clamp((speed - 2) / 5, 0, 1)
    * clamp(Math.abs(input.lateralSpeed) / 3.5, 0, 1);
  return clamp(Math.max(lateral * 1.35, braking * .82, cornering * .78, wheelspin * .7), 0, 1);
}

export interface TireLevelTracker {
  update(input: TireInput | null): TireLevels;
  reset(): void;
}

const SILENT: TireLevels = { squeal: 0, road: 0, wind: 0, slip: 0 };

export function createTireLevelTracker(): TireLevelTracker {
  let squealing = false;
  return {
    update(input) {
      if (!input) {
        squealing = false;
        return SILENT;
      }
      const speed = Math.abs(input.forwardSpeed);
      const surface = SURFACE[input.surface];
      const slip = tireSlip(input);
      // Hysteresis: start clearly slipping, stop only once grip is back.
      if (!squealing && slip >= .36) squealing = true;
      else if (squealing && slip <= .24) squealing = false;
      const squeal = squealing
        ? clamp((slip - .2) / .55, 0, 1) * surface.squeal
        : 0;
      const road = clamp(speed / 30, 0, 1) ** 1.25 * surface.road;
      const wind = clamp((speed - 7) / 27, 0, 1) ** 1.5;
      return { squeal, road, wind, slip };
    },
    reset() {
      squealing = false;
    },
  };
}

export interface TireVoice {
  update(input: TireInput, levels: TireLevels): void;
  stop(): void;
}

export function createTireVoice(
  context: EngineAudioContext,
  destination: EngineAudioNode,
  options: { readonly noise?: NoiseBufferHolder } = {},
): TireVoice {
  const now = context.currentTime;
  if (options.noise && !options.noise.buffer) options.noise.buffer = createNoiseBuffer(context);
  const buffer = options.noise?.buffer ?? createNoiseBuffer(context);

  const makeNoise = (type: string, frequency: number, q: number) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    source.start(now);
    return { source, filter, gain };
  };

  const road = makeNoise('bandpass', 320, .55);
  const wind = makeNoise('lowpass', 620, .4);
  const squealNoise = makeNoise('bandpass', 1150, 7);

  const squealTone: EngineOscillator = context.createOscillator();
  squealTone.type = 'triangle';
  squealTone.frequency.value = 860;
  const squealToneGain: EngineGain = context.createGain();
  squealToneGain.gain.value = 0;
  const squealDull = context.createBiquadFilter();
  squealDull.type = 'lowpass';
  squealDull.frequency.value = 1700;
  squealDull.Q.value = .5;
  squealTone.connect(squealToneGain);
  squealToneGain.connect(squealDull);
  squealDull.connect(destination);
  squealTone.start(now);

  let stopped = false;
  return {
    update(input, levels) {
      if (stopped) return;
      const time = context.currentTime;
      const speed = Math.abs(input.forwardSpeed);
      const surface = SURFACE[input.surface];
      road.filter.frequency.setTargetAtTime(
        surface.bandHz + speed * 11, time, .12);
      road.gain.gain.setTargetAtTime(levels.road * .075, time, .12);
      wind.filter.frequency.setTargetAtTime(520 + speed * 24, time, .15);
      wind.gain.gain.setTargetAtTime(levels.wind * .055, time, .15);
      const squealHz = 760 + levels.slip * 520;
      squealTone.frequency.setTargetAtTime(squealHz, time, .05);
      squealToneGain.gain.setTargetAtTime(levels.squeal * .045, time, .045);
      squealNoise.filter.frequency.setTargetAtTime(squealHz * 1.35, time, .05);
      squealNoise.gain.gain.setTargetAtTime(levels.squeal * .075, time, .045);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      const time = context.currentTime;
      for (const layer of [road, wind, squealNoise]) {
        layer.gain.gain.cancelScheduledValues(time);
        layer.gain.gain.setTargetAtTime(0, time, .04);
      }
      squealToneGain.gain.cancelScheduledValues(time);
      squealToneGain.gain.setTargetAtTime(0, time, .04);
      const end = time + .18;
      let released = false;
      const release = (): void => {
        if (released) return;
        released = true;
        for (const layer of [road, wind, squealNoise]) {
          layer.source.disconnect(); layer.filter.disconnect(); layer.gain.disconnect();
        }
        squealTone.disconnect(); squealToneGain.disconnect(); squealDull.disconnect();
      };
      squealTone.onended = release;
      for (const layer of [road, wind, squealNoise]) {
        layer.source.onended = () => layer.source.disconnect();
        try { layer.source.stop(end); } catch { release(); }
      }
      try { squealTone.stop(end); } catch { release(); }
    },
  };
}
