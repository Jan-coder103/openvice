import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TrackRing, trackLife, tyreIntensity, TRACK_BUDGET, NPC_FOOT_RADIUS,
} from '../src/rendering/tracks.ts';
import { surfaceInfoAt, surfaceAt } from '../src/world/island.ts';

test('ring overwrites oldest and stamps birth/life/intensity/type', () => {
  const ring = new TrackRing(2);
  const quad = [0, 0, 1, 0, 1, 1, 0, 1];
  assert.equal(ring.write(quad, .05, 10, 30, .5, 0), 0);
  assert.equal(ring.write(quad, .05, 11, 30, .6, 1), 1);
  assert.equal(ring.write(quad, .05, 12, 30, .7, 1), 0);
  assert.equal(ring.spawned, 3);
  assert.equal(ring.data[0], 12); assert.equal(ring.data[3], 1);
  assert.ok(Math.abs(ring.positions[1] - .05) < 1e-6);
});

test('low tier budget is zero and a zero ring writes nothing', () => {
  assert.deepEqual(TRACK_BUDGET.low, { feet: 0, tyres: 0 });
  const ring = new TrackRing(0);
  assert.equal(ring.write([0, 0, 1, 0, 1, 1, 0, 1], 0, 0, 30, .5, 0), -1);
});

test('short life, rain washes faster', () => {
  assert.equal(trackLife(0), 30);
  assert.equal(trackLife(1), 10);
  assert.ok(trackLife(.5) < trackLife(0));
});

test('dirt and sand always mark, asphalt needs brake or clear drift', () => {
  assert.ok(tyreIntensity({ surface: 'sand', speed: 5, decel: 0 }) > 0);
  assert.ok(tyreIntensity({ surface: 'dirt', speed: 5, decel: 0 }) > 0);
  assert.equal(tyreIntensity({ surface: 'asphalt', speed: 12, decel: 3 }), 0);
  assert.ok(tyreIntensity({ surface: 'asphalt', speed: 12, decel: 4.5 }) > 0);
  assert.equal(tyreIntensity({ surface: 'asphalt', speed: 12, decel: 0, slipAngle: .15 }), 0);
  assert.ok(tyreIntensity({ surface: 'asphalt', speed: 12, decel: 0, slipAngle: .35 }) > 0);
  assert.equal(tyreIntensity({ surface: 'grass', speed: 12, decel: 9 }), 0);
  assert.equal(tyreIntensity({ surface: 'sand', speed: .5, decel: 0 }), 0);
});

test('npc footprint radius is the owner-chosen 30 m', () => {
  assert.equal(NPC_FOOT_RADIUS, 30);
});

test('surfaceInfoAt agrees with surfaceAt and carries a height', () => {
  for (const point of [{ x: 0, z: 0 }, { x: 300, z: 60 }, { x: -200, z: -100 }]) {
    const info = surfaceInfoAt(point);
    assert.equal(info.kind, surfaceAt(point));
    assert.ok(Number.isFinite(info.y));
  }
});
