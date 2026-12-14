import { publicAssetUrl } from '../assets/public-url.ts';
import {
  createEngineState, engineProfileFor, resetEngineState, stepEngine, trafficEngineRpm,
} from './engine-model.ts';
import type { EngineInput, EngineState } from './engine-model.ts';
import { createThunderVoice } from './thunder.ts';
import { createEngineVoice } from './engine-voice.ts';
import { createFootstepPhaseTracker, createFootstepSynth } from './footsteps.ts';
import { createBlockedHonkTracker, playHonk } from './honk.ts';
import { createSirenVoice, sirenGain } from './siren.ts';
import { createImpactGate, impactStrength, playImpact } from './impacts.ts';
import type { ImpactEvent } from './impacts.ts';
import { createTireLevelTracker, createTireVoice } from './tires.ts';
import type { TireInput, TireLevels, TireVoice } from './tires.ts';
import { craftLevels, createCraftVoice } from './craft.ts';
import type { CraftInput, CraftKind, CraftVoice } from './craft.ts';
import { createPlayerFeedbackTracker, playPlayerFeedback } from './player-feedback.ts';
import type { PlayerFeedbackInput } from './player-feedback.ts';
import type { SirenVoice } from './siren.ts';
import type { HonkCandidate } from './honk.ts';
import type { FootstepInput, FootstepSynth } from './footsteps.ts';
import type { EngineAudioContext, EngineGain, EngineVoice } from './engine-voice.ts';

export type { EngineInput } from './engine-model.ts';
export type { FootstepInput, FootstepMotion, FootstepSurface } from './footsteps.ts';
export type { HonkCandidate } from './honk.ts';
export { SIREN_RANGE_METRES, sirenGain } from './siren.ts';
export type { ImpactEvent, ImpactMaterial } from './impacts.ts';
export { propImpactMaterial } from './impacts.ts';
export type { TireInput, TireSurface } from './tires.ts';
export type { CraftInput, CraftKind } from './craft.ts';
export type { PlayerFeedbackInput, PlayerLocomotion } from './player-feedback.ts';

/** One nearby traffic car that may receive a simplified engine voice. */
export interface TrafficEngineSource {
  readonly id: string;
  readonly vehicleId: string;
  /** Distance to the listener in metres. */
  readonly distance: number;
  /** Absolute speed in m/s. */
  readonly speed: number;
}

const MAX_TRAFFIC_ENGINE_VOICES = 3;
const TRAFFIC_ENGINE_RANGE = 45;

/** Runtime cues for the owner-reviewed audio catalog. Paths mirror public/audio/manifest.json. */
export const AUDIO_CLIPS = {
  gunShot: '/audio/effects/combat/gun_shot.wav',
  bulletImpact: '/audio/effects/impacts/bullet_impact.flac',
  carDoorOpening: '/audio/effects/vehicles/car_door_opening.wav',
  carDoorClosing: '/audio/effects/vehicles/car_door_closing.wav',
  engineStartup: '/audio/effects/vehicles/engine_startup.wav',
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
  /** Live procedural engine voices (player plus simplified traffic). */
  readonly engineVoices: number;
  /** Procedural footstep contacts triggered since session creation. */
  readonly footsteps: number;
  /** Blocked-traffic honks played since session creation. */
  readonly horns: number;
  /** Current police-siren gain before master volume; zero beyond 30 m. */
  readonly sirenGain: number;
  /** Procedural crash/prop impacts played since session creation. */
  readonly impacts: number;
  /** Current normalized tire-squeal level, capped by the synth mix. */
  readonly tireSqueal: number;
  /** Active boat/aircraft voice kind, or null on foot/in a road vehicle. */
  readonly craft: CraftKind | null;
  /** Splash/swim/land/hurt feedback sounds played since session creation. */
  readonly playerFeedback: number;
  readonly thunder: number;
  readonly unlocked: boolean;
  readonly muted: boolean;
  readonly volume: number;
}

