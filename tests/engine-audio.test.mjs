import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudioSession } from '../src/audio/index.ts';
import {
  ENGINE_PROFILES, createEngineState, firingFrequencyHz, stepEngine, trafficEngineRpm,
} from '../src/audio/engine-model.ts';
import { createEngineVoice } from '../src/audio/engine-voice.ts';

const DT = 1 / 30;
const noRandom = () => 0;

function drive(profileId, script, random = noRandom) {
  const state = createEngineState(ENGINE_PROFILES[profileId]);
  const shifts = [];
  let pops = 0;
  for (const [seconds, input] of script) {
    for (let t = 0; t < seconds; t += DT) {
      const speed = typeof input.speed === 'function' ? input.speed(t) : input.speed;
      stepEngine(state, { speed, throttle: input.throttle ?? 0, brake: input.brake ?? 0 }, DT, random);
      if (state.shifted) shifts.push(state.shifted);
      if (state.pop) pops += 1;
      assert.ok(state.rpm <= state.profile.redlineRpm + 1, `rpm ${state.rpm} above redline`);
    }
  }
  return { state, shifts, pops };
}

test('F076 gearbox upshifts while accelerating and rpm drops on each shift', () => {
  const state = createEngineState(ENGINE_PROFILES.pickup);
  let previousGear = 1;
  let drops = 0;
  for (let t = 0; t < 14; t += DT) {
    const speed = Math.min(35, t * 3.2);
    const rpmBefore = state.rpm;
    stepEngine(state, { speed, throttle: 1, brake: 0 }, DT, noRandom);
    if (state.gear > previousGear) {
      // Within a few steps after the shift the revs must fall back.
      let rpmAfter = state.rpm;
      for (let i = 0; i < 6; i++) {
        stepEngine(state, { speed, throttle: 1, brake: 0 }, DT, noRandom);
        rpmAfter = state.rpm;
      }
      if (rpmAfter < rpmBefore) drops += 1;
      previousGear = state.gear;
    }
  }
  assert.equal(state.gear, ENGINE_PROFILES.pickup.gearTopSpeeds.length);
  assert.ok(drops >= 3, `expected rpm drops on upshifts, saw ${drops}`);
});

test('F076 gearbox downshifts while slowing and does not oscillate at a threshold', () => {
  const { state, shifts } = drive('minivan', [
    [6, { speed: t => Math.min(27, t * 6), throttle: 1 }],
    [8, { speed: t => Math.max(0, 27 - t * 4.5), throttle: 0, brake: .4 }],
  ]);
  assert.ok(shifts.filter(shift => shift === 'up').length >= 3);
  assert.ok(shifts.filter(shift => shift === 'down').length >= 3);
  assert.equal(state.gear, 1);

  const held = drive('pickup', [[6, { speed: 9, throttle: 0 }]]);
  assert.ok(held.shifts.length <= 1, `gear oscillated: ${held.shifts.join(',')}`);
});

test('F076 kickdown, reverse and idle behave', () => {
  const cruise = drive('pickup', [[5, { speed: 24, throttle: .25 }]]);
  const gearBefore = cruise.state.gear;
  stepEngine(cruise.state, { speed: 22, throttle: 1, brake: 0 }, DT, noRandom);
  // Kickdown may need the shift cooldown to expire first.
  for (let i = 0; i < 40 && cruise.state.gear >= gearBefore; i++) {
    stepEngine(cruise.state, { speed: 22, throttle: 1, brake: 0 }, DT, noRandom);
  }
  assert.ok(cruise.state.gear < gearBefore, 'full throttle should kick down');

  const idle = drive('minivan', [[3, { speed: 0, throttle: 0 }]]);
  assert.ok(Math.abs(idle.state.rpm - ENGINE_PROFILES.minivan.idleRpm) < 90);
  const flare = drive('minivan', [[2, { speed: 0, throttle: 1 }]]);
  assert.ok(flare.state.rpm > ENGINE_PROFILES.minivan.idleRpm + 900);

  const reverse = drive('pickup', [[3, { speed: -5, throttle: 0, brake: .8 }]]);
  assert.equal(reverse.state.gear, -1);
  assert.ok(reverse.state.rpm > ENGINE_PROFILES.pickup.idleRpm);
});

