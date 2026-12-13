import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudioSession } from '../src/audio/index.ts';
import { createTireLevelTracker, tireSlip } from '../src/audio/tires.ts';

const input = overrides => ({
  forwardSpeed: 18, lateralSpeed: 0, yawRate: 0, steer: 0,
  brake: 0, throttle: 0, surface: 'asphalt', ...overrides,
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
  connect(destination) { this.connections.push(destination); }
  disconnect() { this.connections = []; }
}
class FakeOscillator extends FakeNode {
  type = 'sine'; frequency = new FakeParam(); onended = null; stoppedAt = null;
  start() {}
  stop(when) { this.stoppedAt = when; }
}
class FakeGain extends FakeNode { gain = new FakeParam(); }
class FakeFilter extends FakeNode {
  type = 'lowpass'; frequency = new FakeParam(); Q = new FakeParam(); gain = new FakeParam();
}
class FakeBufferSource extends FakeNode {
  buffer = null; loop = false; onended = null;
  start() {}
  stop() {}
}
class FakeContext {
  currentTime = 0; sampleRate = 48000; destination = new FakeNode();
  oscillators = []; gains = []; filters = []; sources = []; closed = false;
  createOscillator() { const node = new FakeOscillator(); this.oscillators.push(node); return node; }
  createGain() { const node = new FakeGain(); this.gains.push(node); return node; }
  createBiquadFilter() { const node = new FakeFilter(); this.filters.push(node); return node; }
  createStereoPanner() { return { pan: new FakeParam(), connect() {}, disconnect() {} }; }
  createWaveShaper() { return { curve: null, oversample: 'none', connect() {}, disconnect() {} }; }
  createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
  createBufferSource() { const node = new FakeBufferSource(); this.sources.push(node); return node; }
  async resume() {}
  async suspend() {}
  async close() { this.closed = true; }
}

test('tire slip responds to drift, hard braking and fast cornering only', () => {
  assert.equal(tireSlip(input({})), 0);
  assert.equal(tireSlip(input({ forwardSpeed: 2, lateralSpeed: 3 })), 0);
  assert.ok(tireSlip(input({ lateralSpeed: 6 })) > .35);
  assert.ok(tireSlip(input({ forwardSpeed: 28, brake: 1 })) > .7);
  assert.ok(tireSlip(input({ forwardSpeed: 24, yawRate: 1.1, steer: 1 })) > .55);
  assert.ok(tireSlip(input({ forwardSpeed: 24, brake: .25 })) < .2);
});

test('squeal hysteresis avoids threshold chatter and soft surfaces stay silent', () => {
  const tracker = createTireLevelTracker();
  assert.equal(tracker.update(input({ lateralSpeed: 4 })).squeal, 0);
  assert.ok(tracker.update(input({ lateralSpeed: 7 })).squeal > 0);
  // Slip fell below the start threshold but not below the stop threshold.
  assert.ok(tracker.update(input({ lateralSpeed: 4.6 })).squeal > 0);
  assert.equal(tracker.update(input({ lateralSpeed: 1 })).squeal, 0);

  const grass = createTireLevelTracker();
  const levels = grass.update(input({ lateralSpeed: 9, surface: 'grass' }));
  assert.equal(levels.squeal, 0);
  assert.ok(levels.road > 0 && levels.road < createTireLevelTracker().update(input({})).road);
});

test('road and wind rush grow with speed and stay capped', () => {
  const tracker = createTireLevelTracker();
  const slow = tracker.update(input({ forwardSpeed: 5 }));
  const fast = tracker.update(input({ forwardSpeed: 34 }));
  assert.ok(fast.road > slow.road);
  assert.ok(fast.wind > slow.wind);
  assert.ok(fast.road <= 1 && fast.wind <= 1);
  assert.deepEqual(tracker.update(null), { squeal: 0, road: 0, wind: 0, slip: 0 });
});

test('tire voice waits for unlock, follows squeal and stops when not driving', () => {
  const context = new FakeContext();
  const session = createAudioSession({
    createVoice: () => { throw new Error('clip voices unused in this fixture'); },
    createEngineContext: () => context,
  });
  const drifting = input({ lateralSpeed: 8 });
  for (let i = 0; i < 5; i++) session.updateTires(drifting, 1 / 60);
  assert.equal(context.sources.length, 0, 'no nodes before a gesture');
  assert.ok(session.snapshot().tireSqueal > 0);
  session.unlock();
  for (let i = 0; i < 5; i++) session.updateTires(drifting, 1 / 60);
  assert.equal(context.sources.length, 3, 'road, wind and squeal-noise layers');
  assert.ok(context.gains.some(gain => gain.gain.value > 0 && gain.gain.value <= .08),
    'squeal/road gains stay under the conservative cap');
  session.updateTires(null, 1 / 60);
  assert.equal(session.snapshot().tireSqueal, 0);
  assert.ok(context.oscillators.every(oscillator => oscillator.stoppedAt !== null));
  session.dispose();
});
