import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createAudioSession } from '../src/audio/index.ts';
import { ENGINE_SAMPLE_PATHS } from '../src/audio/sample-engine.ts';

class Param {
  value = 0;
  setTargetAtTime(value) { assert.ok(Number.isFinite(value)); this.value = value; }
  setValueAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value) { this.value = value; }
  cancelScheduledValues() {}
}
class Node {
  gain = new Param(); frequency = new Param(); Q = new Param(); playbackRate = new Param();
  threshold = new Param(); knee = new Param(); ratio = new Param(); attack = new Param(); release = new Param();
  connections = []; disconnected = false; started = false; stopped = false; loop = false; buffer = null;
  connect(node) { this.connections.push(node); }
  disconnect() { this.connections = []; this.disconnected = true; }
  start() { this.started = true; }
  stop(when = 0) { this.stopped = true; if (when <= 0) this.onended?.(); }
}
class Context {
  currentTime = 0; sampleRate = 22050; destination = new Node(); nodes = []; sources = []; oscillators = [];
  decodes = 0; suspended = false; closed = false;
  node() { const n = new Node(); this.nodes.push(n); return n; }
  createGain() { return this.node(); }
  createBiquadFilter() { return this.node(); }
  createDynamicsCompressor() { return this.node(); }
  createWaveShaper() { return this.node(); }
  createOscillator() { const n = this.node(); this.oscillators.push(n); return n; }
  createBufferSource() { const n = this.node(); this.sources.push(n); return n; }
  createBuffer(channels, length) { return { duration: length / this.sampleRate, getChannelData: () => new Float32Array(length) }; }
  async decodeAudioData(bytes) { this.decodes++; return { duration: 1, bytes }; }
  async resume() { this.suspended = false; }
  async suspend() { this.suspended = true; }
  async close() { this.closed = true; for (const n of this.nodes) if (n.stopped) n.onended?.(); }
}
// Read the shipped samples before exercising the asynchronous engine lifecycle.
const samples = new Map(await Promise.all(ENGINE_SAMPLE_PATHS.map(async path => {
  const bytes = await readFile(new URL(`../public${path}`, import.meta.url));
  return [path, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)];
})));

const settle = () => new Promise(resolve => setImmediate(resolve));
function fixture(t, fetcher) {
  const context = new Context();
  const requested = [];
  t.mock.method(globalThis, 'fetch', fetcher ?? (async url => {
    requested.push(url);
    const bytes = samples.get(url);
    assert.ok(bytes, `unexpected sample request: ${url}`);
    return { ok: true, arrayBuffer: async () => bytes.slice(0) };
  }));
  const session = createAudioSession({ createEngineContext: () => context, createVoice: () => { throw Error('unused'); } });
  t.after(() => session.dispose());
  const ready = async () => {
    // The fixture only uses promises on this path; flush them without polling disk I/O.
    await settle();
    assert.equal(session.snapshot().engineError, null);
    assert.equal(session.snapshot().engineVoices, 1);
  };
  return { context, requested, session, ready };
}

test('F095 default sample route covers every road profile and reuses decoded buffers', async t => {
  const { session, context, requested, ready } = fixture(t);
  session.startPlayerEngine('minivan');
  assert.equal(requested.length, 0, 'no downloads before unlock');
  assert.equal(context.nodes.length, 0);
  session.unlock();
  await ready();
  assert.deepEqual(new Set(requested), new Set(ENGINE_SAMPLE_PATHS));
  assert.equal(context.decodes, 16);
  for (const id of ['minivan', 'taxi', 'pickup', 'delivery-van', 'sport-bike']) {
    const previous = context.sources.filter(n => n.loop && !n.stopped);
    session.startPlayerEngine(id);
    await ready();
    if (id !== 'minivan') assert.ok(previous.every(n => n.stopped), 'switch stops previous loops');
    const loops = context.sources.filter(n => n.loop && !n.stopped);
    assert.equal(loops.length, 11, '10 samples and one turbo-noise loop');
    const idleRate = loops.at(-1).playbackRate.value;
    for (let i = 0; i < 120; i++) session.updatePlayerEngine({ speed: 28, throttle: 1, brake: 0 }, 1 / 60);
    assert.ok(loops.at(-1).playbackRate.value > idleRate);
    assert.equal(session.snapshot().playerEngine, 'samples');
    session.stopPlayerEngine();
    assert.equal(session.snapshot().playerEngine, null);
    assert.ok(loops.every(n => n.stopped && n.disconnected));
  }
  assert.equal(requested.length, 16);
  assert.equal(context.decodes, 16);
});

test('F095 craft use samples with hull/wind but no legacy engine partials or fake shifts', async t => {
  const { session, context, ready } = fixture(t);
  session.unlock();
  for (const kind of ['boat', 'plane', 'helicopter']) {
    const before = context.oscillators.length;
    session.updateCraft({ kind, speed: 0, throttle: 0 }, 1 / 60);
    await ready();
    assert.equal(context.oscillators.length - before, 2, 'only supplied turbo and whine synths');
    const loops = context.sources.filter(n => n.loop && !n.stopped);
    assert.equal(loops.length, 13, 'sample mixer plus hull/wind layers');
    session.updateCraft({ kind, speed: 20, throttle: 1 }, .1);
    assert.ok(context.sources.filter(n => !n.loop).length === 0, 'no simulated gearbox in craft');
    session.updateCraft(null, .1);
    assert.ok(loops.every(n => n.stopped));
  }
  session.dispose();
  assert.ok(context.closed);
});

