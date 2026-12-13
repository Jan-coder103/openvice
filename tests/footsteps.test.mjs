import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudioSession } from '../src/audio/index.ts';
import {
  createFootstepPhaseTracker, createFootstepSynth, footstepPhase,
} from '../src/audio/footsteps.ts';

function collect(motion, secondsList, surface = 'concrete') {
  const tracker = createFootstepPhaseTracker();
  const events = [];
  for (const seconds of secondsList) {
    tracker.update({ motion, seconds, surface }, event => events.push(event));
  }
  return events;
}

test('footsteps trigger at walk and run gait contact phases', () => {
  const walkSeconds = phase => phase * 1.3333 / 1.08;
  const walk = collect('walk', [0, walkSeconds(.04), walkSeconds(.06), walkSeconds(.54),
    walkSeconds(.56), walkSeconds(1.06)]);
  assert.deepEqual(walk.map(event => [event.side, event.phase]),
    [['left', .05], ['right', .55], ['left', .05]]);
  assert.ok(Math.abs(footstepPhase('walk', walkSeconds(.55)) - .55) < 1e-9);

  const runSeconds = phase => phase * .9333;
  const run = collect('run', [0, runSeconds(.1), runSeconds(.11), runSeconds(.6),
    runSeconds(.61)]);
  assert.deepEqual(run.map(event => [event.side, event.phase]),
    [['left', .105], ['right', .605]]);
});

test('footsteps stay silent while idle and reseed on motion changes', () => {
  const tracker = createFootstepPhaseTracker();
  const events = [];
  const emit = event => events.push(event);
  tracker.update({ motion: 'idle', seconds: 10 }, emit);
  tracker.update({ motion: 'walk', seconds: 10 }, emit);
  tracker.update({ motion: 'walk', seconds: 10.01 }, emit);
  tracker.update({ motion: 'idle', seconds: 10.02 }, emit);
  tracker.update({ motion: 'run', seconds: 10.03 }, emit);
  tracker.update({ motion: 'run', seconds: 10.04 }, emit);
  assert.equal(events.length, 0);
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
  type = 'sine'; frequency = new FakeParam(); onended = null; started = false;
  start() { this.started = true; }
  stop() {}
}
class FakeGain extends FakeNode { gain = new FakeParam(); }
class FakeFilter extends FakeNode {
  type = 'lowpass'; frequency = new FakeParam(); Q = new FakeParam(); gain = new FakeParam();
}
class FakeWaveShaper extends FakeNode { curve = null; oversample = 'none'; }
class FakeBufferSource extends FakeNode {
  buffer = null; loop = false; onended = null; started = false;
  start() { this.started = true; }
  stop() {}
}
class FakeContext {
  currentTime = 0; sampleRate = 48000; destination = new FakeNode();
  oscillators = []; gains = []; sources = []; filters = []; closed = false;
  createOscillator() { const node = new FakeOscillator(); this.oscillators.push(node); return node; }
  createGain() { const node = new FakeGain(); this.gains.push(node); return node; }
  createBiquadFilter() { const node = new FakeFilter(); this.filters.push(node); return node; }
  createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
  createBufferSource() { const node = new FakeBufferSource(); this.sources.push(node); return node; }
  async resume() {}
  async suspend() {}
  async close() { this.closed = true; }
}

test('procedural footsteps respect unlock, mute and pause without a sample loop', () => {
  const context = new FakeContext();
  const session = createAudioSession({
    createVoice: () => { throw new Error('clip voices unused in this fixture'); },
    createEngineContext: () => context,
    random: () => .5,
  });
  const walkAt = phase => phase * 1.3333 / 1.08;
  session.updateFootsteps({ motion: 'walk', seconds: walkAt(.04), surface: 'sand' });
  session.updateFootsteps({ motion: 'walk', seconds: walkAt(.06), surface: 'sand' });
  assert.equal(session.snapshot().footsteps, 0, 'no steps before a gesture');
  session.unlock();
  session.updateFootsteps({ motion: 'walk', seconds: walkAt(.54), surface: 'sand' });
  session.updateFootsteps({ motion: 'walk', seconds: walkAt(.56), surface: 'sand' });
  assert.equal(session.snapshot().footsteps, 1);
  assert.equal(context.sources.length, 1);
  assert.equal(context.oscillators.length, 1);
  assert.ok(context.filters[0].frequency.value < 400, 'sand is softer than concrete');

  session.setMuted(true);
  session.updateFootsteps({ motion: 'walk', seconds: walkAt(1.04), surface: 'concrete' });
  session.updateFootsteps({ motion: 'walk', seconds: walkAt(1.06), surface: 'concrete' });
  assert.equal(session.snapshot().footsteps, 1, 'muted contacts do not queue up');
  session.setMuted(false);
  session.setPaused(true);
  session.updateFootsteps({ motion: 'walk', seconds: walkAt(1.54), surface: 'concrete' });
  session.updateFootsteps({ motion: 'walk', seconds: walkAt(1.56), surface: 'concrete' });
  assert.equal(session.snapshot().footsteps, 1, 'paused contacts do not queue up');
  session.dispose();
  assert.equal(context.closed, true);
});

test('footstep surfaces are dull, with dirt and grass dullest', () => {
  const bandFor = surface => {
    const context = new FakeContext();
    const synth = createFootstepSynth(context, context.destination, { random: () => .5 });
    synth.trigger({ motion: 'walk', side: 'left', surface, phase: .05 });
    // Bandpass first, then the extra lowpass that keeps the scuff from hissing.
    assert.equal(context.filters[0].type, 'bandpass');
    assert.equal(context.filters[1].type, 'lowpass');
    assert.ok(context.filters[1].frequency.value < context.filters[0].frequency.value * 2);
    return context.filters[0].frequency.value;
  };
  const asphalt = bandFor('asphalt');
  const concrete = bandFor('concrete');
  const wood = bandFor('wood');
  const dirt = bandFor('dirt');
  const grass = bandFor('grass');
  const sand = bandFor('sand');
  assert.ok(asphalt < 550 && concrete < 550, 'hard ground stays below the old bright band');
  assert.ok(asphalt > wood && wood > dirt && dirt > grass && grass > sand,
    `surface order ${[asphalt, wood, dirt, grass, sand].join(' > ')}`);
});
