/**
 * Procedural crash and prop-knockdown sounds.
 *
 * Strength follows the physics impact speed; material chooses the noise
 * band, decay and resonant partials. A short global gate keeps a multi-body
 * pile-up from stacking the same crash several times in one step.
 */
import { createNoiseBuffer } from './engine-voice.ts';
import type {
  EngineAudioContext, EngineAudioNode, NoiseBufferHolder,
} from './engine-voice.ts';

export type ImpactMaterial = 'vehicle' | 'metal' | 'wood' | 'plastic' | 'structure';

export interface ImpactEvent {
  /** Physics impact speed in m/s. */
  readonly speed: number;
  readonly material: ImpactMaterial;
  /** Distance to the listener in metres. */
  readonly distance: number;
  /** Stereo position, -1 (left) to 1 (right). */
  readonly pan: number;
}

export const IMPACT_RANGE_METRES = 60;
export const IMPACT_MIN_SPEED = 1.4;

const clamp = (value: number, low: number, high: number): number =>
  Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low;

/** Normalized crash strength, 0 below audibility and 1 for a hard hit. */
export function impactStrength(speed: number): number {
  if (!Number.isFinite(speed) || speed < IMPACT_MIN_SPEED) return 0;
  return clamp((speed - IMPACT_MIN_SPEED) / 9.5, .08, 1);
}

export function impactDistanceGain(distance: number): number {
  if (!Number.isFinite(distance) || distance >= IMPACT_RANGE_METRES) return 0;
  return Math.pow(clamp(1 - Math.max(0, distance) / IMPACT_RANGE_METRES, 0, 1), 1.45);
}

/** Material voice for an interactive prop definition id. */
export function propImpactMaterial(definitionId: string): ImpactMaterial {
  if (definitionId === 'rail-fence') return 'wood';
  if (definitionId.endsWith('-bin')) return 'plastic';
  return 'metal';
}

interface MaterialVoice {
  readonly bandHz: number;
  readonly lowpassHz: number;
  readonly decaySeconds: number;
  readonly thumpHz: number;
  readonly partialHz: readonly number[];
  readonly partialGain: number;
}

const MATERIALS: Readonly<Record<ImpactMaterial, MaterialVoice>> = {
  vehicle: { bandHz: 520, lowpassHz: 1500, decaySeconds: .34, thumpHz: 58,
    partialHz: [173, 311, 587], partialGain: .16 },
  metal: { bandHz: 760, lowpassHz: 2100, decaySeconds: .42, thumpHz: 72,
    partialHz: [421, 743, 1187], partialGain: .2 },
  wood: { bandHz: 340, lowpassHz: 900, decaySeconds: .22, thumpHz: 82,
    partialHz: [139, 223], partialGain: .12 },
  plastic: { bandHz: 430, lowpassHz: 1100, decaySeconds: .26, thumpHz: 66,
    partialHz: [211, 349], partialGain: .1 },
  structure: { bandHz: 300, lowpassHz: 850, decaySeconds: .38, thumpHz: 48,
    partialHz: [97, 163], partialGain: .1 },
};

export interface ImpactGate {
  /** True when this impact should sound; stronger hits may replace a weak one. */
  accept(nowSeconds: number, strength: number): boolean;
  reset(): void;
}

export function createImpactGate(minGapSeconds = .14): ImpactGate {
  let lastAt = -Infinity;
  let lastStrength = 0;
  return {
    accept(nowSeconds, strength) {
      if (!Number.isFinite(nowSeconds) || strength <= 0) return false;
      if (nowSeconds - lastAt < minGapSeconds && strength <= lastStrength + .18) return false;
      lastAt = nowSeconds;
      lastStrength = strength;
      return true;
    },
    reset() {
      lastAt = -Infinity;
      lastStrength = 0;
    },
  };
}

