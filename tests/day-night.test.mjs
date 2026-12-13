import test from 'node:test';
import assert from 'node:assert/strict';
import { DirectionalLight } from 'three/webgpu';
import {
  chooseDayNight, DAY_LENGTH_SECONDS, LIGHT_PHASES, PHASE_SECONDS, sampleDayNight, TRANSITION_SECONDS,
} from '../src/rendering/day-night.ts';
import { planShadowWindow, SHADOW_PLAN } from '../src/rendering/shadow-plan.ts';
import { createSunShadow } from '../src/rendering/shadows.ts';
import { terrainFacing } from '../src/rendering/terrain-light.ts';

const view = { min: { x: -18, z: -16 }, max: { x: 18, z: 20 } };
const delta = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const elevation = d => Math.asin(d.y) * 180 / Math.PI;

test('F049 gives each phase two minutes including one transition at its end', () => {
  assert.equal(TRANSITION_SECONDS, 2);
  assert.equal(PHASE_SECONDS, 120);
  assert.equal(DAY_LENGTH_SECONDS, 480);
  for (const [index, phase] of LIGHT_PHASES.entries()) {
    const from = index * PHASE_SECONDS, start = sampleDayNight(from);
    assert.equal(start.phase, phase);
    assert.equal(start.transition, 0);
    for (const offset of [1, 60, 117, 118]) assert.equal(sampleDayNight(from + offset), start);
    assert.equal(sampleDayNight(from + 119).transition, .5);
    assert.equal(sampleDayNight(from + 120).phase, LIGHT_PHASES[(index + 1) % 4]);
  }
  assert.equal(sampleDayNight(-1).transition, .5);
  assert.equal(sampleDayNight(480), sampleDayNight(0));
  assert.equal(sampleDayNight(480 * 500 + 240), sampleDayNight(240));
  assert.throws(() => sampleDayNight(Infinity));
});

test('lighting and every projected shadow direction blend continuously across all four boundaries', () => {
  const positions = LIGHT_PHASES.map((_, phase) => sampleDayNight(phase * 120).direction);
  assert.ok(elevation(positions[0]) < 22 && elevation(positions[2]) < 22);
  assert.ok(elevation(positions[1]) > 45);
  assert.ok(new Set(positions.map(v => JSON.stringify(v))).size === 4);
  for (const boundary of [120, 240, 360, 480]) {
    const left = sampleDayNight(boundary - .001), right = sampleDayNight(boundary);
    assert.ok(delta(left.direction, right.direction) < .00001);
    assert.ok(Math.abs(left.shadowStrength - right.shadowStrength) < .00001);
    for (let frame = 0; frame <= 120; frame++) {
      const current = sampleDayNight(boundary - 2 + frame / 60);
      assert.ok(Math.abs(Math.hypot(...Object.values(current.direction)) - 1) < 1e-10);
      assert.ok(elevation(current.direction) >= SHADOW_PLAN.minElevationDegrees);
      const window = planShadowWindow(view, current.direction);
      assert.ok(window.far > window.near);
    }
  }
  const noon = sampleDayNight(120), moon = sampleDayNight(360);
  assert.ok(moon.beamIntensity < noon.beamIntensity / 2);
  assert.ok(moon.shadowStrength < noon.shadowStrength && noon.shadowStrength < .5);
  assert.ok(noon.shadowStrength < sampleDayNight(0).shadowStrength * .6);
  assert.ok(noon.shadowStrength < sampleDayNight(240).shadowStrength * .6);
  assert.ok(moon.terrainFill.every((channel, c) => channel > .2 && channel < noon.terrainFill[c]));
});

