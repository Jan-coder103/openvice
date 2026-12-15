/** F095: supplied Rally sample mixer, adapted to the scene-owned context.
 * D-128 records the owner's provenance/permission statement. Legacy synthesis
 * remains in engine-voice.ts; NPCs continue to use it unchanged.
 */
import { publicAssetUrl } from '../assets/public-url.ts';

export const ENGINE_SAMPLE_PATHS = [
  ...[3000, 3500, 4500, 5500, 6500, 7200].map(rpm => `/audio/effects/engine/on_${rpm}.wav`),
  ...[3800, 5000, 6500].map(rpm => `/audio/effects/engine/off_${rpm}.wav`),
  '/audio/effects/engine/idle.wav',
  ...['gear', 'bov', 'pop1', 'pop2', 'pop3', 'pop4'].map(name => `/audio/effects/engine/${name}.mp3`),
];

/** Decoded once per scene, shared across vehicle changes; cancel pending fetches on stop. */
export class EngineSampleBank {
  private buffers: Promise<Map<string, AudioBuffer>> | null = null;
  private abort = new AbortController();
  load(context: AudioContext): Promise<Map<string, AudioBuffer>> {
    this.buffers ??= Promise.all(ENGINE_SAMPLE_PATHS.map(async path => {
      const response = await fetch(publicAssetUrl(path), { signal: this.abort.signal });
      if (!response.ok) throw new Error(`Engine sample unavailable: ${path}`);
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      return [path, buffer] as const;
    })).then(entries => new Map(entries));
    return this.buffers;
  }
  dispose(): void { this.abort.abort(); this.buffers = null; }
}
export type CarState = {
  throttle: number; // 0..1
  brake: number; // 0..1
  speedKmh: number;
  rpm: number;
  gear: number; // -1 reverse, 1..5 forward
  shifting: number; // remaining shift duration in seconds
  limiter: boolean;
};
const ON_RPM = [3000, 3500, 4500, 5500, 6500, 7200];
const OFF_RPM = [3800, 5000, 6500];
type EngineLoop = { rpm: number; source: AudioBufferSourceNode; gain: GainNode };

export class SampleEngineVoice {
  private disposed = false;
  private nodes = new Set<AudioNode>();
  private sources = new Set<AudioScheduledSourceNode>();
  private weightsOn = new Float32Array(ON_RPM.length);
  private weightsOff = new Float32Array(OFF_RPM.length);
  private currentCar: CarState = { throttle: 0, brake: 0, speedKmh: 0, rpm: 1500, gear: 1, shifting: 0, limiter: false };
  private context: AudioContext;
  private destination: AudioNode;
  private bank: EngineSampleBank;
  constructor(context: AudioContext, destination: AudioNode, bank: EngineSampleBank) {
    this.context = context; this.destination = destination; this.bank = bank;
  }
  private track<T extends AudioNode>(node: T): T { this.nodes.add(node); return node; }
  private trackSource<T extends AudioScheduledSourceNode>(node: T): T {
    this.track(node); this.sources.add(node); return node;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.ready = false;
    for (const source of this.sources) { try { source.stop(); } catch { /* Already ended. */ } }
    for (const node of this.nodes) node.disconnect();
    this.nodes.clear(); this.sources.clear(); this.oneShots.clear();
    this.onLoops = []; this.offLoops = []; this.idleLoop = null;
  }
  private initialization: Promise<void> | null = null;
  private ready = false;
  private carBus: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private turboGain: GainNode | null = null;
  private turboOscillator: OscillatorNode | null = null;
  private turboFilter: BiquadFilterNode | null = null;
  private whineGain: GainNode | null = null;
  private whineOscillator: OscillatorNode | null = null;
  private whineFilter: BiquadFilterNode | null = null;
  private onLoops: EngineLoop[] = [];
  private offLoops: EngineLoop[] = [];
  private idleLoop: EngineLoop | null = null;
  private oneShots = new Map<string, AudioBuffer>();
  private throttleSmooth = 0;
  private throttlePeak = 0;
  private previousThrottle = 0;
  private boost = 0;
  private lastBov = -10;
  private lastPop = -10;
  private clock = 0;
  private noiseBuffer: AudioBuffer | null = null;

  get isReady() {
    return this.ready;
  }

  async start() {
    if (this.disposed) return;
    this.initialization ??= this.initialize();
    await this.initialization;
  }

  gearShift() {
    this.playOneShot("gear", 0.48, 0.9 + Math.random() * 0.2);
  }

  update(dt: number, car: CarState) {
    if (this.disposed) return;
    this.currentCar = car;
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, .1);
    if (!this.ready || !this.context || !this.engineFilter || !this.engineGain) return;

