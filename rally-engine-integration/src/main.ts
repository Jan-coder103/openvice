import "./style.css";

type PedalState = {
  throttle: number;
  brake: number;
};

type CarState = PedalState & {
  speedKmh: number;
  rpm: number;
  gear: number;
  shifting: number;
  limiter: boolean;
};

type EngineLoop = {
  rpm: number;
  source: AudioBufferSourceNode;
  gain: GainNode;
};

const MAX_RPM = 7_200;
const IDLE_RPM = 1_300;
const MAX_GEAR = 5;
const GEAR_TOP_SPEED = [0, 55, 94, 137, 180, 225];
const ON_RPM = [3_000, 3_500, 4_500, 5_500, 6_500, 7_200];
const OFF_RPM = [3_800, 5_000, 6_500];
const SVG_NS = "http://www.w3.org/2000/svg";
const GAUGE_CENTER = { x: 160, y: 140 };
const GAUGE_RADIUS = 109;

const byId = <T extends Element>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing UI element: #${id}`);
  return element as unknown as T;
};

const speedValue = byId<HTMLElement>("speed-value");
const rpmValue = byId<HTMLElement>("rpm-value");
const gearValue = byId<HTMLElement>("gear-value");
const rpmZone = byId<HTMLElement>("rpm-zone");
const rpmTrack = byId<SVGPathElement>("rpm-track");
const rpmProgress = byId<SVGPathElement>("rpm-progress");
const rpmTicks = byId<SVGGElement>("rpm-ticks");
const rpmNeedle = byId<SVGGElement>("rpm-needle");
const rpmLive = byId<HTMLElement>("rpm-live");
const audioStatus = byId<HTMLElement>("audio-status");
const soundToggle = byId<HTMLButtonElement>("sound-toggle");
const soundLabel = byId<HTMLElement>("sound-label");
const throttlePedal = byId<HTMLButtonElement>("throttle-pedal");
const brakePedal = byId<HTMLButtonElement>("brake-pedal");

const state: CarState = {
  throttle: 0,
  brake: 0,
  speedKmh: 0,
  rpm: IDLE_RPM,
  gear: 1,
  shifting: 0,
  limiter: false,
};

let pointerThrottle = false;
let pointerBrake = false;
let keyThrottle = false;
let keyBrake = false;
let lastFrame = performance.now();

function pointOnGauge(progress: number, radius: number) {
  const angle = ((225 - 270 * progress) * Math.PI) / 180;
  return {
    x: GAUGE_CENTER.x + Math.cos(angle) * radius,
    y: GAUGE_CENTER.y - Math.sin(angle) * radius,
  };
}

