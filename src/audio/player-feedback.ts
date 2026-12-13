/**
 * Procedural player feedback: water entry, swim strokes, landing and hurt.
 *
 * A pure tracker turns locomotion/height samples into sparse events; the
 * synth is filtered noise plus a dull thump, deliberately without a voice
 * scream so repeated hits stay bearable. UI confirmations are intentionally
 * not part of this pass.
 */
import { createNoiseBuffer } from './engine-voice.ts';
import type {
  EngineAudioContext, EngineAudioNode, NoiseBufferHolder,
} from './engine-voice.ts';

export type PlayerFeedbackKind = 'splash' | 'swim' | 'land' | 'hurt';
export type PlayerLocomotion = 'walking' | 'swimming' | 'seated';

export interface PlayerFeedbackInput {
  readonly locomotion: PlayerLocomotion;
  readonly moving: boolean;
  /** Player centre height in metres. */
  readonly y: number;
}

export interface PlayerFeedbackEvent {
  readonly kind: Exclude<PlayerFeedbackKind, 'hurt'>;
  /** Normalized strength, 0..1. */
  readonly strength: number;
}

const clamp = (value: number, low: number, high: number): number =>
  Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low;

export interface PlayerFeedbackTracker {
  update(input: PlayerFeedbackInput, dt: number): PlayerFeedbackEvent[];
  reset(): void;
}

export function createPlayerFeedbackTracker(): PlayerFeedbackTracker {
  let previous: PlayerLocomotion | null = null;
  let previousY: number | null = null;
  let fallSpeed = 0;
  let airborne = false;
  let swimTimer = 0;

  return {
    update(input, dt) {
      const events: PlayerFeedbackEvent[] = [];
      if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(input.y)) return events;
      if (input.locomotion === 'seated') {
        previous = 'seated';
        previousY = input.y;
        airborne = false;
        fallSpeed = 0;
        swimTimer = 0;
        return events;
      }

      const verticalSpeed = previousY === null ? 0 : (input.y - previousY) / dt;
      if (previous === 'walking' && input.locomotion === 'swimming') {
        events.push({
          kind: 'splash',
          strength: clamp(.35 + Math.abs(Math.min(0, verticalSpeed)) / 6, .35, 1),
        });
        airborne = false;
        fallSpeed = 0;
        swimTimer = .45;
      } else if (previous === 'swimming' && input.locomotion === 'walking') {
        events.push({ kind: 'splash', strength: .28 });
        swimTimer = 0;
      }

      if (input.locomotion === 'swimming') {
        if (input.moving) {
          swimTimer -= dt;
          if (swimTimer <= 0) {
            events.push({ kind: 'swim', strength: .45 });
            swimTimer = .85;
          }
        } else {
          swimTimer = Math.max(swimTimer, .3);
        }
      } else {
        if (verticalSpeed < -2.2) {
          airborne = true;
          fallSpeed = Math.min(fallSpeed, verticalSpeed);
        } else if (airborne && verticalSpeed >= -.35) {
          events.push({
            kind: 'land',
            strength: clamp(Math.abs(fallSpeed) / 7, .25, 1),
          });
          airborne = false;
          fallSpeed = 0;
        }
      }

      previous = input.locomotion;
      previousY = input.y;
      return events;
    },
    reset() {
      previous = null;
      previousY = null;
      fallSpeed = 0;
      airborne = false;
      swimTimer = 0;
    },
  };
}

interface FeedbackVoice {
  readonly bandHz: number;
  readonly lowpassHz: number;
  readonly decaySeconds: number;
  readonly thumpHz: number;
  readonly gain: number;
}

const VOICES: Readonly<Record<PlayerFeedbackKind, FeedbackVoice>> = {
  splash: { bandHz: 520, lowpassHz: 1400, decaySeconds: .42, thumpHz: 64, gain: .34 },
  swim: { bandHz: 430, lowpassHz: 1050, decaySeconds: .3, thumpHz: 58, gain: .16 },
  land: { bandHz: 300, lowpassHz: 760, decaySeconds: .2, thumpHz: 70, gain: .3 },
  hurt: { bandHz: 260, lowpassHz: 680, decaySeconds: .24, thumpHz: 92, gain: .3 },
};

export function playPlayerFeedback(
  context: EngineAudioContext,
  destination: EngineAudioNode,
  kind: PlayerFeedbackKind,
  strength: number,
  options: { readonly noise?: NoiseBufferHolder; readonly random?: (() => number) | undefined } = {},
): boolean {
  const clampedStrength = clamp(strength, 0, 1);
  if (clampedStrength <= 0) return false;
  const voice = VOICES[kind];
  const random = options.random ?? Math.random;
  const variation = .93 + clamp(random(), 0, 1) * .14;
  const at = context.currentTime;
  const decay = voice.decaySeconds * (.8 + .4 * clampedStrength);
  const level = voice.gain * (.35 + .65 * clampedStrength);

  if (options.noise && !options.noise.buffer) options.noise.buffer = createNoiseBuffer(context);
  const noise = context.createBufferSource();
  noise.buffer = options.noise?.buffer ?? createNoiseBuffer(context);
  noise.loop = true;
  const band = context.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = voice.bandHz * variation;
  band.Q.value = .55;
  const dull = context.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = voice.lowpassHz;
  dull.Q.value = .45;
  const noiseGain = context.createGain();
  noiseGain.gain.setValueAtTime(0, at);
  noiseGain.gain.linearRampToValueAtTime(level, at + .018);
  noiseGain.gain.linearRampToValueAtTime(0, at + decay);
  noise.connect(band);
  band.connect(dull);
  dull.connect(noiseGain);
  noiseGain.connect(destination);
  noise.onended = () => {
    noise.disconnect(); band.disconnect(); dull.disconnect(); noiseGain.disconnect();
  };
  noise.start(at);
  noise.stop(at + decay + .03);

  const thump = context.createOscillator();
  thump.type = kind === 'hurt' ? 'triangle' : 'sine';
  thump.frequency.setValueAtTime(voice.thumpHz * variation * (kind === 'hurt' ? 1.7 : 1), at);
  thump.frequency.linearRampToValueAtTime(voice.thumpHz * .62, at + decay * .85);
  const thumpGain = context.createGain();
  thumpGain.gain.setValueAtTime(level * .8, at);
  thumpGain.gain.linearRampToValueAtTime(0, at + decay * .9);
  thump.connect(thumpGain);
  thumpGain.connect(destination);
  thump.onended = () => { thump.disconnect(); thumpGain.disconnect(); };
  thump.start(at);
  thump.stop(at + decay);
  return true;
}
