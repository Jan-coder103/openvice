/**
 * Procedural boat and aircraft engine voices.
 *
 * The boat is a low, slow-chugging motor under hull water noise; the plane
 * is a faster propeller pulse under wind; the helicopter shares the voice
 * with a rotor-rate chop. Only the player's craft sounds, so one voice is
 * enough and levels stay conservative under P-013.
 */
import { createNoiseBuffer } from './engine-voice.ts';
import type {
  EngineAudioContext, EngineAudioNode, EngineGain, EngineOscillator, NoiseBufferHolder,
} from './engine-voice.ts';

export type CraftKind = 'boat' | 'jet-ski' | 'plane' | 'helicopter';

export interface CraftInput {
  readonly kind: CraftKind;
  /** Signed forward speed in m/s. */
  readonly speed: number;
  /** Throttle, -1 (reverse/descend bias) to 1 (full). */
  readonly throttle: number;
  readonly verticalSpeed?: number;
  readonly grounded?: boolean;
}

export interface CraftLevels {
  /** Fundamental pulse frequency in Hz. */
  readonly pulseHz: number;
  readonly engine: number;
  readonly water: number;
  readonly wind: number;
}

const clamp = (value: number, low: number, high: number): number =>
  Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low;

const PROFILES = {
  boat: { idleHz: 34, maxHz: 82, engine: .5, water: .16, wind: .025, speedScale: 11 },
  'jet-ski': { idleHz: 52, maxHz: 138, engine: .46, water: .22, wind: .05, speedScale: 19 },
  plane: { idleHz: 46, maxHz: 118, engine: .42, water: 0, wind: .11, speedScale: 34 },
  helicopter: { idleHz: 28, maxHz: 64, engine: .46, water: 0, wind: .07, speedScale: 16 },
} as const;

/** Existing load signal shared by legacy synthesis and supplied sample playback. */
export function craftEngineLoad(input: CraftInput): number {
  const profile = PROFILES[input.kind];
  const throttle = clamp(input.throttle, -1, 1);
  return clamp(.22 + Math.abs(throttle) * .78
    + Math.abs(input.speed) / profile.speedScale * .28
    + Math.abs(input.verticalSpeed ?? 0) / 18, 0, 1);
}

export function craftLevels(input: CraftInput): CraftLevels {
  const profile = PROFILES[input.kind];
  const load = craftEngineLoad(input);
  const pulseHz = profile.idleHz + (profile.maxHz - profile.idleHz) * load;
  const speedRatio = clamp(Math.abs(input.speed) / profile.speedScale, 0, 1);
  return {
    pulseHz,
    engine: profile.engine * (.38 + .62 * load),
    water: profile.water * speedRatio ** 1.2,
    wind: profile.wind * speedRatio ** 1.4,
  };
}

export interface CraftVoice {
  readonly kind: CraftKind;
  update(input: CraftInput, levels: CraftLevels): void;
  stop(): void;
}

