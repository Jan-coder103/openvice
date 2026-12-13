import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudioSession } from '../src/audio/index.ts';
import {
  blockedByPlayerObstacle, createBlockedHonkTracker,
} from '../src/audio/honk.ts';

const DT = 1 / 30;
const blocked = (id, distance = 8) => ({ id, blocked: true, distance, pan: 0 });

function run(tracker, seconds, candidates) {
  const events = [];
  for (let t = 0; t < seconds; t += DT) {
    const event = tracker.update(DT, candidates);
    if (event) events.push({ at: t + DT, ...event });
  }
  return events;
}

test('blocked car honks after 3 s, then every 4 s until free', () => {
  const tracker = createBlockedHonkTracker();
  const events = run(tracker, 12, [blocked('traffic:1')]);
  assert.equal(events.length, 3, `honks at ${events.map(e => e.at.toFixed(2)).join(', ')}`);
  assert.ok(events[0].at >= 3 && events[0].at < 3.1, `first honk at ${events[0].at}`);
  assert.ok(Math.abs(events[1].at - events[0].at - 4) < .1);
  assert.ok(Math.abs(events[2].at - events[1].at - 4) < .1);

  // Freeing the lane resets the timer; a fresh block waits the full 3 s.
  run(tracker, 1, [{ id: 'traffic:1', blocked: false, distance: 8, pan: 0 }]);
  assert.equal(run(tracker, 2.9, [blocked('traffic:1')]).length, 0);
  assert.equal(run(tracker, .2, [blocked('traffic:1')]).length, 1);
});

test('only the nearest blocked car honks, others are staggered', () => {
  const tracker = createBlockedHonkTracker();
  const events = run(tracker, 3.05, [blocked('far', 30), blocked('near', 6)]);
  assert.equal(events.length, 1);
  assert.equal(events[0].id, 'near');
  // The far car is still due but waits out the global gap.
  const later = run(tracker, 1.5, [blocked('far', 30), blocked('near', 6)]);
  assert.equal(later.length, 1);
  assert.equal(later[0].id, 'far');
  // Out of earshot never honks.
  assert.equal(run(createBlockedHonkTracker(), 5, [blocked('distant', 80)]).length, 0);
});

test('only player obstacles close ahead in the lane provoke a honk', () => {
  const pose = { x: 0, z: 0 };
  const direction = { dx: 0, dz: 1 };
  const player = { x: 0, z: 5, halfWidth: .45, halfLength: .5, honk: true };
  assert.equal(blockedByPlayerObstacle(pose, direction, [player]), true);
  // Props, police and queued traffic carry no honk tag and stay silent.
  assert.equal(blockedByPlayerObstacle(pose, direction,
    [{ ...player, honk: undefined }]), false);
  // Beside the lane or far ahead is not blocking.
  assert.equal(blockedByPlayerObstacle(pose, direction,
    [{ ...player, x: 4 }]), false);
  assert.equal(blockedByPlayerObstacle(pose, direction,
    [{ ...player, z: 12 }]), false);
  assert.equal(blockedByPlayerObstacle(pose, direction,
    [{ ...player, z: -5 }]), false);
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
  type = 'sine'; frequency = new FakeParam(); onended = null;
  start() {}
  stop() {}
}
class FakeGain extends FakeNode { gain = new FakeParam(); }
class FakeFilter extends FakeNode {
  type = 'lowpass'; frequency = new FakeParam(); Q = new FakeParam(); gain = new FakeParam();
}
class FakePanner extends FakeNode { pan = new FakeParam(); }
class FakeContext {
  currentTime = 0; sampleRate = 48000; destination = new FakeNode();
  oscillators = []; gains = []; filters = []; panners = []; closed = false;
  createOscillator() { const n = new FakeOscillator(); this.oscillators.push(n); return n; }
  createGain() { const n = new FakeGain(); this.gains.push(n); return n; }
  createBiquadFilter() { const n = new FakeFilter(); this.filters.push(n); return n; }
  createStereoPanner() { const n = new FakePanner(); this.panners.push(n); return n; }
  createWaveShaper() { return { curve: null, oversample: 'none', connect() {}, disconnect() {} }; }
  createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
  createBufferSource() {
    return { buffer: null, loop: false, onended: null, start() {}, stop() {}, connect() {}, disconnect() {} };
  }
  async resume() {}
  async suspend() {}
  async close() { this.closed = true; }
}

test('horn synth respects unlock and mute, with distance gain and pan', () => {
  const context = new FakeContext();
  const session = createAudioSession({
    createVoice: () => { throw new Error('clip voices unused in this fixture'); },
    createEngineContext: () => context,
  });
  const candidate = [{ id: 'traffic:1', blocked: true, distance: 10, pan: .6 }];
  for (let t = 0; t < 4; t += DT) session.updateBlockedHorns(candidate, DT);
  assert.equal(session.snapshot().horns, 0, 'no honk before a gesture');
  session.unlock();
  for (let t = 0; t < 2.9; t += DT) session.updateBlockedHorns(candidate, DT);
  assert.equal(session.snapshot().horns, 0, 'still inside the 3 s grace');
  for (let t = 0; t < .2; t += DT) session.updateBlockedHorns(candidate, DT);
  assert.equal(session.snapshot().horns, 1);
  assert.ok(context.oscillators.some(o => o.frequency.value === 392), 'dual-tone horn');
  assert.ok(context.oscillators.some(o => o.frequency.value === 494), 'dual-tone horn');
  assert.equal(context.panners.at(-1).pan.value, .6);
  session.setMuted(true);
  for (let t = 0; t < 8; t += DT) session.updateBlockedHorns(candidate, DT);
  assert.equal(session.snapshot().horns, 1, 'muted honks do not queue up');
  session.dispose();
});
