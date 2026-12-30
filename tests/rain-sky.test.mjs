import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHASE_SECONDS, sampleDayNight } from '../src/rendering/day-night.ts';
import { rainSkyPalette } from '../src/rendering/rain-sky.ts';
import { FAST_RAIN_SSR } from '../src/rendering/rain-reflections.ts';

test('F073 the reflected sky has a cooler zenith, warmer dusk horizon and dim night', () => {
  const [, day, dusk, night] = [0, 1, 2, 3].map(phase => rainSkyPalette(sampleDayNight(phase * PHASE_SECONDS)));
  const redBlue = rgb => rgb[0] / rgb[2];
  assert.ok(redBlue(day.horizon) > redBlue(day.zenith));
  assert.ok(redBlue(dusk.horizon) > redBlue(day.horizon));
  assert.ok(night.strength < .4 * day.strength);
  assert.ok(night.zenith[2] > night.zenith[0]);
  assert.ok(night.zenith.every((channel, i) => channel * night.strength < day.zenith[i] * day.strength));
});

test('F073 all four outdoor phase transitions yield bounded reflection light', () => {
  for (let second = 0; second < 4 * PHASE_SECONDS; second += .25) {
    const { horizon, zenith, strength } = rainSkyPalette(sampleDayNight(second));
    assert.ok([...horizon, ...zenith, strength].every(channel => channel > 0 && channel < 1));
  }
});

test('F073 stronger water reflection retains a dimmer night and the existing SSR cost settings', () => {
  const day = rainSkyPalette(sampleDayNight(PHASE_SECONDS));
  const night = rainSkyPalette(sampleDayNight(3 * PHASE_SECONDS));
  assert.equal(day.strength, .28);
  assert.ok(Math.abs(night.strength - .084) < 1e-8);
  assert.equal(FAST_RAIN_SSR.intensity, .92);
  assert.equal(FAST_RAIN_SSR.resolutionScale, .5);
  assert.equal(FAST_RAIN_SSR.quality, .125);
  assert.equal(FAST_RAIN_SSR.maxDistance, 8);
  assert.equal(FAST_RAIN_SSR.thickness, .19);
});
