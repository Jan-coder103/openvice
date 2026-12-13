import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudioSession } from '../src/audio/index.ts';
import { createPlayerFeedbackTracker } from '../src/audio/player-feedback.ts';

const DT = 1 / 60;
const sample = overrides => ({ locomotion: 'walking', moving: false, y: .93, ...overrides });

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

test('entering water splashes, swimming strokes repeat, leaving splashes softly', () => {
  const tracker = createPlayerFeedbackTracker();
  assert.deepEqual(tracker.update(sample({}), DT), []);
  const entry = tracker.update(sample({ locomotion: 'swimming', moving: true, y: .35 }), DT);
  assert.equal(entry.length, 1);
  assert.equal(entry[0].kind, 'splash');
  let strokes = 0;
  for (let i = 0; i < 180; i++) {
    strokes += tracker.update(sample({ locomotion: 'swimming', moving: true, y: .35 }), DT)
      .filter(event => event.kind === 'swim').length;
  }
  assert.ok(strokes >= 3 && strokes <= 4, `swim strokes ${strokes}`);
  const exit = tracker.update(sample({}), DT);
  assert.equal(exit[0].kind, 'splash');
  assert.ok(exit[0].strength < entry[0].strength);
});

test('landing fires once after a real fall, not while walking or seated', () => {
  const tracker = createPlayerFeedbackTracker();
  tracker.update(sample({ y: 3 }), DT);
  assert.deepEqual(tracker.update(sample({ y: 2.9 }), DT), []);
  assert.deepEqual(tracker.update(sample({ y: 2.75 }), DT), []);
  assert.deepEqual(tracker.update(sample({ y: 2.74 }), DT), []);
  const landing = tracker.update(sample({ y: 2.74 }), DT);
  assert.equal(landing.length, 1);
  assert.equal(landing[0].kind, 'land');
  assert.ok(landing[0].strength >= .25);
  assert.deepEqual(tracker.update(sample({ y: 2.74 }), DT), []);

  const seated = createPlayerFeedbackTracker();
  seated.update(sample({ locomotion: 'seated', y: 8 }), DT);
  assert.deepEqual(seated.update(sample({ y: .93 }), DT), [],
    'leaving a vehicle is not a landing thump');
});

test('feedback synth respects unlock and hurt is throttled', () => {
  const context = new FakeContext();
  const session = createAudioSession({
    createVoice: () => { throw new Error('clip voices unused in this fixture'); },
    createEngineContext: () => context,
    random: () => .5,
  });
  session.updatePlayerFeedback(sample({}), DT);
  session.updatePlayerFeedback(sample({ locomotion: 'swimming', moving: true, y: .35 }), DT);
  assert.equal(session.snapshot().playerFeedback, 0, 'no splash before a gesture');
  session.unlock();
  session.updatePlayerFeedback(sample({}), DT);
  assert.equal(session.snapshot().playerFeedback, 1, 'soft exit splash after unlock');
  session.playPlayerHurt(12);
  session.playPlayerHurt(12);
  assert.equal(session.snapshot().playerFeedback, 2, 'second hurt inside the throttle is dropped');
  context.currentTime += .4;
  session.setMuted(true);
  session.playPlayerHurt(12);
  assert.equal(session.snapshot().playerFeedback, 2);
  session.dispose();
});
