import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GROUND_DETAIL, GROUND_FINE_FADE, groundFineFade, groundNoise, groundTint,
} from '../src/rendering/ground.ts';
import { FINISH } from '../src/world/surface-finish.ts';
import { buildIslandMesh } from '../src/world/island.ts';

const kinds = [FINISH.asphalt, FINISH.concrete, FINISH.grass, FINISH.sand, FINISH.dirt];

test('F094 quality tiers: High both scales, Balanced large only, Low flat', () => {
  assert.deepEqual(GROUND_DETAIL.high, { large: 1, fine: 1 });
  assert.deepEqual(GROUND_DETAIL.balanced, { large: 1, fine: 0 });
  assert.deepEqual(GROUND_DETAIL.low, { large: 0, fine: 0 });
  for (const kind of kinds) {
    assert.deepEqual(groundTint(kind, 12.3, -45.6, 'low'), [1, 1, 1]);
    // Far away the fine grain has faded, so Balanced and High agree.
    assert.deepEqual(groundTint(kind, 12.3, -45.6, 'balanced', GROUND_FINE_FADE.far),
      groundTint(kind, 12.3, -45.6, 'high', GROUND_FINE_FADE.far));
  }
  // Nearby, High fine grain actually changes some samples vs Balanced.
  let differs = false;
  for (let x = 0; x < 40 && !differs; x += .37) {
    const high = groundTint(FINISH.grass, x, 3.1, 'high', 0);
    const balanced = groundTint(FINISH.grass, x, 3.1, 'balanced', 0);
    differs = high.some((value, i) => Math.abs(value - balanced[i]) > .005);
  }
  assert.ok(differs);
  // Non-ground finishes are never tinted.
  for (const kind of [FINISH.plain, FINISH.timber, FINISH.windowLit, FINISH.windowDark]) {
    assert.deepEqual(groundTint(kind, 5, 5, 'high'), [1, 1, 1]);
  }
});

test('F094 fine grain fades monotonically with camera distance', () => {
  assert.equal(groundFineFade(0), 1);
  assert.equal(groundFineFade(GROUND_FINE_FADE.near), 1);
  assert.equal(groundFineFade(GROUND_FINE_FADE.far), 0);
  assert.equal(groundFineFade(500), 0);
  let previous = 1;
  for (let distance = GROUND_FINE_FADE.near; distance <= GROUND_FINE_FADE.far; distance += 5) {
    const value = groundFineFade(distance);
    assert.ok(value <= previous && value >= 0);
    previous = value;
  }
});

test('F094 noise is deterministic, bounded and continuous', () => {
  for (const [x, z] of [[0, 0], [123.4, -234.5], [-400, 160]]) {
    const value = groundNoise(x, z, 7.5, 11);
    assert.equal(value, groundNoise(x, z, 7.5, 11));
    assert.ok(value >= 0 && value <= 1);
    assert.ok(Math.abs(groundNoise(x + .01, z, 7.5, 11) - value) < .01);
  }
});

test('F094 tints vary visibly but stay near the flat palette', () => {
  for (const kind of kinds) {
    let min = Infinity, max = -Infinity;
    for (let x = -120; x < 120; x += 1.7) for (let z = -120; z < 120; z += 1.9) {
      for (const channel of groundTint(kind, x, z, 'high', 10)) {
        assert.ok(channel > .65 && channel < 1.4, `kind ${kind} channel ${channel}`);
        min = Math.min(min, channel); max = Math.max(max, channel);
      }
    }
    assert.ok(max - min > .08, `kind ${kind} should vary, range ${max - min}`);
  }
  // Dry grass patches exist: somewhere red clearly beats blue.
  let dry = false;
  for (let x = -200; x < 200 && !dry; x += 2.3) for (let z = -200; z < 200; z += 2.9) {
    const [r, , b] = groundTint(FINISH.grass, x, z, 'balanced');
    dry = r / b > 1.25;
  }
  assert.ok(dry);
});

test('F094 wet ground darkens, sand most', () => {
  for (const kind of [FINISH.grass, FINISH.sand, FINISH.dirt, FINISH.concrete]) {
    const dry = groundTint(kind, 8, 8, 'high', 0, 0);
    const wet = groundTint(kind, 8, 8, 'high', 0, 1);
    assert.ok(wet.every((value, i) => value < dry[i]), `kind ${kind}`);
  }
  const sandRatio = groundTint(FINISH.sand, 8, 8, 'high', 0, 1)[0]
    / groundTint(FINISH.sand, 8, 8, 'high', 0, 0)[0];
  const grassRatio = groundTint(FINISH.grass, 8, 8, 'high', 0, 1)[0]
    / groundTint(FINISH.grass, 8, 8, 'high', 0, 0)[0];
  assert.ok(sandRatio < grassRatio);
});

test('F094 island tiles label grass, sand, dirt, asphalt and concrete', () => {
  const seen = new Set();
  for (let x = 160; x < 360; x += 20) for (let z = -260; z < -40; z += 20) {
    const tile = buildIslandMesh({ min: { x, z }, max: { x: x + 20, z: z + 20 } });
    assert.equal(tile.finish.length, tile.positions.length / 3);
    for (const finish of tile.finish) seen.add(finish);
  }
  for (const kind of kinds) assert.ok(seen.has(kind), `finish ${kind} present`);
});