/** One filtered-noise crash plus thump and material partials. */
export function playImpact(
  context: EngineAudioContext,
  destination: EngineAudioNode,
  event: ImpactEvent,
  options: { readonly noise?: NoiseBufferHolder; readonly random?: (() => number) | undefined } = {},
): boolean {
  const strength = impactStrength(event.speed);
  const level = (.16 + .62 * strength) * impactDistanceGain(event.distance);
  if (strength <= 0 || level <= .004) return false;
  const voice = MATERIALS[event.material];
  const random = options.random ?? Math.random;
  const variation = .92 + clamp(random(), 0, 1) * .16;
  const at = context.currentTime;
  const decay = voice.decaySeconds * (.75 + .45 * strength);

  const gain = context.createGain();
  gain.gain.value = 1;
  let tail: EngineAudioNode = gain;
  const panner = context.createStereoPanner?.();
  if (panner) {
    panner.pan.value = clamp(event.pan, -1, 1);
    gain.connect(panner);
    tail = panner;
  }
  tail.connect(destination);

  if (options.noise && !options.noise.buffer) options.noise.buffer = createNoiseBuffer(context);
  const noise = context.createBufferSource();
  noise.buffer = options.noise?.buffer ?? createNoiseBuffer(context);
  noise.loop = true;
  const band = context.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = voice.bandHz * variation * (1 + strength * .25);
  band.Q.value = .65;
  const dull = context.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = voice.lowpassHz;
  dull.Q.value = .45;
  const noiseGain = context.createGain();
  noiseGain.gain.setValueAtTime(0, at);
  noiseGain.gain.linearRampToValueAtTime(level, at + .008);
  noiseGain.gain.linearRampToValueAtTime(level * .32, at + decay * .38);
  noiseGain.gain.linearRampToValueAtTime(0, at + decay);
  noise.connect(band);
  band.connect(dull);
  dull.connect(noiseGain);
  noiseGain.connect(gain);
  noise.onended = () => {
    noise.disconnect(); band.disconnect(); dull.disconnect(); noiseGain.disconnect();
  };
  noise.start(at);
  noise.stop(at + decay + .03);

  const thump = context.createOscillator();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(voice.thumpHz * variation, at);
  thump.frequency.linearRampToValueAtTime(voice.thumpHz * .55, at + decay * .8);
  const thumpGain = context.createGain();
  thumpGain.gain.setValueAtTime(level * .9, at);
  thumpGain.gain.linearRampToValueAtTime(0, at + decay * .85);
  thump.connect(thumpGain);
  thumpGain.connect(gain);
  thump.onended = () => { thump.disconnect(); thumpGain.disconnect(); };
  thump.start(at);
  thump.stop(at + decay);

  // Inharmonic partials read as bent metal, hollow plastic or split wood
  // depending on the material table; all stay well under the noise crash.
  voice.partialHz.forEach((frequency, index) => {
    const partial = context.createOscillator();
    partial.type = index === 0 ? 'triangle' : 'sine';
    partial.frequency.value = frequency * variation;
    const partialGain = context.createGain();
    const partialLevel = level * voice.partialGain * strength / (index + 1);
    partialGain.gain.setValueAtTime(partialLevel, at);
    partialGain.gain.linearRampToValueAtTime(0, at + decay * (1.15 - index * .18));
    partial.connect(partialGain);
    partialGain.connect(gain);
    partial.onended = () => { partial.disconnect(); partialGain.disconnect(); };
    partial.start(at);
    partial.stop(at + decay * 1.2);
  });

  // Release the shared output chain after the longest partial.
  const cleanup = context.createOscillator();
  cleanup.frequency.value = 1;
  const cleanupGain = context.createGain();
  cleanupGain.gain.value = 0;
  cleanup.connect(cleanupGain);
  cleanupGain.connect(destination);
  cleanup.onended = () => {
    cleanup.disconnect(); cleanupGain.disconnect(); gain.disconnect(); panner?.disconnect();
  };
  cleanup.start(at);
  cleanup.stop(at + decay * 1.25 + .03);
  return true;
}

/**
 * F114 procedural bullet impact: a short dull tick where the shot lands.
 * Replaces the recorded bullet-impact files, which the owner removed;
 * distance falloff reuses the crash-impact curve.
 */
export function playBulletImpact(
  context: EngineAudioContext,
  destination: EngineAudioNode,
  event: { readonly distance: number; readonly pan: number },
  options: { readonly noise?: NoiseBufferHolder; readonly random?: (() => number) | undefined } = {},
): boolean {
  return playImpact(context, destination,
    { speed: 5.2, material: 'structure', distance: event.distance, pan: event.pan }, options);
}
