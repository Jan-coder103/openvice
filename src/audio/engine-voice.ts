/**
 * F076: procedural WebAudio engine voices.
 *
 * The synthesis borrows one idea from physical engine simulators: exhaust
 * pulses repeat at the four-stroke firing frequency (rpm / 60 * cylinders / 2).
 * Owner listening found a clean harmonic stack too keyboard-like, so the
 * player voice now buries detuned/inharmonic partials under intake/exhaust
 * noise, formant resonances, mild waveshaping and cycle jitter. Traffic
 * voices keep one oscillator plus a smaller noise layer to stay cheap.
 * Owner listening round 2: the remaining unpleasant top end is rolled off
 * (lower cutoff, quieter high partials and air noise) and the sub/crank
 * body is lifted with a low shelf instead.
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
  connect(destination: EngineAudioNode | EngineAudioParam): void;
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
  gain: EngineAudioParam;
}

export interface EnginePanner extends EngineAudioNode {
  pan: EngineAudioParam;
}

export interface EngineWaveShaper extends EngineAudioNode {
  curve: Float32Array | null;
  oversample: string;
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
  createWaveShaper(): EngineWaveShaper;
  createStereoPanner?(): EnginePanner;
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
  voiceGain.connect(destination);

  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = profile.filterMinHz;
  filter.Q.value = .55;

  // Exhaust formants keep a body resonance that does not track pitch exactly,
  // unlike a keyboard oscillator whose whole spectrum moves as one note.
  const formants: EngineFilter[] = [];
  if (!simple) {
    let tail: EngineAudioNode = filter;
    for (const [frequency, q] of [[380, 1.15], [720, .9]] as const) {
      const formant = context.createBiquadFilter();
      formant.type = 'peaking';
      formant.frequency.value = frequency * (profile.cylinders === 4 ? 1.12 : 1);
      formant.Q.value = q;
      formant.gain.value = formants.length === 0 ? 3 : 1.5;
      tail.connect(formant);
      formants.push(formant);
      tail = formant;
    }
    tail.connect(voiceGain);
  } else {
    filter.connect(voiceGain);
  }

  // Sub-bass body: a low shelf under the exhaust formants. It lifts the
  // crank/sub partials without raising the overall voice level.
  const lowShelf = context.createBiquadFilter();
  lowShelf.type = 'lowshelf';
  lowShelf.frequency.value = 150;
  lowShelf.gain.value = simple ? 4 : 7;
  // Re-route the filter/formant tail through the shelf into the voice gain.
  (formants.at(-1) ?? filter).disconnect();
  (formants.at(-1) ?? filter).connect(lowShelf);
  lowShelf.connect(voiceGain);

  const driveGain = context.createGain();
  driveGain.gain.value = .8;
  let shaper: EngineWaveShaper | null = null;
  if (!simple) {
    shaper = context.createWaveShaper();
    const curve = new Float32Array(257);
    for (let i = 0; i < curve.length; i++) {
      const x = i / (curve.length - 1) * 2 - 1;
      curve[i] = Math.tanh(2.4 * x) / Math.tanh(2.4);
    }
    shaper.curve = curve;
    shaper.oversample = '2x';
    driveGain.connect(shaper);
    shaper.connect(filter);
  } else {
    driveGain.connect(filter);
  }

  interface Partial {
    readonly oscillator: EngineOscillator;
    readonly gain: EngineGain;
    readonly ratio: number;
    readonly idleLevel: number;
    readonly loadLevel: number;
    readonly glide: number;
  }
  const oscillators: EngineOscillator[] = [];
  const gains: EngineGain[] = [driveGain];
  const partials: Partial[] = [];
  const addPartial = (
    type: string, ratio: number, idleLevel: number, loadLevel: number, glide: number,
  ): Partial => {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = firingFrequencyHz(profile, profile.idleRpm) * ratio;
    const gain = context.createGain();
    gain.gain.value = idleLevel;
    oscillator.connect(gain);
    gain.connect(driveGain);
    oscillator.start(now);
    oscillators.push(oscillator);
    gains.push(gain);
    const partial = { oscillator, gain, ratio, idleLevel, loadLevel, glide };
    partials.push(partial);
    return partial;
  };

  const fundamental = addPartial('sawtooth', 1, simple ? .48 : .3, simple ? .58 : .42, .09)
    .oscillator;
  if (!simple) {
    // Crank/sub body, a slightly detuned twin for beating, and an inharmonic
    // partial: together they smear the exact harmonic ladder of a synth note.
    addPartial('triangle', .5, .62, .55, .11);
    addPartial('sawtooth', 1.004, .09, .15, .1);
    addPartial('square', 2.76, .012, .045, .07);
  }

  // Intake/exhaust air is now a first-class layer for every voice, not a
  // garnish. It also feeds the waveshaper so load adds roughness, not just
  // brightness.
  if (options.noise && !options.noise.buffer) options.noise.buffer = createNoiseBuffer(context);
  const noiseSource = context.createBufferSource();
  noiseSource.buffer = options.noise?.buffer ?? createNoiseBuffer(context);
  noiseSource.loop = true;
  const noiseFilter = context.createBiquadFilter();
  noiseFilter.type = 'bandpass';
  noiseFilter.frequency.value = 420;
  noiseFilter.Q.value = .55;
  const noiseGain = context.createGain();
  noiseGain.gain.value = 0;
  noiseSource.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(voiceGain);
  if (!simple) noiseGain.connect(driveGain);
  noiseSource.start(now);
  gains.push(noiseGain);

  // Slow, unrelated cycle jitter in pitch and level. Real firing is never
  // metronomic; these two LFOs break the steady keyboard-note impression.
  const jitterOscillators: EngineOscillator[] = [];
  let pitchJitterDepth: EngineGain | null = null;
  let levelJitterDepth: EngineGain | null = null;
  if (!simple) {
    const pitchJitter = context.createOscillator();
    pitchJitter.type = 'sine';
    pitchJitter.frequency.value = 11.3;
    pitchJitterDepth = context.createGain();
    pitchJitterDepth.gain.value = 0;
    pitchJitter.connect(pitchJitterDepth);
    pitchJitterDepth.connect(fundamental.frequency);
    pitchJitter.start(now);
    const levelJitter = context.createOscillator();
    levelJitter.type = 'triangle';
    levelJitter.frequency.value = 13.7;
    levelJitterDepth = context.createGain();
    levelJitterDepth.gain.value = 0;
    levelJitter.connect(levelJitterDepth);
    levelJitterDepth.connect(voiceGain.gain);
    levelJitter.start(now);
    jitterOscillators.push(pitchJitter, levelJitter);
    gains.push(pitchJitterDepth, levelJitterDepth);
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
    band.frequency.value = 420 + strength * 320;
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
    thumpGain.gain.setValueAtTime(.42 * strength, at);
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
      for (const partial of partials) {
        // Longer glides than a note change: revs sweep, they do not step.
        partial.oscillator.frequency.setTargetAtTime(
          firing * partial.ratio, time, partial.glide);
        partial.gain.gain.setTargetAtTime(
          partial.idleLevel + (partial.loadLevel - partial.idleLevel) * clampedLoad,
          time, .08);
      }
      // Round 2: keep the top end rolled off even at full load.
      const cutoff = (profile.filterMinHz + (profile.filterMaxHz - profile.filterMinHz)
        * (.12 + .88 * Math.pow(clampedLoad, 1.3))) * .58;
      filter.frequency.setTargetAtTime(cutoff, time, .09);
      formants.forEach((formant, index) => {
        const base = index === 0 ? 380 : 720;
        formant.frequency.setTargetAtTime(
          base * (profile.cylinders === 4 ? 1.12 : 1) * (1 + clampedLoad * .08), time, .12);
        formant.gain.setTargetAtTime((index === 0 ? 3 : 1) + clampedLoad * (index === 0 ? 4 : 2), time, .12);
      });
      driveGain.gain.setTargetAtTime(.72 + clampedLoad * .65, time, .08);
      noiseFilter.frequency.setTargetAtTime(clamp(firing * 1.9, 200, 1150), time, .09);
      noiseGain.gain.setTargetAtTime(
        simple ? .018 + .05 * clampedLoad : .03 + .11 * clampedLoad, time, .08);
      pitchJitterDepth?.gain.setTargetAtTime(firing * (.004 + .008 * clampedLoad), time, .1);
      levelJitterDepth?.gain.setTargetAtTime(.006 + .02 * clampedLoad, time, .1);
      const idleLevel = .34;
      const target = clamp(level, 0, 1) * profile.gain
        * (idleLevel + (1 - idleLevel) * clampedLoad);
      voiceGain.gain.setTargetAtTime(target, time, .09);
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
        for (const oscillator of jitterOscillators) oscillator.disconnect();
        noiseSource.disconnect();
        noiseFilter.disconnect();
        noiseGain.disconnect();
        shaper?.disconnect();
        for (const formant of formants) formant.disconnect();
        lowShelf.disconnect();
        filter.disconnect();
        voiceGain.disconnect();
      };
      // The fundamental ending releases the whole voice graph after the fade.
      fundamental.onended = release;
      for (const oscillator of oscillators) {
        if (oscillator !== fundamental) oscillator.onended = () => oscillator.disconnect();
        try { oscillator.stop(end); } catch { release(); }
      }
      for (const oscillator of jitterOscillators) {
        try { oscillator.stop(end); } catch { /* released with the voice */ }
      }
      try { noiseSource.stop(end); } catch { /* released with the voice */ }
    },
  };
}