test('ordinary play cycles while legacy comparisons and fresh benchmark routes remain reproducible', () => {
  const route = (query, inspection = false, reference = false) => chooseDayNight(new URLSearchParams(query), inspection, reference);
  assert.deepEqual(route(''), { offset: 0, running: true });
  assert.equal(route('', false, true), undefined);
  assert.equal(route('', true), undefined);
  assert.deepEqual(route('time=night', true), { offset: 360, running: false });
  assert.deepEqual(route('time=118.25&clock=run', true), { offset: 118.25, running: true });
  for (const bad of ['480','-1','NaN','', 'undefined']) assert.equal(route('time=' + bad, true), undefined);
  assert.equal(route('time=night&lighting=neutral', true), undefined);
  assert.deepEqual(route('time=night'), { offset: 0, running: true });
});

test('terrain attributes preserve facing direction and classify only below-grade triangles as water', () => {
  const points = new Float32Array([0,0,0, 0,0,1, 1,0,0, 0,-1,0, 0,-1,1, 1,-1,0, 0,0,0, 0,-1,1, 0,-1,0]);
  const { facing, water } = terrainFacing(points);
  assert.deepEqual([...facing].map(v => v || 0),
    [0,1,0, 0,1,0, 0,1,0, 0,1,0, 0,1,0, 0,1,0, 1,0,0, 1,0,0, 1,0,0]);
  assert.deepEqual([...water], [0,0,0, 1,1,1, 0,0,0]);
});

test('the timed shadow map retains a window while stationary and refreshes on camera, light and caster changes', () => {
  const light = new DirectionalLight(), first = sampleDayNight(0).direction;
  const shadows = createSunShadow(light, first, () => true, true);
  assert.equal(light.shadow.autoUpdate, false);
  const fit = (ms, sun = first, bounds = view) => {
    light.shadow.needsUpdate = false;
    const request = shadows.fit(bounds, sun, ms);
    return [light.shadow.needsUpdate, request];
  };
  assert.deepEqual(fit(0), [true, 'invalidated-or-refit']);
  const window = shadows.snapshot().window;
  assert.deepEqual(fit(16), [false, undefined]);
  assert.deepEqual(fit(31), [false, undefined]);
  assert.deepEqual(fit(32), [true, 'interval-only']);
  assert.deepEqual(shadows.snapshot().window, window);
  const nearby = { ...view, min: { x: -19, z: -17 } };
  assert.deepEqual(fit(40, first, nearby), [false, undefined]);
  const outside = { ...view, min: { x: -21, z: -19 } };
  assert.deepEqual(fit(41, first, outside), [true, 'invalidated-or-refit']);
  assert.notDeepEqual(shadows.snapshot().window, window);
  assert.deepEqual(fit(42, sampleDayNight(119).direction, outside), [true, 'invalidated-or-refit']);
  shadows.invalidate();
  assert.deepEqual(fit(43), [true, 'invalidated-or-refit']);
  assert.equal(shadows.snapshot().refreshes, 5);
  shadows.dispose();
});

test('F078 nightFactor is on only at night and fades with the phase transitions', async () => {
  assert.equal(sampleDayNight(0).nightFactor, 0);
  assert.equal(sampleDayNight(120).nightFactor, 0);
  assert.equal(sampleDayNight(240).nightFactor, 0);
  assert.equal(sampleDayNight(360).nightFactor, 1);
  assert.equal(sampleDayNight(359).nightFactor, .5);
  assert.equal(sampleDayNight(479).nightFactor, .5);
  assert.ok(sampleDayNight(358.5).nightFactor > 0 && sampleDayNight(358.5).nightFactor < .5);
  const { windowLitAt } = await import('../src/world/surface-finish.ts');
  let lit = 0, total = 0;
  for (let x = -390; x < 390; x += 3) for (let z = -120; z < 120; z += 3) {
    total++; if (windowLitAt(x + .4, 1.8, z + .4)) lit++;
  }
  const share = lit / total;
  assert.ok(share > .55 && share < .65, `lit window share ${share}`);
  assert.equal(windowLitAt(10.2, 1.8, -20.7), windowLitAt(10.9, 2.4, -20.1));
});