function gaugePath(radius: number) {
  const start = pointOnGauge(0, radius);
  const end = pointOnGauge(1, radius);
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 1 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function buildGauge() {
  const path = gaugePath(GAUGE_RADIUS);
  rpmTrack.setAttribute("d", path);
  rpmProgress.setAttribute("d", path);

  for (let index = 0; index <= 16; index += 1) {
    const progress = index / 16;
    const major = index % 2 === 0;
    const outer = pointOnGauge(progress, 114);
    const inner = pointOnGauge(progress, major ? 97 : 103);
    const tick = document.createElementNS(SVG_NS, "line");
    tick.setAttribute("x1", inner.x.toFixed(2));
    tick.setAttribute("y1", inner.y.toFixed(2));
    tick.setAttribute("x2", outer.x.toFixed(2));
    tick.setAttribute("y2", outer.y.toFixed(2));
    tick.setAttribute("class", major ? "gauge-tick major" : "gauge-tick");
    rpmTicks.append(tick);

    if (major) {
      const position = pointOnGauge(progress, 78);
      const label = document.createElementNS(SVG_NS, "text");
      label.setAttribute("x", position.x.toFixed(2));
      label.setAttribute("y", position.y.toFixed(2));
      label.setAttribute("class", "gauge-label");
      label.textContent = String(index / 2);
      rpmTicks.append(label);
    }
  }
}

class EngineAudio {
  private context: AudioContext | null = null;
  private initialization: Promise<void> | null = null;
  private ready = false;
  private muted = false;
  private master: GainNode | null = null;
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

  get isMuted() {
    return this.muted;
  }

  async start() {
    if (!this.initialization) {
      this.initialization = this.initialize();
    }
    await this.initialization;
    if (this.context?.state === "suspended") await this.context.resume();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (!this.context || !this.master) return;
    this.master.gain.setTargetAtTime(muted ? 0 : 0.82, this.context.currentTime, 0.06);
  }

  async toggle() {
    const wasReady = this.ready;
    await this.start();
    if (wasReady) this.setMuted(!this.muted);
  }

  gearShift() {
    this.playOneShot("gear", 0.48, 0.9 + Math.random() * 0.2);
  }

  update(dt: number, car: CarState) {
    if (!this.ready || !this.context || !this.engineFilter || !this.engineGain) return;

    const now = this.context.currentTime;
    const rpm = Math.max(800, car.rpm);
    const throttleTarget = car.throttle * (car.shifting > 0.02 ? 0.1 : 1);
    const smoothing = throttleTarget > this.throttleSmooth ? 12 : 5;
    this.throttleSmooth += (throttleTarget - this.throttleSmooth) * (1 - Math.exp(-dt * smoothing));
    const throttle = this.throttleSmooth;
    const idleBlend = clamp(1 - (rpm - 1_500) / 1_300, 0, 1);
    const onWeights = blendWeights(ON_RPM, rpm);
    const offWeights = blendWeights(OFF_RPM, rpm);
    const limiterPulse = car.limiter ? 0.55 + 0.45 * Math.sin(this.clock * 90) : 1;

    this.onLoops.forEach((loop, index) => {
      ramp(loop.gain.gain, onWeights[index] * (1 - idleBlend) * (0.35 + 0.65 * throttle) * limiterPulse, now, 0.03);
      ramp(loop.source.playbackRate, clamp((rpm / loop.rpm), 0.45, 2.4), now, 0.02);
    });
    this.offLoops.forEach((loop, index) => {
      ramp(loop.gain.gain, offWeights[index] * (1 - idleBlend) * (1 - throttle) * 0.85, now, 0.06);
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
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) throw new Error("Dieser Browser unterstützt Web Audio nicht.");

    const context = new AudioContextConstructor();
    this.context = context;

    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    limiter.connect(context.destination);

    this.master = context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.82;
    this.master.connect(limiter);

    this.carBus = context.createGain();
    this.carBus.gain.value = 1;
    this.carBus.connect(this.master);

    this.engineFilter = context.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.value = 2_600;
    this.engineGain = context.createGain();
    this.engineGain.gain.value = 0.72;
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.carBus);

    this.setupSynth(context);

    const onBuffers = await Promise.all(
      ON_RPM.map((rpm) => this.loadBuffer(`/audio/mittel/on_${rpm}.wav`)),
    );
    const offBuffers = await Promise.all(
      OFF_RPM.map((rpm) => this.loadBuffer(`/audio/mittel/off_${rpm}.wav`)),
    );
    const idleBuffer = await this.loadBuffer("/audio/mittel/idle.wav");
    this.onLoops = onBuffers.map((buffer, index) => this.createLoop(buffer, ON_RPM[index]));
    this.offLoops = offBuffers.map((buffer, index) => this.createLoop(buffer, OFF_RPM[index]));
    this.idleLoop = this.createLoop(idleBuffer, 1_500);

    const effects = ["gear", "bov", "pop1", "pop2", "pop3", "pop4"];
    const effectBuffers = await Promise.all(
      effects.map((effect) => this.loadBuffer(`/audio/sfx/${effect}.mp3`)),
    );
    effects.forEach((effect, index) => this.oneShots.set(effect, effectBuffers[index]));
    this.ready = true;
  }

  private async loadBuffer(path: string) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Audio-Datei nicht verfügbar: ${path}`);
    const data = await response.arrayBuffer();
    if (!this.context) throw new Error("AudioContext wurde geschlossen.");
    return this.context.decodeAudioData(data);
  }

  private createLoop(buffer: AudioBuffer, rpm: number): EngineLoop {
    if (!this.context || !this.engineFilter) throw new Error("Audio ist noch nicht bereit.");
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = 0;
    source.loopEnd = buffer.duration;

    const gain = this.context.createGain();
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

    const noiseLoop = context.createBufferSource();
    noiseLoop.buffer = this.noiseBuffer;
    noiseLoop.loop = true;
    noiseLoop.start(0, Math.random() * 1.9);

    this.turboOscillator = context.createOscillator();
    this.turboOscillator.type = "sine";
    this.turboOscillator.frequency.value = 2_000;
    this.turboFilter = context.createBiquadFilter();
    this.turboFilter.type = "bandpass";
    this.turboFilter.Q.value = 2.5;
    this.turboFilter.frequency.value = 3_000;
    this.turboGain = context.createGain();
    this.turboGain.gain.value = 0;

    const turboToneGain = context.createGain();
    turboToneGain.gain.value = 0.25;
    this.turboOscillator.connect(turboToneGain);
    turboToneGain.connect(this.turboGain);
    noiseLoop.connect(this.turboFilter);
    this.turboFilter.connect(this.turboGain);
    this.turboGain.connect(this.carBus);
    this.turboOscillator.start();

    this.whineOscillator = context.createOscillator();
    this.whineOscillator.type = "sawtooth";
    this.whineFilter = context.createBiquadFilter();
    this.whineFilter.type = "bandpass";
    this.whineFilter.Q.value = 6;
    this.whineGain = context.createGain();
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
    if (!this.context || !this.carBus) return;
    const buffer = this.oneShots.get(name);
    if (!buffer) return;

    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = playbackRate;
    const gain = this.context.createGain();
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(this.carBus);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(this.context.currentTime);
  }
}

function blendWeights(samples: number[], rpm: number) {
  const weights = new Float32Array(samples.length);
  if (rpm <= samples[0]) {
    weights[0] = 1;
    return weights;
  }
  if (rpm >= samples[samples.length - 1]) {
    weights[weights.length - 1] = 1;
    return weights;
  }

  for (let index = 0; index < samples.length - 1; index += 1) {
    if (rpm >= samples[index] && rpm <= samples[index + 1]) {
      const amount = (rpm - samples[index]) / (samples[index + 1] - samples[index]);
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

const audio = new EngineAudio();

function updateAudioLabel() {
  soundToggle.setAttribute("aria-pressed", String(audio.isReady && !audio.isMuted));
  soundToggle.classList.toggle("is-on", audio.isReady && !audio.isMuted);
  soundLabel.textContent = audio.isReady
    ? audio.isMuted ? "TON EIN" : "TON AUS"
    : "TON STARTEN";
  audioStatus.textContent = audio.isReady
    ? audio.isMuted ? "Audio stummgeschaltet" : "Originalsamples aktiv"
    : "Audio startet bei der ersten Eingabe";
}

function startAudio() {
  void audio.start().then(updateAudioLabel).catch((error: unknown) => {
    audioStatus.textContent = "Audio konnte nicht geladen werden";
    console.warn("Audio-Initialisierung fehlgeschlagen", error);
  });
}

soundToggle.addEventListener("click", async () => {
  try {
    await audio.toggle();
    updateAudioLabel();
  } catch (error) {
    audioStatus.textContent = "Audio konnte nicht geladen werden";
    console.warn("Audio-Initialisierung fehlgeschlagen", error);
  }
});

function bindPedal(button: HTMLButtonElement, setHeld: (held: boolean) => void) {
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    setHeld(true);
    startAudio();
  });
  button.addEventListener("pointerup", () => setHeld(false));
  button.addEventListener("pointercancel", () => setHeld(false));
  button.addEventListener("lostpointercapture", () => setHeld(false));
}

bindPedal(throttlePedal, (held) => { pointerThrottle = held; });
bindPedal(brakePedal, (held) => { pointerBrake = held; });

const gasKeys = new Set(["KeyW", "ArrowUp", "Space"]);
const brakeKeys = new Set(["KeyS", "ArrowDown"]);

document.addEventListener("keydown", (event) => {
  if (gasKeys.has(event.code)) {
    event.preventDefault();
    keyThrottle = true;
    startAudio();
  } else if (brakeKeys.has(event.code)) {
    event.preventDefault();
    keyBrake = true;
    startAudio();
  }
});

document.addEventListener("keyup", (event) => {
  if (gasKeys.has(event.code)) keyThrottle = false;
  if (brakeKeys.has(event.code)) keyBrake = false;
});

window.addEventListener("blur", clearPedals);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearPedals();
});

function clearPedals() {
  pointerThrottle = false;
  pointerBrake = false;
  keyThrottle = false;
  keyBrake = false;
}

function shiftGear(nextGear: number) {
  if (nextGear === state.gear) return;
  const downshift = nextGear < state.gear;
  state.gear = nextGear;
  if (downshift) {
    // Match engine speed to the shorter gear immediately: an audible rev jump.
    state.rpm = clamp(
      IDLE_RPM + (state.speedKmh / GEAR_TOP_SPEED[nextGear]) * (MAX_RPM - IDLE_RPM),
      IDLE_RPM,
      MAX_RPM,
    );
  }
  state.shifting = 0.24;
  audio.gearShift();
}

function simulate(dt: number) {
  state.throttle = pointerThrottle || keyThrottle ? 1 : 0;
  state.brake = pointerBrake || keyBrake ? 1 : 0;
  state.shifting = Math.max(0, state.shifting - dt);

  const speed = state.speedKmh;
  const roadRpm = IDLE_RPM + (speed / GEAR_TOP_SPEED[state.gear]) * (MAX_RPM - IDLE_RPM);
  if (state.gear < MAX_GEAR && roadRpm > 6_750 && speed > GEAR_TOP_SPEED[state.gear] * 0.78) {
    shiftGear(state.gear + 1);
  } else if (
    state.gear > 1 &&
    state.shifting === 0 &&
    roadRpm < 4_000 &&
    speed < GEAR_TOP_SPEED[state.gear - 1] * 0.82
  ) {
    shiftGear(state.gear - 1);
  }

  const currentRoadRpm = IDLE_RPM + (speed / GEAR_TOP_SPEED[state.gear]) * (MAX_RPM - IDLE_RPM);
  const clutchEngagement = clamp(speed / 10, 0, 1);
  const freeRevRpm = IDLE_RPM + state.throttle * 3_850;
  const targetRpm = freeRevRpm * (1 - clutchEngagement) + currentRoadRpm * clutchEngagement;
  state.rpm += (targetRpm - state.rpm) * (1 - Math.exp(-dt * 5));

  const torqueCurve = 0.78 + 0.22 * Math.sin(clamp((state.rpm - 900) / 6_300, 0, 1) * Math.PI);
  const shiftCut = state.shifting > 0 ? 0.2 : 1;
  const speedMs = speed / 3.6;
  const engineForce = state.throttle * 6.4 * torqueCurve * shiftCut;
  const aerodynamicDrag = 0.15 + 0.00072 * speedMs * speedMs;
  const engineBrake = state.throttle === 0 ? 0.35 : 0;
  const deceleration = state.brake * 9.5;
  const acceleration = engineForce - aerodynamicDrag - engineBrake - deceleration;

  const nextSpeedMs = Math.max(0, speedMs + acceleration * dt);
  state.speedKmh = Math.min(nextSpeedMs * 3.6, GEAR_TOP_SPEED[state.gear]);
  state.limiter = state.rpm >= MAX_RPM - 100 && state.throttle > 0.5;
}

function render() {
  const speed = Math.round(state.speedKmh);
  const rpm = Math.round(state.rpm / 10) * 10;
  speedValue.textContent = String(speed).padStart(3, "0");
  rpmValue.textContent = rpm.toLocaleString("de-DE");
  gearValue.textContent = String(state.gear);

  const progress = clamp(rpm / 8_000, 0, 1);
  const length = rpmProgress.getTotalLength();
  rpmProgress.style.strokeDasharray = `${length * progress} ${length}`;
  const angle = 225 - 270 * progress;
  rpmNeedle.setAttribute("transform", `rotate(${90 - angle} 160 140)`);
  rpmZone.textContent = rpm < 2_400 ? "LEERLAUF" : rpm < 5_800 ? "POWERBAND" : "REDLINE";
  rpmLive.classList.toggle("hot", rpm >= 5_800);

  const throttleAmount = state.throttle * 100;
  const brakeAmount = state.brake * 100;
  byId<HTMLElement>("throttle-value").textContent = String(throttleAmount);
  byId<HTMLElement>("brake-value").textContent = String(brakeAmount);
  byId<HTMLElement>("throttle-meter").style.width = `${throttleAmount}%`;
  byId<HTMLElement>("brake-meter").style.width = `${brakeAmount}%`;
  throttlePedal.classList.toggle("is-active", state.throttle > 0);
  brakePedal.classList.toggle("is-active", state.brake > 0);
  throttlePedal.setAttribute("aria-pressed", String(state.throttle > 0));
  brakePedal.setAttribute("aria-pressed", String(state.brake > 0));
}

function frame(now: number) {
  const dt = clamp((now - lastFrame) / 1_000, 0, 0.05);
  lastFrame = now;
  simulate(dt);
  render();
  audio.update(dt, state);
  requestAnimationFrame(frame);
}

buildGauge();
render();
requestAnimationFrame(frame);
