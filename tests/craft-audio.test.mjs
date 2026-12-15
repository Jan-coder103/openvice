import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudioSession } from '../src/audio/index.ts';
import { craftLevels } from '../src/audio/craft.ts';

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

test('boat profile chugs low and adds hull water only with speed', () => {
  const idle = craftLevels({ kind: 'boat', speed: 0, throttle: 0 });
  const underway = craftLevels({ kind: 'boat', speed: 9, throttle: 1 });
  assert.ok(idle.pulseHz < 45);
  assert.equal(idle.water, 0);
  assert.ok(underway.pulseHz > idle.pulseHz);
  assert.ok(underway.water > .08);
  assert.ok(underway.engine <= .5);
});

test('plane and helicopter profiles pulse faster and add wind, not water', () => {
  const boat = craftLevels({ kind: 'boat', speed: 9, throttle: 1 });
  const plane = craftLevels({ kind: 'plane', speed: 30, throttle: 1, grounded: false });
  const helicopter = craftLevels({ kind: 'helicopter', speed: 12, throttle: .6, verticalSpeed: 4 });
  assert.ok(plane.pulseHz > boat.pulseHz);
  assert.equal(plane.water, 0);
  assert.ok(plane.wind > boat.wind);
  assert.ok(helicopter.pulseHz > 28 && helicopter.wind > 0);
});

test('craft voice waits for unlock, switches kind and stops on exit', () => {
  const context = new FakeContext();
  const session = createAudioSession({
    createVoice: () => { throw new Error('clip voices unused in this fixture'); },
    createEngineContext: () => context,
    playerEngineMode: 'legacy',
  });
  session.updateCraft({ kind: 'boat', speed: 0, throttle: 0 }, 1 / 60);
  assert.equal(context.oscillators.length, 0, 'no nodes before a gesture');
  assert.equal(session.snapshot().craft, 'boat');
  session.unlock();
  assert.ok(context.oscillators.length >= 4, 'engine partials plus starter');
  assert.equal(context.sources.length, 2, 'water and wind noise layers');
  const boatOscillators = context.oscillators.length;
  session.updateCraft({ kind: 'plane', speed: 20, throttle: 1 }, 1 / 60);
  assert.equal(session.snapshot().craft, 'plane');
  assert.ok(context.oscillators.length > boatOscillators, 'plane voice replaces boat voice');
  session.updateCraft(null, 1 / 60);
  assert.equal(session.snapshot().craft, null);
  session.dispose();
  assert.equal(context.closed, true);
});
