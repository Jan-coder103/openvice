import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRY_WEATHER, outdoorSurfaceWater, outdoorWeather, sampleSurfaceWater, sampleWeather } from '../src/gameplay/weather.ts';
import { createRainLayer } from '../src/rendering/rain.ts';
import { Scene } from 'three/webgpu';

test('F073 showers ramp in, leave wet asphalt behind, and dry again', () => {
  assert.deepEqual(sampleWeather(0), DRY_WEATHER);
  assert.deepEqual(sampleWeather(57.99), DRY_WEATHER);
  assert.equal(sampleWeather(59.5).precipitation, .5);
  assert.ok(sampleWeather(60).asphaltWetness < sampleWeather(62).asphaltWetness);
  assert.deepEqual(sampleWeather(70), {phase:'shower', precipitation:1, asphaltWetness:1});
  assert.equal(sampleWeather(81).asphaltWetness, 1);
  assert.ok(sampleWeather(81).precipitation < .5);
  assert.deepEqual(sampleWeather(82), {phase:'drying', precipitation:0, asphaltWetness:1});
  assert.equal(sampleWeather(96).asphaltWetness, .5);
  assert.deepEqual(sampleWeather(110), DRY_WEATHER);
  assert.equal(sampleWeather(205).precipitation, 1);
  assert.deepEqual(sampleWeather(378 + 70), sampleWeather(70));
  for (const invalid of [-1, NaN, Infinity]) assert.throws(() => sampleWeather(invalid));
});

test('F073 forced rain references are isolated from regular gameplay', () => {
  assert.equal(outdoorWeather(false,'rain',0), DRY_WEATHER);
  assert.equal(outdoorWeather(true,'rain',999).precipitation, 1);
  assert.equal(outdoorWeather(true,'drying',0).phase, 'drying');
  assert.equal(outdoorWeather(true,'ending',1.5).precipitation, 0);
  assert.equal(outdoorWeather(true,'ordinary',70), DRY_WEATHER);
});

test('F073 rain recycles a single bounded buffer and releases scene resources', () => {
  const scene = new Scene(), rain = createRainLayer(scene);
  const object = scene.children[0], position = object.geometry.getAttribute('position');
  assert.equal(object.visible,false);
  rain.update({x:-200, y:0, z:300}, 12, 1, 'high');
  assert.equal(rain.count(), 360);
  assert.equal(object.geometry.drawRange.count, 720);
  assert.ok([...position.array].every(Number.isFinite));
  rain.update({x:200, y:0, z:-300}, 12.1, 1, 'low');
  assert.equal(rain.count(), 128);
  assert.equal(object.geometry.getAttribute('position'), position);
  rain.update({x:0, y:0, z:0}, 15, 0, 'high');
  assert.equal(object.visible, false);
  let disposed = 0;
  object.geometry.addEventListener('dispose',() => disposed++);
  object.material.addEventListener('dispose',() => disposed++);
  rain.dispose();
  rain.dispose();
  assert.equal(disposed, 2);
  assert.equal(scene.children.length, 0);
});

test('F073 surface water builds during rain, holds 30 seconds, then fades over three', () => {
  assert.equal(sampleSurfaceWater(57).opacity, 0);
  assert.ok(sampleSurfaceWater(61).opacity > 0 && sampleSurfaceWater(61).opacity < 1);
  const surface = sampleSurfaceWater(81);
  assert.equal(surface.opacity, 1);
  assert.equal(sampleWeather(112).precipitation, 0);
  assert.equal(sampleWeather(112).asphaltWetness, 0);
  assert.deepEqual(sampleSurfaceWater(112), surface);
  assert.deepEqual(sampleSurfaceWater(113.5), { opacity: .5, seed: surface.seed });
  assert.equal(sampleSurfaceWater(115).opacity, 0);
  assert.notEqual(sampleSurfaceWater(204).seed, surface.seed);
});

test('F073 surface water keeps its seed across the weather cycle seam', () => {
  const full = sampleSurfaceWater(344);
  assert.equal(full.opacity, 1);
  assert.deepEqual(sampleSurfaceWater(378), full);
  assert.deepEqual(sampleSurfaceWater(381.5), { opacity: .5, seed: full.seed });
  assert.equal(sampleSurfaceWater(383).opacity, 0);
  assert.notEqual(sampleSurfaceWater(448).seed, full.seed);
  assert.equal(outdoorSurfaceWater(false, 'rain', 0).opacity, 0);
  assert.equal(outdoorSurfaceWater(true, 'ending', 31).opacity, 1);
  assert.equal(outdoorSurfaceWater(true, 'ending', 32.5).opacity, .5);
  assert.equal(outdoorSurfaceWater(true, 'ending', 34).opacity, 0);
});
