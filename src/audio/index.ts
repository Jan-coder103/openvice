import { publicAssetUrl } from '../assets/public-url.ts';

/** Runtime cues for the owner-reviewed audio catalog. Paths mirror public/audio/manifest.json. */
export const AUDIO_CLIPS = {
  footsteps: '/audio/effects/movement/foot_steps_hard_ground_looped.wav',
  gunShot: '/audio/effects/combat/gun_shot.wav',
  bulletImpact: '/audio/effects/impacts/bullet_impact.flac',
  collision: '/audio/effects/impacts/collision.wav',
  carDoorOpening: '/audio/effects/vehicles/car_door_opening.wav',
  carDoorClosing: '/audio/effects/vehicles/car_door_closing.wav',
  engineStartup: '/audio/effects/vehicles/engine_startup.wav',
  siren: '/audio/effects/vehicles/siren_loop.wav',
  traffic: '/audio/ambience/urban/traffic_background_noise.wav',
  waves: '/audio/ambience/coast/waves_background_noise.wav',
  seagulls: '/audio/ambience/coast/seagull_with_background.mp3',
  night: '/audio/ambience/night/night_background_noise.wav',
  rain: '/audio/ambience/weather/raining_background.wav',
} as const;

export type AudioClip = keyof typeof AUDIO_CLIPS;

type AudioVoice = Pick<HTMLAudioElement,
  'volume' | 'loop' | 'currentTime' | 'preload' | 'play' | 'pause' | 'load' | 'removeAttribute'
  | 'addEventListener' | 'removeEventListener'> & { src: string };
type AudioInputTarget = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

interface LoopVoice {
  readonly clip: AudioClip;
  gain: number;
  failed: boolean;
  voice: AudioVoice | null;
}

export interface AudioSnapshot {
  readonly activeOneShots: number;
  readonly activeLoops: number;
  readonly unlocked: boolean;
  readonly muted: boolean;
  readonly volume: number;
}

export interface AudioSession {
  /** Begin playback after a trusted keyboard or pointer gesture. */
  unlock(): void;
  play(clip: AudioClip, gain?: number): void;
  /** A key identifies a single idempotent loop that can be updated or stopped. */
  setLoop(key: string, clip: AudioClip | null, gain?: number): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  setPaused(paused: boolean): void;
  setVolume(volume: number): void;
  getVolume(): number;
  snapshot(): AudioSnapshot;
  dispose(): void;
}

