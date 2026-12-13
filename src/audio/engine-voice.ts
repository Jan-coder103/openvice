/**
 * F076: procedural WebAudio engine voices.
 *
 * The synthesis borrows one idea from physical engine simulators: exhaust
 * pulses repeat at the four-stroke firing frequency (rpm / 60 * cylinders / 2).
 * A few oscillators at firing-frequency harmonics plus filtered noise give a
 * load-dependent engine tone without samples or a full engine simulation.
 * The player voice uses three oscillators and a noise layer; traffic voices
 * use a single oscillator and one filter to stay cheap.
 */
import { firingFrequencyHz } from './engine-model.ts';
import type { EngineProfile } from './engine-model.ts';

export interface EngineAudioParam {
  value: number;
  setTargetAtTime(value: number, startTime: number, timeConstant: number): void;
  setValueAtTime(value: number, startTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
  cancelScheduledValues(startTime: number): void;
}

export interface EngineAudioNode {
  connect(destination: EngineAudioNode): void;
  disconnect(): void;
}

export interface EngineOscillator extends EngineAudioNode {
  type: string;
  frequency: EngineAudioParam;
  onended: (() => void) | null;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface EngineGain extends EngineAudioNode {
  gain: EngineAudioParam;
}

export interface EngineFilter extends EngineAudioNode {
  type: string;
  frequency: EngineAudioParam;
  Q: EngineAudioParam;
}

export interface EngineBufferSource extends EngineAudioNode {
  buffer: unknown;
  loop: boolean;
  onended: (() => void) | null;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface EngineAudioContext {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: EngineAudioNode;
  createOscillator(): EngineOscillator;
  createGain(): EngineGain;
  createBiquadFilter(): EngineFilter;
  createBuffer(channels: number, length: number, sampleRate: number): unknown;
  createBufferSource(): EngineBufferSource;
  resume?(): Promise<void>;
  suspend?(): Promise<void>;
  close?(): Promise<void>;
}

export interface NoiseBufferHolder { buffer: unknown }

export function createNoiseBuffer(context: EngineAudioContext): unknown {
  const length = Math.max(1, Math.floor(context.sampleRate));
  const buffer = context.createBuffer(1, length, context.sampleRate) as {
    getChannelData(channel: number): Float32Array;
  };
  const data = buffer.getChannelData(0);
  // Deterministic pseudo-noise; no asset and no Math.random in the hot path.
  let seed = 22222;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    data[i] = (seed / 0x40000000) - 1;
  }
  return buffer;
}

const clamp = (value: number, low: number, high: number): number =>
  Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low;

export interface EngineVoice {
  readonly profile: EngineProfile;
  /** Update pitch/level. Callers throttle this to roughly 20-30 Hz. */
  update(rpm: number, load: number, level: number): void;
  /** Exhaust pop/bang burst (player voice only; no-op for traffic). */
  pop(strength: number): void;
  /** Fade out and release all nodes. */
  stop(): void;
}

export function createEngineVoice(
  context: EngineAudioContext,
  destination: EngineAudioNode,
  profile: EngineProfile,
  options: { readonly simple?: boolean; readonly noise?: NoiseBufferHolder } = {},
): EngineVoice {
  const simple = options.simple === true;
  const now = context.currentTime;
  const voiceGain = context.createGain();
  voiceGain.gain.value = 0;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = profile.filterMinHz;
  filter.Q.value = .7;
  filter.connect(voiceGain);
  voiceGain.connect(destination);

  const oscillators: EngineOscillator[] = [];
  const gains: EngineGain[] = [];
  const addOscillator = (type: string, ratio: number, level: number): EngineOscillator => {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = firingFrequencyHz(profile, profile.idleRpm) * ratio;
    const gain = context.createGain();
    gain.gain.value = level;
    oscillator.connect(gain);
    gain.connect(filter);
    oscillator.start(now);
    oscillators.push(oscillator);
    gains.push(gain);
    return oscillator;
  };

  const fundamental = addOscillator('sawtooth', 1, simple ? .8 : .55);
  const crank = simple ? null : addOscillator('triangle', .5, .5);
  const harmonic = simple ? null : addOscillator('square', 2, .16);

  let noiseSource: EngineBufferSource | null = null;
  let noiseGain: EngineGain | null = null;
  let noiseFilter: EngineFilter | null = null;
  if (!simple) {
    if (options.noise && !options.noise.buffer) options.noise.buffer = createNoiseBuffer(context);
    noiseSource = context.createBufferSource();
    noiseSource.buffer = options.noise?.buffer ?? createNoiseBuffer(context);
    noiseSource.loop = true;
    noiseFilter = context.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 700;
    noiseFilter.Q.value = .8;
    noiseGain = context.createGain();
    noiseGain.gain.value = 0;
    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(filter);
    noiseSource.start(now);
  }

  let stopped = false;
  let activePops = 0;

  const popBurst = (at: number, strength: number): void => {
    if (activePops >= 6) return;
    activePops += 1;
    const source = context.createBufferSource();
    source.buffer = options.noise?.buffer ?? createNoiseBuffer(context);
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 750 + strength * 650;
    band.Q.value = 1.1;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(.5 * strength, at + .006);
    gain.gain.linearRampToValueAtTime(0, at + .09 + strength * .05);
    source.connect(band);
    band.connect(gain);
    gain.connect(destination);
    source.onended = () => {
      activePops -= 1;
      source.disconnect(); band.disconnect(); gain.disconnect();
    };
    source.start(at);
    source.stop(at + .16);
    // Low thump under the crackle.
    const thump = context.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(95, at);
    thump.frequency.linearRampToValueAtTime(48, at + .12);
    const thumpGain = context.createGain();
    thumpGain.gain.setValueAtTime(.34 * strength, at);
    thumpGain.gain.linearRampToValueAtTime(0, at + .14);
    thump.connect(thumpGain);
    thumpGain.connect(destination);
    thump.onended = () => { thump.disconnect(); thumpGain.disconnect(); };
    thump.start(at);
    thump.stop(at + .16);
  };

  return {
    profile,
    update(rpm, load, level) {
      if (stopped) return;
      const time = context.currentTime;
      const firing = firingFrequencyHz(profile, clamp(rpm, profile.idleRpm * .8, profile.redlineRpm));
      const clampedLoad = clamp(load, 0, 1);
      fundamental.frequency.setTargetAtTime(firing, time, .045);
      crank?.frequency.setTargetAtTime(firing * .5, time, .045);
      harmonic?.frequency.setTargetAtTime(firing * 2, time, .045);
      const cutoff = profile.filterMinHz
        + (profile.filterMaxHz - profile.filterMinHz) * (.25 + .75 * clampedLoad);
      filter.frequency.setTargetAtTime(cutoff, time, .06);
      if (noiseFilter && noiseGain) {
        noiseFilter.frequency.setTargetAtTime(clamp(firing * 5, 350, 3800), time, .06);
        noiseGain.gain.setTargetAtTime(.02 + .1 * clampedLoad, time, .06);
      }
      const idleLevel = .38;
      const target = clamp(level, 0, 1) * profile.gain * (idleLevel + (1 - idleLevel) * clampedLoad);
      voiceGain.gain.setTargetAtTime(target, time, .07);
    },
    pop(strength) {
      if (stopped || simple || !profile.pops) return;
      const clamped = clamp(strength, .2, 1);
      const bursts = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < bursts; i++) {
        popBurst(context.currentTime + i * (.055 + Math.random() * .07), clamped * (1 - i * .16));
      }
    },
    stop() {
      if (stopped) return;
      stopped = true;
      const time = context.currentTime;
      voiceGain.gain.cancelScheduledValues(time);
      voiceGain.gain.setTargetAtTime(0, time, .05);
      const end = time + .3;
      let released = false;
      const release = (): void => {
        if (released) return;
        released = true;
        for (const oscillator of oscillators) oscillator.disconnect();
        for (const gain of gains) gain.disconnect();
        noiseSource?.disconnect();
        noiseFilter?.disconnect();
        noiseGain?.disconnect();
        filter.disconnect();
        voiceGain.disconnect();
      };
      // The fundamental ending releases the whole voice graph after the fade.
      fundamental.onended = release;
      for (const oscillator of oscillators) {
        if (oscillator !== fundamental) oscillator.onended = () => oscillator.disconnect();
        try { oscillator.stop(end); } catch { release(); }
      }
      if (noiseSource) {
        try { noiseSource.stop(end); } catch { /* released with the voice */ }
      }
    },
  };
}
