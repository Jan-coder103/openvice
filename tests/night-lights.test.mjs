import test from 'node:test';
import assert from 'node:assert/strict';
import { brakeLampIntensity, derivedBraking, vehicleLightKind } from '../src/rendering/night-lights.ts';

test('F078 lamps cover cars and the sport bike, not the boat or plane', () => {
  assert.equal(vehicleLightKind('family-minivan-924de0'), 'car');
  assert.equal(vehicleLightKind('suburban-pickup-truck-d15ea2'), 'car');
  assert.equal(vehicleLightKind('boxy-delivery-van-a3ceae'), 'car');
  assert.equal(vehicleLightKind('police-cruiser-a2d25e'), 'car');
  assert.equal(vehicleLightKind('codex-sport-motorbike'), 'bike');
  assert.equal(vehicleLightKind('fishing-boat'), 'none');
  assert.equal(vehicleLightKind('seaplane'), 'none');
});

test('F078 brake lamps brighten under braking, traffic braking derives from deceleration', () => {
  assert.ok(brakeLampIntensity(true) > brakeLampIntensity(false) * 2);
  assert.equal(derivedBraking(9, 6, 1), true);
  assert.equal(derivedBraking(9, 8.6, 1), false);
  assert.equal(derivedBraking(0.5, 0, 1), false);
  assert.equal(derivedBraking(9, 6, 0), false);
});

test('F078 real dynamic lights are hard-capped per quality tier', async () => {
  const { lightBudget } = await import('../src/rendering/night-lights.ts');
  assert.deepEqual(lightBudget('high'), { spots: 5, brakePoints: 4, lampPoints: 4 });
  assert.deepEqual(lightBudget('balanced'), { spots: 3, brakePoints: 2, lampPoints: 2 });
  assert.deepEqual(lightBudget('low'), { spots: 0, brakePoints: 0, lampPoints: 0 });
});
