import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudioSession } from '../src/audio/index.ts';
import {
  createImpactGate, impactDistanceGain, impactStrength, propImpactMaterial,
} from '../src/audio/impacts.ts';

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
  type = 'sine'; frequency = new FakeParam(); onended = null;
  start() {}
  stop() {}
}
class FakeGain extends FakeNode { gain = new FakeParam(); }
class FakeFilter extends FakeNode {
  type = 'lowpass'; frequency = new FakeParam(); Q = new FakeParam(); gain = new FakeParam();
}
class FakePanner extends FakeNode { pan = new FakeParam(); }
class FakeBufferSource extends FakeNode {
  buffer = null; loop = false; onended = null; started = false;
  start() { this.started = true; }
  stop() {}
}
class FakeContext {
  currentTime = 0; sampleRate = 48000; destination = new FakeNode();
  oscillators = []; gains = []; filters = []; panners = []; sources = []; closed = false;
  createOscillator() { const node = new FakeOscillator(); this.oscillators.push(node); return node; }
  createGain() { const node = new FakeGain(); this.gains.push(node); return node; }
  createBiquadFilter() { const node = new FakeFilter(); this.filters.push(node); return node; }
  createStereoPanner() { const node = new FakePanner(); this.panners.push(node); return node; }
  createWaveShaper() { return { curve: null, oversample: 'none', connect() {}, disconnect() {} }; }
  createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
  createBufferSource() { const node = new FakeBufferSource(); this.sources.push(node); return node; }
  async resume() {}
  async suspend() {}
  async close() { this.closed = true; }
}

test('impact strength and distance gain are bounded and monotonic', () => {
  assert.equal(impactStrength(1), 0);
  assert.ok(impactStrength(3) > 0);
  assert.ok(impactStrength(8) > impactStrength(3));
  assert.equal(impactStrength(30), 1);
  assert.equal(impactDistanceGain(0), 1);
  assert.ok(impactDistanceGain(10) > impactDistanceGain(40));
  assert.equal(impactDistanceGain(60), 0);
});

test('prop definitions map to crash materials', () => {
  assert.equal(propImpactMaterial('street-light'), 'metal');
  assert.equal(propImpactMaterial('traffic-light'), 'metal');
  assert.equal(propImpactMaterial('chain-fence'), 'metal');
  assert.equal(propImpactMaterial('rail-fence'), 'wood');
  assert.equal(propImpactMaterial('wheelie-bin'), 'plastic');
  assert.equal(propImpactMaterial('waste-bin'), 'plastic');
});

test('impact gate suppresses pile-up duplicates but lets a much harder hit through', () => {
  const gate = createImpactGate(.14);
  assert.equal(gate.accept(1, .3), true);
  assert.equal(gate.accept(1.05, .35), false);
  assert.equal(gate.accept(1.06, .8), true);
  assert.equal(gate.accept(1.3, .2), true);
});

test('impact synth respects unlock, material partials, pan and mute', () => {
  const context = new FakeContext();
  const session = createAudioSession({
    createVoice: () => { throw new Error('clip voices unused in this fixture'); },
    createEngineContext: () => context,
    random: () => .5,
  });
  const event = { speed: 8, material: 'metal', distance: 12, pan: -.45 };
  session.playImpact(event);
  assert.equal(session.snapshot().impacts, 0, 'no impact before a gesture');
  session.unlock();
  session.playImpact(event);
  assert.equal(session.snapshot().impacts, 1);
  assert.equal(context.panners.at(-1).pan.value, -.45);
  assert.ok(context.oscillators.some(oscillator => Math.abs(oscillator.frequency.value - 421) < 1),
    'street-light metal partial');
  // Same-step duplicate from another body is gated.
  session.playImpact(event);
  assert.equal(session.snapshot().impacts, 1);
  context.currentTime += .2;
  session.setMuted(true);
  session.playImpact({ ...event, material: 'wood' });
  assert.equal(session.snapshot().impacts, 1);
  session.dispose();
});