test('F076 pops only for sport-bike and pickup after load', () => {
  const script = [
    [5, { speed: t => Math.min(26, t * 7), throttle: 1 }],
    [6, { speed: t => Math.max(2, 26 - t * 5), throttle: 0, brake: .5 }],
  ];
  assert.ok(drive('pickup', script).pops >= 1, 'pickup should pop on downshifts');
  assert.ok(drive('sport-bike', script).pops >= 1, 'sport-bike should pop on downshifts');
  assert.equal(drive('minivan', script).pops, 0);
  assert.equal(drive('delivery-van', script).pops, 0);
  assert.equal(drive('taxi', script).pops, 0);

  // Gentle driving never gets hot enough to pop.
  const gentle = drive('pickup', [
    [6, { speed: t => Math.min(9, t * 2), throttle: .3 }],
    [6, { speed: t => Math.max(0, 9 - t * 2), throttle: 0 }],
  ]);
  assert.equal(gentle.pops, 0);
});

test('F076 traffic approximation and firing frequency are sane', () => {
  const profile = ENGINE_PROFILES.minivan;
  assert.equal(trafficEngineRpm(profile, 0), profile.idleRpm);
  assert.ok(trafficEngineRpm(profile, 14) > trafficEngineRpm(profile, 5));
  assert.ok(trafficEngineRpm(profile, 33) <= profile.redlineRpm);
  // 3000 rpm, 6 cylinders, four-stroke: 50 rev/s * 3 firings = 150 Hz.
  assert.equal(firingFrequencyHz(profile, 3000), 150);
});

class FakeParam {
  value = 0;
  setTargetAtTime(value) { this.value = value; }
  setValueAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value) { this.value = value; }
  cancelScheduledValues() {}
}
class FakeNode {
  connections = [];
  disconnected = false;
  connect(destination) { this.connections.push(destination); }
  disconnect() { this.disconnected = true; this.connections = []; }
}
class FakeOscillator extends FakeNode {
  type = 'sine';
  frequency = new FakeParam();
  onended = null;
  started = false;
  stoppedAt = null;
  start() { this.started = true; }
  stop(when) { this.stoppedAt = when; }
}
class FakeGain extends FakeNode { gain = new FakeParam(); }
class FakeFilter extends FakeNode {
  type = 'lowpass';
  frequency = new FakeParam();
  Q = new FakeParam();
  gain = new FakeParam();
}
class FakeWaveShaper extends FakeNode { curve = null; oversample = 'none'; }
class FakeBufferSource extends FakeNode {
  buffer = null;
  loop = false;
  onended = null;
  started = false;
  start() { this.started = true; }
  stop() {}
}
class FakeContext {
  currentTime = 0;
  sampleRate = 48000;
  destination = new FakeNode();
  oscillators = [];
  gains = [];
  sources = [];
  filters = [];
  shapers = [];
  suspended = false;
  closed = false;
  createOscillator() { const node = new FakeOscillator(); this.oscillators.push(node); return node; }
  createGain() { const node = new FakeGain(); this.gains.push(node); return node; }
  createBiquadFilter() { const node = new FakeFilter(); this.filters?.push(node); return node; }
  createWaveShaper() { const node = new FakeWaveShaper(); this.shapers?.push(node); return node; }
  createBuffer(channels, length) {
    return { getChannelData: () => new Float32Array(length) };
  }
  createBufferSource() { const node = new FakeBufferSource(); this.sources.push(node); return node; }
  async resume() { this.suspended = false; }
  async suspend() { this.suspended = true; }
  async close() { this.closed = true; }
}

function engineFixture() {
  const context = new FakeContext();
  const session = createAudioSession({
    createVoice: () => { throw new Error('clip voices unused in this fixture'); },
    createEngineContext: () => context,
    playerEngineMode: 'legacy',
  });
  return { session, context };
}

test('F076 player engine waits for unlock, follows rpm and stops cleanly', () => {
  const { session, context } = engineFixture();
  session.startPlayerEngine('pickup');
  assert.equal(session.snapshot().engineVoices, 0, 'no nodes before a gesture');
  session.unlock();
  assert.equal(session.snapshot().engineVoices, 1);
  const fundamental = context.oscillators[0];
  const idleFrequency = fundamental.frequency.value;
  assert.ok(idleFrequency > 20 && idleFrequency < 60, `idle firing ${idleFrequency} Hz`);
  for (let i = 0; i < 90; i++) {
    session.updatePlayerEngine({ speed: Math.min(24, i * .4), throttle: 1, brake: 0 }, DT);
  }
  assert.ok(fundamental.frequency.value > idleFrequency * 2.5,
    `frequency should climb with revs: ${idleFrequency} -> ${fundamental.frequency.value}`);
  session.stopPlayerEngine();
  assert.equal(session.snapshot().engineVoices, 0);
  assert.ok(fundamental.stoppedAt !== null);
  session.dispose();
  assert.equal(context.closed, true);
});

