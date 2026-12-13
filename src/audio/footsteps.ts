/**
 * Procedural player footsteps, triggered from the gait animation phase.
 *
 * The resident model's Walk clip is 1.3333 s and is played for the player at
 * 1.08x; its Run clip is 0.9333 s at stock speed. Foot-contact minima in the
 * clips sit near phases .05/.55 (walk) and .105/.605 (run), so steps are
 * emitted when the same animation clock the renderer uses crosses those
 * phases instead of running a free-running audio loop.
 */
import { createNoiseBuffer } from './engine-voice.ts';
import type {
  EngineAudioContext, EngineAudioNode, NoiseBufferHolder,
} from './engine-voice.ts';

export type FootstepMotion = 'idle' | 'walk' | 'run';
export type FootstepSurface =
  | 'asphalt' | 'dirt' | 'concrete' | 'grass' | 'sand' | 'wood' | 'water';

export interface FootstepInput {
  readonly motion: FootstepMotion;
  /** The renderer's animation clock, in seconds. */
  readonly seconds: number;
  readonly surface?: FootstepSurface;
}

export interface FootstepEvent {
  readonly motion: Exclude<FootstepMotion, 'idle'>;
  readonly side: 'left' | 'right';
  readonly surface: FootstepSurface;
  /** Normalized gait phase at which this contact occurred. */
  readonly phase: number;
}

const GAIT = {
  walk: { duration: 1.3333, timeScale: 1.08, contacts: [.05, .55] },
  run: { duration: .9333, timeScale: 1, contacts: [.105, .605] },
} as const;

/** Normalized gait phase for a motion at an animation-clock time. */
export function footstepPhase(motion: Exclude<FootstepMotion, 'idle'>, seconds: number): number {
  const gait = GAIT[motion];
  const cycles = seconds * gait.timeScale / gait.duration;
  return cycles - Math.floor(cycles);
}

export interface FootstepPhaseTracker {
  /** Advance the tracker, emitting each crossed foot contact. Returns the count. */
  update(input: FootstepInput, emit: (event: FootstepEvent) => void): number;
  reset(): void;
}

export function createFootstepPhaseTracker(): FootstepPhaseTracker {
  let previousMotion: FootstepMotion = 'idle';
  let previousCycles = 0;

  return {
    update(input, emit) {
      if (input.motion === 'idle' || !Number.isFinite(input.seconds)) {
        previousMotion = 'idle';
        return 0;
      }
      const gait = GAIT[input.motion];
      const cycles = input.seconds * gait.timeScale / gait.duration;
      // A motion switch restarts the renderer's clip action at the phase for
      // this clock time; reseeding here avoids a burst of stale contacts.
      if (previousMotion !== input.motion || cycles < previousCycles) {
        previousMotion = input.motion;
        previousCycles = cycles;
        return 0;
      }
      let emitted = 0;
      // Never replay more than one gait cycle after a long frame or pause.
      const from = Math.max(previousCycles, cycles - 1);
      for (let index = 0; index < gait.contacts.length; index++) {
        const contact = gait.contacts[index]!;
        const firstCycle = Math.floor(from - contact) + 1;
        for (let cycle = firstCycle; cycle + contact <= cycles; cycle++) {
          if (cycle + contact <= from) continue;
          emit({
            motion: input.motion,
            side: index === 0 ? 'left' : 'right',
            surface: input.surface ?? 'concrete',
            phase: contact,
          });
          emitted += 1;
        }
      }
      previousCycles = cycles;
      return emitted;
    },
    reset() {
      previousMotion = 'idle';
      previousCycles = 0;
    },
  };
}

interface SurfaceVoice {
  readonly bandHz: number;
  readonly decaySeconds: number;
  readonly gain: number;
  readonly thumpHz: number;
}

const SURFACES: Readonly<Record<FootstepSurface, SurfaceVoice>> = {
  asphalt: { bandHz: 950, decaySeconds: .085, gain: .5, thumpHz: 84 },
  concrete: { bandHz: 900, decaySeconds: .09, gain: .5, thumpHz: 82 },
  wood: { bandHz: 620, decaySeconds: .11, gain: .46, thumpHz: 98 },
  dirt: { bandHz: 520, decaySeconds: .12, gain: .42, thumpHz: 76 },
  grass: { bandHz: 380, decaySeconds: .14, gain: .34, thumpHz: 68 },
  sand: { bandHz: 300, decaySeconds: .16, gain: .3, thumpHz: 62 },
  water: { bandHz: 720, decaySeconds: .18, gain: .26, thumpHz: 58 },
};

const clamp = (value: number, low: number, high: number): number =>
  Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low;

export interface FootstepSynth {
  trigger(event: FootstepEvent): void;
  stop(): void;
}

/** Short filtered-noise scuff plus a low thump; no sample playback. */
export function createFootstepSynth(
  context: EngineAudioContext,
  destination: EngineAudioNode,
  options: { readonly noise?: NoiseBufferHolder; readonly random?: (() => number) | undefined } = {},
): FootstepSynth {
  const random = options.random ?? Math.random;
  let active = 0;
  let stopped = false;

  return {
    trigger(event) {
      if (stopped || active >= 4) return;
      active += 1;
      const voice = SURFACES[event.surface];
      const running = event.motion === 'run';
      const sidePitch = event.side === 'left' ? .97 : 1.03;
      const variation = .92 + clamp(random(), 0, 1) * .16;
      const levelVariation = .88 + clamp(random(), 0, 1) * .24;
      const at = context.currentTime;
      const decay = voice.decaySeconds * (running ? .9 : 1);
      const level = voice.gain * (running ? 1.28 : 1) * levelVariation;

      if (options.noise && !options.noise.buffer) options.noise.buffer = createNoiseBuffer(context);
      const noise = context.createBufferSource();
      noise.buffer = options.noise?.buffer ?? createNoiseBuffer(context);
      noise.loop = true;
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = voice.bandHz * sidePitch * variation * (running ? 1.08 : 1);
      band.Q.value = .75;
      const noiseGain = context.createGain();
      noiseGain.gain.setValueAtTime(0, at);
      noiseGain.gain.linearRampToValueAtTime(level, at + .006);
      noiseGain.gain.linearRampToValueAtTime(0, at + decay);
      noise.connect(band);
      band.connect(noiseGain);
      noiseGain.connect(destination);
      noise.onended = () => {
        active -= 1;
        noise.disconnect(); band.disconnect(); noiseGain.disconnect();
      };
      noise.start(at);
      noise.stop(at + decay + .03);

      const thump = context.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(voice.thumpHz * sidePitch * variation, at);
      thump.frequency.linearRampToValueAtTime(voice.thumpHz * .62, at + decay);
      const thumpGain = context.createGain();
      thumpGain.gain.setValueAtTime(level * .55, at);
      thumpGain.gain.linearRampToValueAtTime(0, at + decay + .025);
      thump.connect(thumpGain);
      thumpGain.connect(destination);
      thump.onended = () => { thump.disconnect(); thumpGain.disconnect(); };
      thump.start(at);
      thump.stop(at + decay + .04);
    },
    stop() {
      stopped = true;
    },
  };
}
