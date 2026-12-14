import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three/webgpu';
import { CLEAR_ATMOSPHERE, outdoorAtmosphere, outdoorWeather } from '../src/gameplay/weather.ts';
import { ATMOSPHERE_CLEAR_RADIUS, createAtmosphereLayer } from '../src/rendering/atmosphere.ts';
import { createThunderVoice } from '../src/audio/thunder.ts';

test('F089 regional weather allows isolated lightning and delayed thunder only in selected showers', () => {
  const flashes = [], thunder = [];
  let previous = CLEAR_ATMOSPHERE, episodes = 0, dryFog = false;
  for (let frame = 0; frame < 60 * 378 * 4; frame++) {
    const seconds = frame / 60;
    const weather = outdoorWeather(false, null, seconds);
    const air = outdoorAtmosphere(false, 'storm', seconds);
    assert.ok(air.fog >= 0 && air.fog <= 1 && air.lightning >= 0 && air.lightning <= 1);
    if (weather.phase !== 'shower') assert.equal(air.lightning + air.thunder, 0);
    if (weather.phase === 'dry' && air.fog > .5) dryFog = true;
    if (weather.phase === 'shower' && outdoorWeather(false, null, Math.max(0, seconds - 1 / 60)).phase !== 'shower') episodes++;
    if (air.lightning > 0 && !previous.lightning) flashes.push(seconds);
    if (air.thunder > 0 && !previous.thunder) thunder.push(seconds);
    previous = air;
  }
  assert.ok(dryFog);
  assert.ok(flashes.length > 0 && flashes.length < episodes, JSON.stringify(flashes));
  assert.equal(flashes.length, thunder.length);
  for (let i = 0; i < flashes.length; i++) {
    assert.ok(thunder[i] - flashes[i] >= .6 && thunder[i] - flashes[i] <= 1.4);
    if (i) assert.ok(flashes[i] - flashes[i - 1] > 45);
  }
  assert.deepEqual(outdoorAtmosphere(true, 'cycle', 20), CLEAR_ATMOSPHERE);
  assert.deepEqual(outdoorAtmosphere(true, 'fog', 0), CLEAR_ATMOSPHERE);
  assert.equal(outdoorAtmosphere(true, 'fog', 4).fog, 1);
  assert.deepEqual(outdoorAtmosphere(true, 'fog', 24), CLEAR_ATMOSPHERE);
});

test('F089 atmospheric quality and reduced motion update the same no-draw shader node', () => {
  const scene = new Scene(), atmosphere = createAtmosphereLayer(scene);
  const original = scene.fogNode;
  assert.ok(original);
  const weather = { fog: 1, lightning: 1, thunder: 0 };
  atmosphere.update(weather, { x: 218, z: -16 }, 'high', 0, false);
  const peak = atmosphere.snapshot();
  assert.equal(peak.clearRadius, ATMOSPHERE_CLEAR_RADIUS);
  assert.ok(peak.clearRadius >= 12);
  assert.ok(peak.flash > 0 && peak.flash <= .15);
  atmosphere.update(weather, { x: 221, z: -14 }, 'low', 1, true);
  assert.ok(atmosphere.snapshot().fog < peak.fog);
  assert.ok(atmosphere.snapshot().far >= peak.far);
  assert.equal(atmosphere.snapshot().flash, 0);
  assert.equal(scene.fogNode, original);
  assert.equal(scene.children.length, 0);
  atmosphere.dispose();
  assert.equal(scene.fogNode, null);
});

test('F089 one bounded thunder voice reuses the supplied buffer and disconnects on stop', () => {
  let stopped = 0, released = 0, ended = 0, starts = 0;
  const levels = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime(value) { levels.push(value); } });
  const node = () => ({ connect() {}, disconnect() { released++; } });
  const context = {
    currentTime: 7,
    createGain: () => ({ ...node(), gain: param() }),
    createBiquadFilter: () => ({ ...node(), frequency: param(), Q: param() }),
    createBuffer() { assert.fail('cached noise must not allocate another buffer'); },
    createBufferSource: () => ({ ...node(), start() { starts++; }, stop() { stopped++; } }),
  };
  const voice = createThunderVoice(context, node(), .7, { buffer: {} }, () => { ended++; });
  assert.equal(starts, 1);
  assert.equal(stopped, 1); // Scheduled natural fade-out.
  assert.equal(levels.at(-1), 0);
  voice.stop();
  voice.stop();
  assert.equal(stopped, 2);
  assert.equal(released, 3);
  assert.equal(ended, 1);
});
