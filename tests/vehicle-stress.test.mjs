import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTOR_STRESS_ORDER } from '../src/profiling/actor-stress.ts';
import { vehicleStressCamera, vehicleStressPose } from '../src/profiling/vehicle-stress.ts';
import { PLANE_RUNWAY, runwayCoordinates } from '../src/world/runway.ts';

const ten = { minivan: 3, pickup: 2, 'delivery-van': 2, 'city-bus': 1, 'garbage-truck': 1, ambulance: 1 };

test('vehicle stress repeats a balanced, deterministic six-model fleet', () => {
  for (const count of ACTOR_STRESS_ORDER) {
    const expected = Object.fromEntries(Object.entries(ten).map(([id, n]) => [id, n * count / 10]));
    const group = {};
    for (let i = 0; i < count; i++) {
      const now = vehicleStressPose(i, 0), later = vehicleStressPose(i, 8);
      group[now.definition.id] = (group[now.definition.id] ?? 0) + 1;
      assert.deepEqual(now, vehicleStressPose(i, 0));
      assert.ok(Math.hypot(now.position[0] - later.position[0], now.position[2] - later.position[2]) > 8);
    }
    assert.deepEqual(group, expected);
  }
  const columns = new Map();
  for (let i = 0; i < 50; i++) {
    const {position, definition} = vehicleStressPose(i, 6.25);
    const column = Math.round(runwayCoordinates(position[0], position[2]).along / 10.2 + 4.5);
    const models = columns.get(column) ?? new Set();
    models.add(definition.id);
    columns.set(column, models);
  }
  assert.equal(columns.size, 10);
  assert.ok([...columns.values()].every(models => models.size >= 3), 'mix vehicle models across the runway, not only along it');
});

test('moving fleet never leaves the runway or overlaps other vehicles', () => {
  for (const seconds of [0, 3, 8, 11.5, 12.5, 30]) {
    const footprints = Array.from({ length: 50 }, (_, i) => {
      const {definition, position, scale} = vehicleStressPose(i, seconds);
      const {along, across} = runwayCoordinates(position[0], position[2]);
      return {along, across, halfLength: definition.size[2] * scale / 2, halfWidth: definition.size[0] * scale / 2};
    });
    for (const [i, a] of footprints.entries()) {
      assert.ok(Math.abs(a.along) + a.halfLength <= PLANE_RUNWAY.halfLength);
      assert.ok(Math.abs(a.across) + a.halfWidth <= PLANE_RUNWAY.halfWidth);
      for (const b of footprints.slice(i + 1))
        assert.ok(Math.abs(a.along - b.along) > a.halfLength + b.halfLength
          || Math.abs(a.across - b.across) > a.halfWidth + b.halfWidth);
    }
  }
});

test('vehicle camera aligns the long runway with the long viewport axis', () => {
  const horizontal = vehicleStressCamera(1735, 801), vertical = vehicleStressCamera(390, 844);
  assert.equal(horizontal.yaw, PLANE_RUNWAY.yaw - Math.PI / 2);
  assert.equal(vertical.yaw, PLANE_RUNWAY.yaw);
  for (const c of [horizontal, vertical]) {
    assert.ok(c.fov >= 10 && c.fov <= 60 && c.distance <= 150 && c.pitchDegrees <= 85);
  }
});
