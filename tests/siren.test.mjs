import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudioSession } from '../src/audio/index.ts';
import { SIREN_NEAR_GAIN, SIREN_RANGE_METRES, sirenGain, sirenPan } from '../src/audio/siren.ts';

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
class FakePanner extends FakeNode { pan = new FakeParam(); }
class FakeContext {
  currentTime = 0; sampleRate = 48000; destination = new FakeNode();
  oscillators = []; gains = []; filters = []; panners = []; closed = false;
  createOscillator() { const node = new FakeOscillator(); this.oscillators.push(node); return node; }
  createGain() { const node = new FakeGain(); this.gains.push(node); return node; }
  createBiquadFilter() { const node = new FakeFilter(); this.filters.push(node); return node; }
  createStereoPanner() { const node = new FakePanner(); this.panners.push(node); return node; }
  createWaveShaper() { return { curve: null, oversample: 'none', connect() {}, disconnect() {} }; }
  createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
  createBufferSource() {
    return { buffer: null, loop: false, onended: null, start() {}, stop() {}, connect() {}, disconnect() {} };
  }
  async resume() {}
  async suspend() {}
  async close() { this.closed = true; }
}

test('siren gain falls with distance and cuts off completely at 30 metres', () => {
  assert.equal(SIREN_RANGE_METRES, 30);
  assert.equal(sirenGain(0), SIREN_NEAR_GAIN);
  assert.ok(sirenGain(5) > sirenGain(15));
  assert.ok(sirenGain(15) > sirenGain(25));
  assert.ok(sirenGain(29.9) > 0);
  assert.equal(sirenGain(30), 0);
  assert.equal(sirenGain(80), 0);
  assert.equal(sirenGain(Number.NaN), 0);
  assert.equal(sirenPan(-4), -1);
  assert.equal(sirenPan(.35), .35);
  assert.equal(sirenPan(4), 1);
});

test('siren voice waits for unlock, pans, and stops beyond range or when inactive', () => {
  const context = new FakeContext();
  const session = createAudioSession({
    createVoice: () => { throw new Error('clip voices unused in this fixture'); },
    createEngineContext: () => context,
  });
  session.updateSiren({ distance: 10, pan: -.6 });
  assert.equal(context.oscillators.length, 0, 'no nodes before a gesture');
  assert.ok(session.snapshot().sirenGain > 0);
  session.unlock();
  assert.equal(context.oscillators.length, 3);
  assert.equal(context.panners.at(-1).pan.value, -.6);
  const nearGain = session.snapshot().sirenGain;
  session.updateSiren({ distance: 24, pan: .8 });
  assert.ok(session.snapshot().sirenGain < nearGain);
  assert.equal(context.panners.at(-1).pan.value, .8);
  session.updateSiren({ distance: 30, pan: 0 });
  assert.equal(session.snapshot().sirenGain, 0);
  assert.ok(context.oscillators.every(oscillator => oscillator.stoppedAt !== null));
  session.updateSiren(null);
  session.dispose();
  assert.equal(context.closed, true);
});
