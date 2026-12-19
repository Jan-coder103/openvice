import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUDIO_CLIPS, createAudioSession } from '../src/audio/index.ts';

const root = fileURLToPath(new URL('../', import.meta.url));

class FakeVoice {
  src = '';
  volume = 1;
  loop = false;
  currentTime = 0;
  preload = 'auto';
  paused = true;
  loads = 0;
  listeners = new Map();
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  load() { this.loads++; }
  removeAttribute(name) { if (name === 'src') this.src = ''; }
  addEventListener(name, callback) {
    const listeners = this.listeners.get(name) ?? new Set();
    listeners.add(callback); this.listeners.set(name, listeners);
  }
  removeEventListener(name, callback) { this.listeners.get(name)?.delete(callback); }
  finish() { for (const callback of this.listeners.get('ended') ?? []) callback(); }
}

function audioFixture() {
  const voices = [];
  const session = createAudioSession({ createVoice: () => {
    const voice = new FakeVoice(); voices.push(voice); return voice;
  } });
  return { session, voices };
}

test('F055 loops are lazy, idempotent and released when stopped', () => {
  const { session, voices } = audioFixture();
  session.setLoop('coast', 'waves', .5);
  assert.equal(voices.length, 0, 'media waits for an input gesture');
  session.unlock();
  assert.equal(voices.length, 1);
  assert.equal(voices[0].loop, true);
  assert.equal(voices[0].src, AUDIO_CLIPS.waves);
  assert.equal(voices[0].volume, .325);
  session.setLoop('coast', 'waves', .8);
  assert.equal(voices.length, 1, 'same loop updates instead of stacking');
  assert.equal(voices[0].volume, .52);
  session.setLoop('coast', null);
  assert.equal(session.snapshot().activeLoops, 0);
  assert.equal(voices[0].paused, true);
  assert.equal(voices[0].src, '');
  assert.equal(voices[0].loads, 1);
  session.dispose();
});

test('F055 one-shots overlap, respect master settings and release on end or dispose', () => {
  const { session, voices } = audioFixture();
  session.unlock();
  session.play('gunShot', .5);
  session.play('gunReload', .8);
  assert.equal(voices.length, 2);
  assert.equal(voices[0].loop, false);
  session.setVolume(.2);
  assert.equal(voices[0].volume, .1);
  assert.ok(Math.abs(voices[1].volume - .16) < 1e-12);
  session.setMuted(true);
  assert.deepEqual(voices.map(voice => voice.volume), [0, 0]);
  session.setMuted(false);
  assert.ok(Math.abs(voices[0].volume - .1) < 1e-12);
  assert.ok(Math.abs(voices[1].volume - .16) < 1e-12);
  voices[0].finish();
  assert.equal(session.snapshot().activeOneShots, 1);
  session.dispose();
  assert.equal(session.snapshot().activeOneShots, 0);
  assert.equal(voices[1].paused, true);
  assert.equal(voices[1].src, '');
});

test('F055 failed loops back off until another input gesture', async () => {
  const voices = [];
  let attempts = 0;
  const session = createAudioSession({ createVoice: () => {
    const voice = new FakeVoice();
    voice.play = () => ++attempts === 1 ? Promise.reject(new Error('media unavailable')) : Promise.resolve();
    voices.push(voice);
    return voice;
  } });
  session.setLoop('night', 'night', .1);
  session.unlock();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(session.snapshot().activeLoops, 0);
  for (let i = 0; i < 100; i++) session.setLoop('night', 'night', .1);
  assert.equal(voices.length, 1, 'a failed source does not churn at fixed-step frequency');
  session.unlock();
  assert.equal(voices.length, 2);
  assert.equal(session.snapshot().activeLoops, 1);
  session.dispose();
});

test('F055 voice counts stay bounded', () => {
  const { session, voices } = audioFixture();
  session.unlock();
  for (let i = 0; i < 10; i++) session.setLoop(`loop-${i}`, 'night', .1);
  for (let i = 0; i < 20; i++) session.play('gunReload');
  assert.equal(session.snapshot().activeLoops, 8);
  assert.equal(session.snapshot().activeOneShots, 12);
  assert.equal(voices.length, 20);
  session.dispose();
  assert.equal(voices.filter(voice => !voice.paused || voice.src !== '').length, 0);
});