    const now = this.context.currentTime;
    const rpm = Math.max(800, car.rpm);
    const throttleTarget = car.throttle * (car.shifting > 0.02 ? 0.1 : 1);
    const smoothing = throttleTarget > this.throttleSmooth ? 12 : 5;
    this.throttleSmooth += (throttleTarget - this.throttleSmooth) * (1 - Math.exp(-dt * smoothing));
    const throttle = this.throttleSmooth;
    const idleBlend = clamp(1 - (rpm - 1_500) / 1_300, 0, 1);
    const onWeights = blendWeights(ON_RPM, rpm, this.weightsOn);
    const offWeights = blendWeights(OFF_RPM, rpm, this.weightsOff);
    const limiterPulse = car.limiter ? 0.55 + 0.45 * Math.sin(this.clock * 90) : 1;

    this.onLoops.forEach((loop, index) => {
      ramp(loop.gain.gain, onWeights[index]! * (1 - idleBlend) * (0.35 + 0.65 * throttle) * limiterPulse, now, 0.03);
      ramp(loop.source.playbackRate, clamp((rpm / loop.rpm), 0.45, 2.4), now, 0.02);
    });
    this.offLoops.forEach((loop, index) => {
      ramp(loop.gain.gain, offWeights[index]! * (1 - idleBlend) * (1 - throttle) * 0.85, now, 0.06);
      ramp(loop.source.playbackRate, clamp((rpm / loop.rpm), 0.45, 2.4), now, 0.02);
    });
    if (this.idleLoop) {
      ramp(this.idleLoop.gain.gain, idleBlend * 0.8, now, 0.05);
      ramp(this.idleLoop.source.playbackRate, clamp(rpm / 1_500, 0.6, 1.9), now, 0.03);
    }