test('F095 sample route shares volume, mute and pause and keeps NPC synth unchanged', async t => {
  const { session, context, ready } = fixture(t);
  session.unlock(); session.startPlayerEngine('pickup'); await ready();
  const master = context.nodes[0];
  session.setVolume(.3); assert.equal(master.gain.value, .3);
  session.setMuted(true); assert.equal(master.gain.value, 0);
  session.setMuted(false); assert.equal(master.gain.value, .3);
  session.setPaused(true); assert.equal(master.gain.value, 0); assert.equal(context.suspended, true);
  session.setVolume(.7); assert.equal(master.gain.value, 0);
  session.setPaused(false); assert.equal(master.gain.value, .7); assert.equal(context.suspended, false);
  const before = context.oscillators.length;
  session.updateTrafficEngines([6, 12, 20, 25, 50].map((distance, id) => ({ id: String(id), distance, speed: 10, vehicleId: 'minivan' })));
  assert.equal(context.oscillators.length - before, 3, 'one oscillator per NPC, capped at three');
  assert.equal(session.snapshot().engineVoices, 4);
  session.stopPlayerEngine(); assert.equal(session.snapshot().engineVoices, 3);
  session.dispose();
  assert.ok(context.nodes.every(n => n.disconnected));
});

test('F095 exit and scene stop during decoding cannot resurrect audio nodes', async t => {
  const { session, context } = fixture(t, async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
  let finish;
  const wait = new Promise(resolve => { finish = resolve; });
  context.decodeAudioData = async () => { await wait; return { duration: 1 }; };
  session.unlock(); session.startPlayerEngine('pickup');
  await settle();
  session.stopPlayerEngine(); session.startPlayerEngine('sport-bike');
  session.dispose(); const allocated = context.nodes.length;
  finish(); await settle(); await settle();
  assert.equal(context.nodes.length, allocated);
  assert.equal(context.sources.length, 0);
  assert.equal(session.snapshot().engineVoices, 0);
});

test('F095 loading failures are observable without enabling the legacy player engine', async t => {
  t.mock.method(console, 'warn', () => {});
  const { session, context } = fixture(t, async () => ({ ok: false }));
  session.unlock(); session.startPlayerEngine('pickup');
  await settle(); await settle();
  assert.match(session.snapshot().engineError, /Engine sample unavailable/);
  assert.equal(context.oscillators.length, 0);
  assert.equal(session.snapshot().engineVoices, 0);
});

test('F096 live category buses isolate samples, NPCs, footsteps and siren under master controls', async t => {
  const { session, context, ready } = fixture(t);
  const levels = { footsteps: .2, engines: .3, siren: .4, shots: .5 };
  session.setChannelVolumes(levels);
  assert.equal(context.nodes.length, 0, 'settings never unlock or allocate audio');
  session.unlock(); session.startPlayerEngine('pickup'); await ready();
  const master = context.nodes[0];
  const engineBus = context.nodes.find(n => n.connections.includes(master) && n.gain.value === .3);
  const reaches = (source, bus, seen = new Set()) => {
    if (source === bus) return true;
    if (seen.has(source)) return false;
    seen.add(source);
    return source.connections?.some(node => reaches(node, bus, seen)) ?? false;
  };
  assert.ok(context.sources.filter(n => n.buffer?.bytes).every(n => reaches(n, engineBus)));
  let before = context.oscillators.length;
  session.updateTrafficEngines([{ id: 'npc', vehicleId: 'minivan', distance: 5, speed: 10 }]);
  assert.ok(reaches(context.oscillators[before], engineBus));
  before = context.sources.length;
  session.updateFootsteps({ motion: 'walk', seconds: .04 * 1.3333 / 1.08, surface: 'sand' });
  session.updateFootsteps({ motion: 'walk', seconds: .06 * 1.3333 / 1.08, surface: 'sand' });
  const footBus = context.nodes.find(n => n.connections.includes(master) && n.gain.value === .2);
  assert.ok(reaches(context.sources[before], footBus));
  assert.equal(reaches(context.sources[before], engineBus), false);
  before = context.oscillators.length;
  session.updateSiren({ distance: 5, pan: 0 });
  const sirenBus = context.nodes.find(n => n.connections.includes(master) && n.gain.value === .4);
  assert.ok(reaches(context.oscillators[before], sirenBus));
  session.setPaused(true);
  session.setChannelVolumes({ ...levels, engines: 0, footsteps: .7 });
  assert.equal(master.gain.value, 0);
  assert.equal(engineBus.gain.value, 0); assert.equal(footBus.gain.value, .7); assert.equal(sirenBus.gain.value, .4);
  session.setPaused(false); assert.equal(master.gain.value, .65);
  session.setVolume(.25); assert.equal(master.gain.value, .25);
  session.dispose();
  assert.ok([engineBus, footBus, sirenBus].every(bus => bus.disconnected));
});