export interface AudioSession {
  /** Begin playback after a trusted keyboard or pointer gesture. */
  unlock(): void;
  play(clip: AudioClip, gain?: number): void;
  playThunder(strength: number): void;
  /** A key identifies a single idempotent loop that can be updated or stopped. */
  setLoop(key: string, clip: AudioClip | null, gain?: number): void;
  /** Advance gait-phase footsteps; call from the fixed step while on foot. */
  updateFootsteps(input: FootstepInput): void;
  /** Start (or switch) the player's procedural engine voice; idles until stopped. */
  startPlayerEngine(vehicleId: string): void;
  /** Advance the player gearbox; synth parameters update at a throttled rate. */
  updatePlayerEngine(input: EngineInput, dt: number): void;
  stopPlayerEngine(): void;
  /**
   * Offer nearby traffic cars for simplified engine voices. At most three
   * nearest cars within range sound at once; call at roughly 10 Hz.
   */
  updateTrafficEngines(sources: readonly TrafficEngineSource[]): void;
  /**
   * Advance blocked-traffic horn timers. A car blocked by the player honks
   * after 3 s, then every 4 s until free; call from the fixed step.
   */
  updateBlockedHorns(candidates: readonly HonkCandidate[], dt: number): void;
  /** Update the pursuing cruiser siren; null stops it. Cutoff is 30 m. */
  updateSiren(source: { readonly distance: number; readonly pan: number } | null): void;
  /** Play a strength/material crash or prop-knockdown sound. */
  playImpact(event: ImpactEvent): void;
  /** Advance driven-vehicle tire squeal and road/wind rush; null stops it. */
  updateTires(input: TireInput | null, dt: number): void;
  /** Advance the boat/aircraft engine voice; null stops it. */
  updateCraft(input: CraftInput | null, dt: number): void;
  /** Advance splash, swim-stroke and landing feedback from locomotion. */
  updatePlayerFeedback(input: PlayerFeedbackInput, dt: number): void;
  /** Dull hurt thump scaled by health actually lost. */
  playPlayerHurt(healthLost: number): void;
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
  /** Injectable WebAudio factory for tests; defaults to the browser context. */
  readonly createEngineContext?: () => EngineAudioContext | null;
  /** Injectable variation source for deterministic footstep tests. */
  readonly random?: () => number;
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

  // F076 procedural engine voices, owned by this session like the clips.
  let engineContext: EngineAudioContext | null = null;
  let engineMaster: EngineGain | null = null;
  let engineFailed = false;
  const engineNoise: { buffer: unknown } = { buffer: null };
  let playerVehicleId: string | null = null;
  let playerVoice: EngineVoice | null = null;
  let playerEngine: EngineState | null = null;
  let playerSynthAccumulator = 0;
  let trafficSources: readonly TrafficEngineSource[] = [];
  const trafficVoices = new Map<string, EngineVoice>();
  const footstepTracker = createFootstepPhaseTracker();
  let footstepSynth: FootstepSynth | null = null;
  let footstepCount = 0;
  const honkTracker = createBlockedHonkTracker();
  let hornCount = 0;
  let sirenSource: { readonly distance: number; readonly pan: number } | null = null;
  let sirenVoice: SirenVoice | null = null;
  const impactGate = createImpactGate();
  let impactCount = 0;
  const tireTracker = createTireLevelTracker();
  let tireVoice: TireVoice | null = null;
  let tireInput: TireInput | null = null;
  let tireLevels: TireLevels = { squeal: 0, road: 0, wind: 0, slip: 0 };
  let tireAccumulator = 0;
  let craftVoice: CraftVoice | null = null;
  let craftInput: CraftInput | null = null;
  let craftAccumulator = 0;
  const playerFeedbackTracker = createPlayerFeedbackTracker();
  let playerFeedbackCount = 0;
  let thunderCount = 0;
  let thunderVoice: ReturnType<typeof createThunderVoice> = null;
  let lastHurtAt = -Infinity;

  function applyEngineMaster(): void {
    if (!engineContext || !engineMaster) return;
    const level = muted || paused || !unlocked ? 0 : volume;
    engineMaster.gain.setTargetAtTime(level, engineContext.currentTime, .03);
  }