const MAX_ONE_SHOTS = 12;
const MAX_LOOPS = 8;
const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** Scene-owned, lazy HTML audio playback. Media elements stream files and release their source on stop. */
export function createAudioSession(options: {
  readonly createVoice?: (url: string) => AudioVoice;
  readonly inputTarget?: AudioInputTarget;
} = {}): AudioSession {
  const createVoice = options.createVoice ?? (_url => {
    const voice = new Audio();
    voice.preload = 'none';
    return voice;
  });
  const inputTarget = options.inputTarget ?? (typeof window === 'undefined' ? undefined : window);
  const oneShots = new Map<AudioVoice, number>();
  const loops = new Map<string, LoopVoice>();
  let volume = 0.65;
  let muted = false;
  let unlocked = false;
  let paused = false;
  let disposed = false;

  const cleanups = new Map<AudioVoice, () => void>();

  function release(voice: AudioVoice, failed = false): void {
    const cleanup = cleanups.get(voice);
    if (!cleanup) return;
    cleanups.delete(voice);
    cleanup();
    oneShots.delete(voice);
    for (const loop of loops.values()) if (loop.voice === voice) {
      loop.voice = null;
      if (failed) loop.failed = true;
    }
  }

  function start(clip: AudioClip, looped: boolean, gain: number): AudioVoice | null {
    if (disposed || !unlocked || muted || paused || !Number.isFinite(gain)) return null;
    const url = publicAssetUrl(AUDIO_CLIPS[clip]);
    let voice: AudioVoice;
    try { voice = createVoice(url); }
    catch { return null; }
    voice.src = url;
    voice.preload = 'none';
    voice.loop = looped;
    voice.volume = clamp(volume * gain);
    const onEnded = () => release(voice);
    const onError = () => release(voice, true);
    voice.addEventListener('ended', onEnded);
    voice.addEventListener('error', onError);
    cleanups.set(voice, () => {
      voice.removeEventListener('ended', onEnded);
      voice.removeEventListener('error', onError);
      voice.pause();
      voice.removeAttribute('src');
      voice.load();
    });
    if (!looped) oneShots.set(voice, clamp(gain));
    try {
      void voice.play().catch(() => release(voice, true));
    } catch { release(voice, true); }
    return cleanups.has(voice) ? voice : null;
  }

  function ensureLoop(loop: LoopVoice): void {
    if (loop.voice || loop.failed || !unlocked || muted || paused || disposed) return;
    loop.voice = start(loop.clip, true, loop.gain);
    if (!loop.voice) loop.failed = true;
  }

  function updateVoiceVolumes(): void {
    for (const [voice, gain] of oneShots) voice.volume = muted ? 0 : clamp(volume * gain);
    for (const loop of loops.values()) if (loop.voice) loop.voice.volume = muted ? 0 : clamp(volume * loop.gain);
    if (!muted) for (const loop of loops.values()) ensureLoop(loop);
  }

  const unlockListener: EventListener = () => session.unlock();
  if (inputTarget) {
    inputTarget.addEventListener('keydown', unlockListener, true);
    inputTarget.addEventListener('pointerdown', unlockListener, true);
  }

  const session: AudioSession = {
    unlock() {
      if (disposed) return;
      unlocked = true;
      if (!muted) for (const loop of loops.values()) {
        loop.failed = false;
        ensureLoop(loop);
      }
    },
    play(clip, gain = 1) {
      if (oneShots.size >= MAX_ONE_SHOTS) return;
      start(clip, false, gain);
    },
    setLoop(key, clip, gain = 1) {
      const current = loops.get(key);
      if (clip === null) {
        if (current?.voice) release(current.voice);
        loops.delete(key);
        return;
      }
      if (!Number.isFinite(gain)) return;
      if (current?.clip === clip) {
        const nextGain = clamp(gain);
        if (current.gain !== nextGain) {
          current.gain = nextGain;
          if (current.voice) current.voice.volume = muted ? 0 : clamp(volume * current.gain);
        } else if (!current.voice) ensureLoop(current);
        return;
      }
      if (!current && loops.size >= MAX_LOOPS) return;
      if (current?.voice) release(current.voice);
      const next = { clip, gain: clamp(gain), failed: false, voice: null };
      loops.set(key, next);
      ensureLoop(next);
    },
    setMuted(next) {
      muted = next;
      updateVoiceVolumes();
    },
    isMuted: () => muted,
    setPaused(next) {
      if (disposed || next === paused) return;
      paused = next;
      if (next) {
        for (const voice of cleanups.keys()) voice.pause();
      } else {
        for (const voice of cleanups.keys()) {
          try { void voice.play().catch(() => release(voice, true)); }
          catch { release(voice, true); }
        }
        for (const loop of loops.values()) ensureLoop(loop);
      }
    },
    setVolume(next) {
      if (!Number.isFinite(next)) return;
      volume = clamp(next);
      updateVoiceVolumes();
    },
    getVolume: () => volume,
    snapshot: () => ({ activeOneShots: oneShots.size,
      activeLoops: [...loops.values()].filter(loop => loop.voice !== null).length,
      unlocked, muted, volume }),
    dispose() {
      if (disposed) return;
      disposed = true;
      if (inputTarget) {
        inputTarget.removeEventListener('keydown', unlockListener, true);
        inputTarget.removeEventListener('pointerdown', unlockListener, true);
      }
      for (const voice of [...cleanups.keys()]) release(voice);
      loops.clear();
      oneShots.clear();
    },
  };
  return session;
}