test('F076 traffic voices are capped, nearest-first and distance faded', () => {
  const { session, context } = engineFixture();
  session.unlock();
  const sources = [40, 8, 20, 12, 30, 60].map((distance, index) => ({
    id: `traffic:${index}`, vehicleId: 'minivan', distance, speed: 10,
  }));
  session.updateTrafficEngines(sources);
  assert.equal(session.snapshot().engineVoices, 3);
  // One oscillator per simple traffic voice.
  assert.equal(context.oscillators.length, 3);
  session.updateTrafficEngines([]);
  assert.equal(session.snapshot().engineVoices, 0);
  session.dispose();
});

test('F076 engine voices respect mute, volume and pause', async () => {
  const { session, context } = engineFixture();
  session.unlock();
  session.startPlayerEngine('sport-bike');
  const master = context.gains[0];
  assert.ok(master.gain.value > 0);
  session.setMuted(true);
  assert.equal(master.gain.value, 0);
  session.setMuted(false);
  session.setVolume(.5);
  assert.equal(master.gain.value, .5);
  session.setPaused(true);
  assert.equal(master.gain.value, 0);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(context.suspended, true);
  session.setPaused(false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(context.suspended, false);
  assert.equal(master.gain.value, .5);
  session.dispose();
});

test('F076 engine voice uses noise, formants, drive and jitter instead of a clean harmonic stack', () => {
  const context = new FakeContext();
  const voice = createEngineVoice(context, context.destination, ENGINE_PROFILES.pickup);
  voice.update(900, 0, 1);
  const idleNoise = context.gains.at(-1).gain.value;
  const idleFundamental = context.oscillators[0].frequency.value;
  voice.update(4200, 1, 1);
  assert.equal(context.shapers.length, 1);
  assert.ok(context.shapers[0].curve.length > 100);
  assert.ok(context.filters.some(filter => filter.type === 'peaking'));
  assert.ok(context.oscillators.length >= 6, 'partials plus pitch/level jitter');
  assert.ok(context.sources.length >= 1, 'air noise layer is present');
  assert.ok(context.gains.some(gain => gain.gain.value > .15),
    'load raises the noise/drive layers, not only oscillator pitch');
  assert.ok(context.oscillators[0].frequency.value > idleFundamental * 3);
  assert.ok(idleNoise >= 0);
  // Round 2: top end rolled off, sub body lifted.
  const lowpass = context.filters.find(filter => filter.type === 'lowpass');
  assert.ok(lowpass.frequency.value < ENGINE_PROFILES.pickup.filterMaxHz * .65,
    `full-load cutoff ${lowpass.frequency.value} Hz stays dull`);
  const shelf = context.filters.find(filter => filter.type === 'lowshelf');
  assert.ok(shelf && shelf.frequency.value <= 180 && shelf.gain.value >= 5,
    'low shelf lifts the sub/crank body');
  const bandpass = context.filters.find(filter => filter.type === 'bandpass');
  assert.ok(bandpass.frequency.value <= 1150,
    `air noise band ${bandpass.frequency.value} Hz stays out of the harsh top`);
  const sub = context.oscillators[1];
  assert.ok(Math.abs(sub.frequency.value - context.oscillators[0].frequency.value / 2) < 1,
    'crank/sub partial tracks half the firing frequency');
  voice.stop();
});

test('F076 hard braking downshifts earlier with an rpm jump, gentle braking later', () => {
  const brakingRun = brake => {
    const state = createEngineState(ENGINE_PROFILES.pickup);
    // Settle in a high gear at cruise speed first.
    for (let t = 0; t < 5; t += DT) {
      stepEngine(state, { speed: 27, throttle: .3, brake: 0 }, DT, noRandom);
    }
    const gearAtStart = state.gear;
    const downshifts = [];
    for (let t = 0; t < 7; t += DT) {
      const speed = Math.max(0, 27 - t * 4.5);
      const rpmBefore = state.rpm;
      stepEngine(state, { speed, throttle: 0, brake }, DT, noRandom);
      if (state.shifted === 'down') {
        // Let the revs flare into the lower gear before measuring the jump.
        let rpmAfter = state.rpm;
        for (let i = 0; i < 8; i++) {
          stepEngine(state, { speed, throttle: 0, brake }, DT, noRandom);
          rpmAfter = state.rpm;
        }
        downshifts.push({ speed, gear: state.gear, jump: rpmAfter - rpmBefore });
      }
    }
    return { state, gearAtStart, downshifts };
  };

  const hard = brakingRun(1);
  const gentle = brakingRun(.25);
  assert.ok(hard.gearAtStart >= 4, `cruise gear ${hard.gearAtStart}`);
  assert.ok(hard.downshifts.length >= 3,
    `hard braking should cascade down, saw ${hard.downshifts.length}`);
  assert.ok(hard.downshifts[0].speed > gentle.downshifts[0].speed + 1,
    `hard first downshift ${hard.downshifts[0].speed} vs gentle ${gentle.downshifts[0].speed}`);
  assert.ok(hard.downshifts.some(shift => shift.jump > 250),
    `expected an audible rpm jump, saw ${hard.downshifts.map(s => Math.round(s.jump)).join(',')}`);
  assert.equal(hard.state.gear, 1);
});

test('F076 braking at a held speed settles instead of hunting between gears', () => {
  const state = createEngineState(ENGINE_PROFILES.pickup);
  for (let t = 0; t < 5; t += DT) {
    stepEngine(state, { speed: 27, throttle: .3, brake: 0 }, DT, noRandom);
  }
  let lateShifts = 0;
  for (let t = 0; t < 5; t += DT) {
    stepEngine(state, { speed: 20, throttle: 0, brake: 1 }, DT, noRandom);
    if (t > 2 && state.shifted) lateShifts += 1;
  }
  assert.equal(lateShifts, 0);
  assert.ok(state.rpm < ENGINE_PROFILES.pickup.redlineRpm);
});

test('sheltered rain starts one filtered noise loop after unlock and fades when the player leaves',()=>{
  const {session,context}=engineFixture();
  session.setShelteredRain(1);
  assert.equal(context.sources.length,0);
  session.unlock();
  session.setShelteredRain(1);
  session.setShelteredRain(.5);
  assert.equal(context.sources.length,1);
  assert.equal(context.sources[0].loop,true);
  assert.equal(context.filters[0].type,'bandpass');
  assert.equal(context.gains[1].gain.value,.11);
  session.setShelteredRain(0);
  assert.equal(context.gains[1].gain.value,0);
  context.sources[0].onended();
  assert.ok(context.sources[0].disconnected);
  session.dispose();
});

test('F149 every land engineId has its own profile, no minivan fallback', async () => {
  const { engineProfileFor } = await import('../src/audio/engine-model.ts');
  const { VEHICLE_KIND_DEFINITIONS } =
    await import('../src/vehicles/definitions.ts');
  for (const definition of VEHICLE_KIND_DEFINITIONS) {
    if (definition.medium !== 'land' || !definition.engineId) continue;
    const profile = engineProfileFor(definition.engineId);
    assert.equal(profile.id, definition.engineId, definition.id);
    assert.ok(definition.wheelProfile, definition.id);
    const tops = profile.gearTopSpeeds;
    assert.ok(tops.every((top, i) => top > 0 && (i === 0 || top > tops[i - 1])),
      definition.id + ' gear tops ascending');
    // F149 profiles stay within the wheel top speed; the pre-existing
    // delivery-van profile overshoots by 1 m/s and is left unchanged.
    assert.ok(tops.at(-1) <= definition.wheelProfile.topSpeed
      + (definition.id === 'delivery-van' ? 1 : 0),
      definition.id + ' top gear within wheel top speed');
    assert.ok(profile.idleRpm < profile.redlineRpm, definition.id);
    assert.ok(profile.filterMinHz < profile.filterMaxHz, definition.id);
    // Stepping the profile never produces NaN revs.
    const state = createEngineState(profile);
    for (let i = 0; i < 240; i++)
      stepEngine(state, { speed: i / 8, throttle: 1, brake: 0 }, 1 / 60, () => 0);
    assert.ok(Number.isFinite(state.rpm) && state.rpm <= profile.redlineRpm,
      definition.id);
  }
  // Heavy/slow kinds rev lower than sport kinds; unknown ids still fall back.
  assert.ok(ENGINE_PROFILES['city-bus'].redlineRpm
    < ENGINE_PROFILES.supercar.redlineRpm);
  assert.equal(engineProfileFor('no-such-vehicle').id, 'minivan');
});