  function ensureEngineGraph(): boolean {
    if (disposed || !unlocked || engineFailed) return false;
    if (engineContext && engineMaster) return true;
    try {
      const factory = options.createEngineContext ?? (() => {
        const scope = globalThis as {
          AudioContext?: new () => EngineAudioContext;
          webkitAudioContext?: new () => EngineAudioContext;
        };
        const Context = scope.AudioContext ?? scope.webkitAudioContext;
        return Context ? new Context() : null;
      });
      engineContext = factory();
      if (!engineContext) { engineFailed = true; return false; }
      engineMaster = engineContext.createGain();
      engineMaster.gain.value = 0;
      engineMaster.connect(engineContext.destination);
      applyEngineMaster();
      return true;
    } catch {
      engineContext = null;
      engineMaster = null;
      engineFailed = true;
      return false;
    }
  }

  function syncPlayerVoice(): void {
    if (!playerVehicleId) {
      playerVoice?.stop();
      playerVoice = null;
      return;
    }
    if (!ensureEngineGraph() || !engineContext || !engineMaster) return;
    const profile = engineProfileFor(playerVehicleId);
    if (playerVoice && playerVoice.profile.id !== profile.id) {
      playerVoice.stop();
      playerVoice = null;
    }
    if (!playerVoice) {
      playerVoice = createEngineVoice(engineContext, engineMaster, profile, { noise: engineNoise });
      playerVoice.update(profile.idleRpm, 0, 1);
    }
  }

  function syncFootstepSynth(): FootstepSynth | null {
    if (!ensureEngineGraph() || !engineContext || !engineMaster) return null;
    footstepSynth ??= createFootstepSynth(engineContext, engineMaster,
      { noise: engineNoise, random: options.random });
    return footstepSynth;
  }

  function syncSirenVoice(): void {
    if (!sirenSource || sirenGain(sirenSource.distance) <= 0) {
      sirenVoice?.stop();
      sirenVoice = null;
      return;
    }
    if (!ensureEngineGraph() || !engineContext || !engineMaster) return;
    sirenVoice ??= createSirenVoice(engineContext, engineMaster);
    sirenVoice.update(sirenSource.distance, sirenSource.pan);
  }

  function syncTireVoice(): void {
    if (!tireInput) {
      tireVoice?.stop();
      tireVoice = null;
      return;
    }
    if (!ensureEngineGraph() || !engineContext || !engineMaster) return;
    tireVoice ??= createTireVoice(engineContext, engineMaster, { noise: engineNoise });
    tireVoice.update(tireInput, tireLevels);
  }

  function syncCraftVoice(): void {
    if (!craftInput) {
      craftVoice?.stop();
      craftVoice = null;
      return;
    }
    if (craftVoice && craftVoice.kind !== craftInput.kind) {
      craftVoice.stop();
      craftVoice = null;
    }
    if (!ensureEngineGraph() || !engineContext || !engineMaster) return;
    craftVoice ??= createCraftVoice(engineContext, engineMaster, craftInput.kind,
      { noise: engineNoise });
    craftVoice.update(craftInput, craftLevels(craftInput));
  }