    ramp(this.engineFilter.frequency, 2_600 + throttle * 3_000 + rpm * 0.75, now, 0.08);
    ramp(this.engineGain.gain, 0.72, now, 0.2);
    this.updateSynth(dt, car, now);
    this.updateOneShots(car, now, dt);
    this.clock += dt;
  }

  private async initialize() {
    const buffers = await this.bank.load(this.context);
    if (this.disposed) return;
    const context = this.context;
    const limiter = this.track(context.createDynamicsCompressor());
    limiter.threshold.value = -4;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    limiter.connect(this.destination);

    this.carBus = this.track(context.createGain());
    this.carBus.gain.value = .82;
    this.carBus.connect(limiter);

    this.engineFilter = this.track(context.createBiquadFilter());
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.value = 2_600;
    this.engineGain = this.track(context.createGain());
    this.engineGain.gain.value = 0.72;
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.carBus);

    this.setupSynth(context);

    const get = (name: string): AudioBuffer => {
      const buffer = buffers.get(`/audio/effects/engine/${name}`);
      if (!buffer) throw new Error(`Missing decoded engine sample: ${name}`);
      return buffer;
    };
    this.onLoops = ON_RPM.map(rpm => this.createLoop(get(`on_${rpm}.wav`), rpm));
    this.offLoops = OFF_RPM.map(rpm => this.createLoop(get(`off_${rpm}.wav`), rpm));
    this.idleLoop = this.createLoop(get('idle.wav'), 1500);
    for (const name of ['gear', 'bov', 'pop1', 'pop2', 'pop3', 'pop4']) {
      this.oneShots.set(name, get(`${name}.mp3`));
    }
    this.ready = true;
    this.update(0, this.currentCar);
  }

  private createLoop(buffer: AudioBuffer, rpm: number): EngineLoop {
    if (!this.context || !this.engineFilter) throw new Error("Engine audio is not ready.");
    const source = this.trackSource(this.context.createBufferSource());
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = 0;
    source.loopEnd = buffer.duration;

    const gain = this.track(this.context.createGain());
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(this.engineFilter);
    source.start(0, Math.random() * buffer.duration);
    return { rpm, source, gain };
  }

  private setupSynth(context: AudioContext) {
    if (!this.carBus) return;

    const noiseLength = context.sampleRate * 2;
    this.noiseBuffer = context.createBuffer(1, noiseLength, context.sampleRate);
    const noise = this.noiseBuffer.getChannelData(0);
    for (let index = 0; index < noise.length; index += 1) noise[index] = Math.random() * 2 - 1;

    const noiseLoop = this.trackSource(context.createBufferSource());
    noiseLoop.buffer = this.noiseBuffer;
    noiseLoop.loop = true;
    noiseLoop.start(0, Math.random() * 1.9);

    this.turboOscillator = this.trackSource(context.createOscillator());
    this.turboOscillator.type = "sine";
    this.turboOscillator.frequency.value = 2_000;
    this.turboFilter = this.track(context.createBiquadFilter());
    this.turboFilter.type = "bandpass";
    this.turboFilter.Q.value = 2.5;
    this.turboFilter.frequency.value = 3_000;
    this.turboGain = this.track(context.createGain());
    this.turboGain.gain.value = 0;

    const turboToneGain = this.track(context.createGain());
    turboToneGain.gain.value = 0.25;
    this.turboOscillator.connect(turboToneGain);
    turboToneGain.connect(this.turboGain);
    noiseLoop.connect(this.turboFilter);
    this.turboFilter.connect(this.turboGain);
    this.turboGain.connect(this.carBus);
    this.turboOscillator.start();

    this.whineOscillator = this.trackSource(context.createOscillator());
    this.whineOscillator.type = "sawtooth";
    this.whineFilter = this.track(context.createBiquadFilter());
    this.whineFilter.type = "bandpass";
    this.whineFilter.Q.value = 6;
    this.whineGain = this.track(context.createGain());
    this.whineGain.gain.value = 0;
    this.whineOscillator.connect(this.whineFilter);
    this.whineFilter.connect(this.whineGain);
    this.whineGain.connect(this.carBus);
    this.whineOscillator.start();
  }

  private updateSynth(dt: number, car: CarState, now: number) {
    if (!this.turboOscillator || !this.turboFilter || !this.turboGain || !this.whineOscillator || !this.whineFilter || !this.whineGain) return;

    const targetBoost = car.throttle > 0.55 && car.rpm > 3_200
      ? clamp((car.rpm - 3_000) / 3_500, 0, 1)
      : 0;
    this.boost += (targetBoost - this.boost) * Math.min(1, dt * (targetBoost > this.boost ? 1.8 : 4));

    ramp(this.turboOscillator.frequency, 1_500 + this.boost * 3_200 + car.rpm * 0.12, now, 0.05);
    ramp(this.turboFilter.frequency, 1_800 + this.boost * 2_600, now, 0.05);
    ramp(this.turboGain.gain, this.boost * this.boost * 0.05, now, 0.06);

    const whineFrequency = (car.rpm / 60) * 19;
    ramp(this.whineOscillator.frequency, whineFrequency, now, 0.03);
    ramp(this.whineFilter.frequency, whineFrequency, now, 0.03);
    const whineLevel = car.gear > 1
      ? (0.25 + 0.75 * this.throttleSmooth) * Math.min(1, car.speedKmh / 12) * 0.012
      : 0;
    ramp(this.whineGain.gain, whineLevel, now, 0.08);
  }

  private updateOneShots(car: CarState, now: number, dt: number) {
    this.throttlePeak = Math.max(car.throttle, this.throttlePeak - dt * 0.8);
    if (this.throttlePeak > 0.6 && car.throttle < 0.35 && this.boost > 0.35 && now - this.lastBov > 0.6) {
      this.playOneShot("bov", 0.5 * this.boost, 0.92 + Math.random() * 0.16);
      this.lastBov = now;
      this.boost *= 0.3;
    }

    if (this.previousThrottle > 0.82 && car.throttle < 0.14 && car.rpm > 5_000 && now - this.lastPop > 0.5) {
      const pop = `pop${1 + Math.floor(Math.random() * 4)}`;
      this.playOneShot(pop, 0.35, 0.85 + Math.random() * 0.3);
      this.lastPop = now;
    }
    this.previousThrottle = car.throttle;
  }

  private playOneShot(name: string, volume: number, playbackRate: number) {
    if (this.disposed || !this.ready || !this.carBus || this.sources.size >= 24) return;
    const buffer = this.oneShots.get(name);
    if (!buffer) return;

    const source = this.trackSource(this.context.createBufferSource());
    source.buffer = buffer;
    source.playbackRate.value = playbackRate;
    const gain = this.track(this.context.createGain());
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(this.carBus);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      this.sources.delete(source); this.nodes.delete(source); this.nodes.delete(gain);
    };
    source.start(this.context.currentTime);
  }
}

function blendWeights(samples: number[], rpm: number, weights: Float32Array) {
  weights.fill(0);
  if (rpm <= samples[0]!) {
    weights[0] = 1;
    return weights;
  }
  if (rpm >= samples[samples.length - 1]!) {
    weights[weights.length - 1] = 1;
    return weights;
  }

  for (let index = 0; index < samples.length - 1; index += 1) {
    if (rpm >= samples[index]! && rpm <= samples[index + 1]!) {
      const amount = (rpm - samples[index]!) / (samples[index + 1]! - samples[index]!);
      weights[index] = Math.cos(amount * Math.PI * 0.5);
      weights[index + 1] = Math.sin(amount * Math.PI * 0.5);
      break;
    }
  }
  return weights;
}

function ramp(parameter: AudioParam, value: number, now: number, timeConstant: number) {
  parameter.setTargetAtTime(value, now, timeConstant);
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