export function createCraftVoice(
  context: EngineAudioContext,
  destination: EngineAudioNode,
  kind: CraftKind,
  options: { readonly noise?: NoiseBufferHolder; readonly environmentOnly?: boolean } = {},
): CraftVoice {
  const now = context.currentTime;
  const profile = PROFILES[kind];
  if (options.noise && !options.noise.buffer) options.noise.buffer = createNoiseBuffer(context);
  const buffer = options.noise?.buffer ?? createNoiseBuffer(context);

  const voiceGain = context.createGain();
  voiceGain.gain.value = 0;
  voiceGain.connect(destination);

  const dull = context.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = kind === 'boat' ? 520 : kind === 'jet-ski' ? 980 : 760;
  dull.Q.value = .55;
  dull.connect(voiceGain);

  const oscillators: EngineOscillator[] = [];
  const gains: EngineGain[] = [voiceGain];
  const addOscillator = (type: string, ratio: number, level: number) => {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = profile.idleHz * ratio;
    const gain = context.createGain();
    gain.gain.value = level;
    oscillator.connect(gain);
    gain.connect(dull);
    oscillator.start(now);
    oscillators.push(oscillator);
    gains.push(gain);
    return { oscillator, gain, ratio };
  };
  // F095 retains the legacy engine behind an explicit route, with only
  // hull/wind layers active alongside the supplied player sample engine.
  const parts = options.environmentOnly ? [] : [
    addOscillator(kind === 'boat' ? 'triangle' : 'sawtooth', 1, kind === 'jet-ski' ? .5 : .62),
    addOscillator('sine', .5, .5),
    addOscillator('square', kind === 'helicopter' ? 3.02 : 2.03, .07),
  ];

  // Rotor/propeller chop: an amplitude LFO on the engine bus.
  let chopDepth: EngineGain | null = null;
  if (!options.environmentOnly && kind !== 'boat' && kind !== 'jet-ski') {
    const chop = context.createOscillator();
    chop.type = 'sine';
    chop.frequency.value = kind === 'helicopter' ? 11 : 23;
    chopDepth = context.createGain();
    chopDepth.gain.value = .05;
    chop.connect(chopDepth);
    chopDepth.connect(voiceGain.gain);
    chop.start(now);
    oscillators.push(chop);
    gains.push(chopDepth);
  }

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
  const water = makeNoise('bandpass', 380, .5);
  const wind = makeNoise('lowpass', 640, .4);

  // Short starter crank/sputter when the voice is created on boarding.
  if (!options.environmentOnly) {
    const starter = context.createOscillator();
    starter.type = 'sawtooth';
    starter.frequency.setValueAtTime(profile.idleHz * .45, now);
    starter.frequency.linearRampToValueAtTime(profile.idleHz * 1.15, now + .42);
    starter.frequency.linearRampToValueAtTime(profile.idleHz, now + .58);
    const starterGain = context.createGain();
    starterGain.gain.setValueAtTime(0, now);
    starterGain.gain.linearRampToValueAtTime(.16, now + .06);
    starterGain.gain.linearRampToValueAtTime(0, now + .62);
    starter.connect(starterGain);
    starterGain.connect(dull);
    starter.onended = () => { starter.disconnect(); starterGain.disconnect(); };
    starter.start(now);
    starter.stop(now + .66);
  }

  let stopped = false;
  return {
    kind,
    update(input, levels) {
      if (stopped) return;
      const time = context.currentTime;
      for (const part of parts) {
        part.oscillator.frequency.setTargetAtTime(levels.pulseHz * part.ratio, time, .09);
      }
      dull.frequency.setTargetAtTime(
        (kind === 'boat' ? 460 : kind === 'jet-ski' ? 820 : 680) + levels.pulseHz * 3.2, time, .12);
      voiceGain.gain.setTargetAtTime(options.environmentOnly ? 0 : levels.engine * .34, time, .1);
      chopDepth?.gain.setTargetAtTime(levels.engine * .035, time, .12);
      water.filter.frequency.setTargetAtTime(300 + Math.abs(input.speed) * 36, time, .14);
      water.gain.gain.setTargetAtTime(levels.water * .5, time, .14);
      wind.filter.frequency.setTargetAtTime(560 + Math.abs(input.speed) * 22, time, .15);
      wind.gain.gain.setTargetAtTime(levels.wind * .55, time, .15);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      const time = context.currentTime;
      voiceGain.gain.cancelScheduledValues(time);
      voiceGain.gain.setTargetAtTime(0, time, .05);
      for (const layer of [water, wind]) {
        layer.gain.gain.cancelScheduledValues(time);
        layer.gain.gain.setTargetAtTime(0, time, .05);
      }
      const end = time + .22;
      let released = false;
      const release = (): void => {
        if (released) return;
        released = true;
        for (const oscillator of oscillators) oscillator.disconnect();
        for (const gain of gains) gain.disconnect();
        for (const layer of [water, wind]) {
          layer.source.disconnect(); layer.filter.disconnect(); layer.gain.disconnect();
        }
        dull.disconnect();
      };
      water.source.onended = release;
      for (const oscillator of oscillators) {
        oscillator.onended = () => oscillator.disconnect();
        try { oscillator.stop(end); } catch { release(); }
      }
      for (const layer of [water, wind]) {
        if (layer !== water) layer.source.onended = () => layer.source.disconnect();
        try { layer.source.stop(end); } catch { release(); }
      }
    },
  };
}