  function syncTrafficVoices(): void {
    const wanted = new Map<string, TrafficEngineSource>();
    if (unlocked && !disposed) {
      const nearest = trafficSources
        .filter(source => Number.isFinite(source.distance) && source.distance <= TRAFFIC_ENGINE_RANGE)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, MAX_TRAFFIC_ENGINE_VOICES);
      for (const source of nearest) wanted.set(source.id, source);
    }
    for (const [id, voice] of trafficVoices) {
      const source = wanted.get(id);
      if (!source || voice.profile.id !== engineProfileFor(source.vehicleId).id) {
        voice.stop();
        trafficVoices.delete(id);
      }
    }
    if (!wanted.size) return;
    if (!ensureEngineGraph() || !engineContext || !engineMaster) return;
    for (const source of wanted.values()) {
      const profile = engineProfileFor(source.vehicleId);
      let voice = trafficVoices.get(source.id);
      if (!voice) {
        voice = createEngineVoice(engineContext, engineMaster, profile,
          { simple: true, noise: engineNoise });
        trafficVoices.set(source.id, voice);
      }
      const distanceGain = Math.pow(clamp(1 - source.distance / TRAFFIC_ENGINE_RANGE), 1.5);
      const speedGain = .45 + .55 * clamp(Math.abs(source.speed) / 18);
      voice.update(trafficEngineRpm(profile, source.speed), clamp(Math.abs(source.speed) / 24),
        .55 * distanceGain * speedGain);
    }
  }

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
      engineFailed = false;
      if (!muted) for (const loop of loops.values()) {
        loop.failed = false;
        ensureLoop(loop);
      }
      syncPlayerVoice();
      syncTrafficVoices();
      syncSirenVoice();
      syncTireVoice();
      syncCraftVoice();
      applyEngineMaster();
      if (!paused) void engineContext?.resume?.().catch(() => undefined);
    },
    play(clip, gain = 1) {
      if (oneShots.size >= MAX_ONE_SHOTS) return;
      start(clip, false, gain);
    },
    playThunder(strength) {
      if (!Number.isFinite(strength) || strength <= 0 || !unlocked || muted || paused || thunderVoice) return;
      if (!ensureEngineGraph() || !engineContext || !engineMaster) return;
      void engineContext.resume?.().catch(() => undefined);
      thunderVoice = createThunderVoice(engineContext, engineMaster, strength, engineNoise, () => { thunderVoice = null; });
      if (thunderVoice) thunderCount++;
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
        }
        if (!current.voice) ensureLoop(current);
        return;
      }
      if (!current && loops.size >= MAX_LOOPS) return;
      if (current?.voice) release(current.voice);
      const next = { clip, gain: clamp(gain), failed: false, voice: null };
      loops.set(key, next);
      ensureLoop(next);
    },
    updateFootsteps(input) {
      if (disposed) return;
      footstepTracker.update(input, event => {
        if (!unlocked || muted || paused) return;
        const synth = syncFootstepSynth();
        if (!synth) return;
        synth.trigger(event);
        footstepCount += 1;
      });
    },
    startPlayerEngine(vehicleId) {
      if (disposed) return;
      const profile = engineProfileFor(vehicleId);
      if (playerVehicleId !== vehicleId || !playerEngine) {
        playerVehicleId = vehicleId;
        if (playerEngine) resetEngineState(playerEngine, profile);
        else playerEngine = createEngineState(profile);
        playerSynthAccumulator = 0;
      }
      syncPlayerVoice();
    },
    updatePlayerEngine(input, dt) {
      if (disposed || !playerVehicleId || !playerEngine) return;
      stepEngine(playerEngine, input, dt);
      if (playerEngine.pop) playerVoice?.pop(.45 + .55 * playerEngine.load);
      playerSynthAccumulator += Math.max(0, Math.min(dt, .1));
      if (playerSynthAccumulator >= 1 / 30) {
        playerSynthAccumulator = 0;
        if (!playerVoice) syncPlayerVoice();
        playerVoice?.update(playerEngine.rpm, playerEngine.load, 1);
      }
    },
    stopPlayerEngine() {
      playerVehicleId = null;
      playerEngine = null;
      syncPlayerVoice();
    },
    updateTrafficEngines(sources) {
      if (disposed) return;
      trafficSources = sources;
      syncTrafficVoices();
    },
    updateBlockedHorns(candidates, dt) {
      if (disposed) return;
      if (!unlocked || muted || paused) {
        // Timers restart after mute/pause instead of firing a stale honk.
        honkTracker.reset();
        return;
      }
      const event = honkTracker.update(dt, candidates);
      if (!event) return;
      if (!ensureEngineGraph() || !engineContext || !engineMaster) return;
      playHonk(engineContext, engineMaster, event);
      hornCount += 1;
    },
    updateSiren(source) {
      if (disposed) return;
      sirenSource = source && Number.isFinite(source.distance) && Number.isFinite(source.pan)
        ? source : null;
      syncSirenVoice();
    },
    playImpact(event) {
      if (disposed || !unlocked || muted || paused) return;
      if (!ensureEngineGraph() || !engineContext || !engineMaster) return;
      if (!impactGate.accept(engineContext.currentTime, impactStrength(event.speed))) return;
      if (playImpact(engineContext, engineMaster, event,
        { noise: engineNoise, random: options.random })) impactCount += 1;
    },
    updateTires(input, dt) {
      if (disposed) return;
      tireInput = input;
      tireLevels = tireTracker.update(input);
      if (!input) {
        tireAccumulator = 0;
        syncTireVoice();
        return;
      }
      tireAccumulator += Math.max(0, Math.min(dt, .1));
      if (tireAccumulator >= 1 / 20) {
        tireAccumulator = 0;
        syncTireVoice();
      }
    },
    updateCraft(input, dt) {
      if (disposed) return;
      const kindChanged = input?.kind !== craftInput?.kind;
      craftInput = input;
      if (!input || kindChanged) {
        craftAccumulator = 0;
        syncCraftVoice();
        return;
      }
      craftAccumulator += Math.max(0, Math.min(dt, .1));
      if (craftAccumulator >= 1 / 20) {
        craftAccumulator = 0;
        syncCraftVoice();
      }
    },
    updatePlayerFeedback(input, dt) {
      if (disposed) return;
      const events = playerFeedbackTracker.update(input, dt);
      if (!events.length || !unlocked || muted || paused) return;
      if (!ensureEngineGraph() || !engineContext || !engineMaster) return;
      for (const event of events) {
        if (playPlayerFeedback(engineContext, engineMaster, event.kind, event.strength,
          { noise: engineNoise, random: options.random })) playerFeedbackCount += 1;
      }
    },
    playPlayerHurt(healthLost) {
      if (disposed || !unlocked || muted || paused || !Number.isFinite(healthLost) || healthLost <= 0) return;
      if (!ensureEngineGraph() || !engineContext || !engineMaster) return;
      if (engineContext.currentTime - lastHurtAt < .35) return;
      lastHurtAt = engineContext.currentTime;
      const strength = Math.max(.25, Math.min(1, healthLost / 24));
      if (playPlayerFeedback(engineContext, engineMaster, 'hurt', strength,
        { noise: engineNoise, random: options.random })) playerFeedbackCount += 1;
    },
    setMuted(next) {
      muted = next;
      updateVoiceVolumes();
      applyEngineMaster();
    },
    isMuted: () => muted,
    setPaused(next) {
      if (disposed || next === paused) return;
      paused = next;
      applyEngineMaster();
      if (next) {
        for (const voice of cleanups.keys()) voice.pause();
        void engineContext?.suspend?.().catch(() => undefined);
      } else {
        for (const voice of cleanups.keys()) {
          try { void voice.play().catch(() => release(voice, true)); }
          catch { release(voice, true); }
        }
        for (const loop of loops.values()) ensureLoop(loop);
        syncPlayerVoice();
        syncTrafficVoices();
        syncSirenVoice();
        syncTireVoice();
        syncCraftVoice();
        applyEngineMaster();
        if (unlocked) void engineContext?.resume?.().catch(() => undefined);
      }
    },
    setVolume(next) {
      if (!Number.isFinite(next)) return;
      volume = clamp(next);
      updateVoiceVolumes();
      applyEngineMaster();
    },
    getVolume: () => volume,
    snapshot: () => ({ activeOneShots: oneShots.size,
      activeLoops: [...loops.values()].filter(loop => loop.voice !== null).length,
      engineVoices: (playerVoice ? 1 : 0) + trafficVoices.size,
      footsteps: footstepCount,
      horns: hornCount,
      sirenGain: sirenSource ? sirenGain(sirenSource.distance) : 0,
      impacts: impactCount,
      tireSqueal: tireLevels.squeal,
      craft: craftInput?.kind ?? null,
      playerFeedback: playerFeedbackCount,
      thunder: thunderCount,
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
      playerVoice?.stop();
      playerVoice = null;
      playerVehicleId = null;
      playerEngine = null;
      for (const voice of trafficVoices.values()) voice.stop();
      trafficVoices.clear();
      trafficSources = [];
      footstepSynth?.stop();
      footstepSynth = null;
      footstepTracker.reset();
      honkTracker.reset();
      sirenVoice?.stop();
      sirenVoice = null;
      sirenSource = null;
      impactGate.reset();
      tireVoice?.stop();
      tireVoice = null;
      tireInput = null;
      tireTracker.reset();
      craftVoice?.stop();
      craftVoice = null;
      craftInput = null;
      playerFeedbackTracker.reset();
      thunderVoice?.stop();
      engineMaster?.disconnect();
      engineMaster = null;
      void engineContext?.close?.().catch(() => undefined);
      engineContext = null;
    },
  };
  return session;
}