test('F055 runtime cues resolve to reviewed assets and skip the multi-impact clip', async () => {
  const manifest = JSON.parse(await readFile(join(root, 'public/audio/manifest.json'), 'utf8'));
  const registered = new Set(manifest.assets.map(asset => `/${asset.path}`));
  for (const path of Object.values(AUDIO_CLIPS)) assert.ok(registered.has(path), path);
  assert.equal(Object.values(AUDIO_CLIPS).some(path => path.includes('bullet_impact')), false);
  assert.equal(AUDIO_CLIPS.gunReload, '/audio/effects/combat/gun_reload.mp3');
  assert.equal(AUDIO_CLIPS.explosion, '/audio/effects/impacts/explosion.wav');
  assert.equal(AUDIO_CLIPS.explosion2, '/audio/effects/impacts/explosion2.wav');
  assert.equal(AUDIO_CLIPS.rain, '/audio/ambience/weather/raining_background.mp3');
});

test('F074 pausing retains one voice per loop and resumes with changed audio settings', () => {
  const { session, voices } = audioFixture();
  session.unlock();
  session.setLoop('rain', 'rain', .3);
  assert.equal(voices[0].paused,false);
  session.setPaused(true);
  session.setVolume(.4);
  session.setMuted(true);
  session.setLoop('night','night',.2);
  assert.equal(voices.length,1);
  assert.equal(voices[0].paused,true);
  session.setPaused(false);
  assert.equal(voices[0].paused,false);
  assert.equal(voices[0].volume,0);
  assert.equal(voices.length,1);
  session.setMuted(false);
  assert.equal(voices[0].volume,.12);
  assert.equal(voices.length,2);
  session.dispose();
});

test('F096 media categories multiply master and update active shots without changing other effects', () => {
  const { session, voices } = audioFixture();
  session.setVolume(.5);
  session.setChannelVolumes({ footsteps: .2, engines: .3, siren: .4, shots: .6 });
  session.unlock();
  session.play('gunShot', .8);
  session.play('engineStartup', .8);
  session.play('carDoorOpening', .8);
  assert.deepEqual(voices.map(v => v.volume), [.24, .12, .4]);
  session.setChannelVolumes({ footsteps: 0, engines: 0, siren: 0, shots: 0 });
  assert.deepEqual(voices.map(v => v.volume), [0, 0, .4]);
  session.setMuted(true);
  session.setChannelVolumes({ footsteps: 1, engines: 1, siren: 1, shots: 1 });
  assert.deepEqual(voices.map(v => v.volume), [0, 0, 0]);
  session.setMuted(false);
  assert.deepEqual(voices.map(v => v.volume), [.4, .4, .4]);
  session.play('gunShot', .5);
  assert.equal(voices.at(-1).volume, .25, 'future shots use the current setting');
  const levels = session.getChannelVolumes(); levels.shots = 0;
  assert.equal(session.getChannelVolumes().shots, 1, 'caller cannot mutate session settings');
  session.dispose();
});

test('F114 explosion clip choice is random-seedable and distance gated', async () => {
  const { chooseExplosionClip, explosionGain, EXPLOSION_CLIPS } = await import('../src/audio/index.ts');
  assert.deepEqual([...EXPLOSION_CLIPS], ['explosion', 'explosion2']);
  assert.equal(chooseExplosionClip(() => 0), 'explosion');
  assert.equal(chooseExplosionClip(() => .49), 'explosion');
  assert.equal(chooseExplosionClip(() => .5), 'explosion2');
  assert.equal(chooseExplosionClip(() => .99), 'explosion2');
  assert.equal(explosionGain(0), 1);
  assert.ok(explosionGain(45) > 0 && explosionGain(45) < 1);
  assert.equal(explosionGain(90), 0);
});
