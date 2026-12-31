import test from 'node:test';
import assert from 'node:assert/strict';
import { createAtmosphereClock, createPauseGate } from '../src/gameplay/session-atmosphere.ts';
import { outdoorAtmosphere, outdoorWeather } from '../src/gameplay/weather.ts';

test('F147 atmosphere clock matches the shared weather schedule exactly', () => {
  const clock = createAtmosphereClock();
  assert.equal(clock.seconds, 0);
  assert.deepEqual(clock.weather, outdoorWeather(false, null, 0));
  let thunderEdges = 0;
  for (let i = 0; i < 60 * 240; i++) {
    if (clock.advance(1 / 60)) thunderEdges++;
    if (i % 1800 === 0) {
      assert.deepEqual(clock.weather, outdoorWeather(false, null, clock.seconds));
      assert.deepEqual(clock.atmosphere, outdoorAtmosphere(false, null, clock.seconds));
    }
  }
  assert.ok(Math.abs(clock.seconds - 240) < 1e-6);
  const disabled = createAtmosphereClock({ enabled: false });
  assert.equal(disabled.advance(10), null);
  assert.equal(disabled.seconds, 0);
  assert.equal(disabled.weather.precipitation, 0);
  const preset = createAtmosphereClock({ inspecting: true, preset: 'rain' });
  preset.advance(1);
  assert.equal(preset.weather.precipitation, 1);
});

test('F147 pause gate composes named boolean and predicate sources', () => {
  const gate = createPauseGate();
  assert.equal(gate.paused, false);
  gate.set('teleport', true);
  assert.equal(gate.paused, true);
  assert.equal(gate.isActive('teleport'), true);
  gate.set('teleport', false);
  let mapOpen = false;
  gate.set('minimap', () => mapOpen);
  assert.equal(gate.paused, false);
  mapOpen = true;
  assert.equal(gate.paused, true);
  assert.equal(gate.isActive('missing'), false);
});
