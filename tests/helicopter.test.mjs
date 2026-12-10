import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIRCRAFT_GROUND, FLIGHT_CEILING, stepHelicopter } from '../src/vehicles/aircraft.ts';
import { HELICOPTER_SPAWN, HELIPADS, helipadAt } from '../src/world/helipad.ts';
import { surfaceAt } from '../src/world/island.ts';

const dt = 1/60;
const clear = { landingAt: helipadAt, canMoveTo: () => true };
const run = (state, n, input, env = clear) => {
  for (let i=0; i<n; i++) state=stepHelicopter(state, { throttle: 0, turn: 0, lift: 0, ...input }, dt, env);
  return state;
};

test('F044 both authored helipads clear roads and water', () => {
  for (const p of HELIPADS)
    for (let x = -6; x <= 6; x++)
      for (let z = -6; z <= 6; z++)
        assert.equal(surfaceAt({ x:p.x+x,z:p.z+z }), 'grass');
});

test('F044 vertical takeoff, hover and landing do not require forward speed', () => {
  const up = run(HELICOPTER_SPAWN, 120, { lift: 1 });
  assert.equal(up.grounded, false);
  assert.ok(up.y > 10);
  assert.equal(up.x, HELICOPTER_SPAWN.x);
  const hover = run(up, 40, {});
  assert.equal(hover.verticalSpeed, 0);
  assert.equal(run(hover, 60, {}).y, hover.y);
  const down = run(hover, 360, { lift: -1 });
  assert.equal(down.grounded, true);
  assert.equal(down.y, AIRCRAFT_GROUND);
});

test('F044 return gate rejects unprepared/obstructed footprint before movement', () => {
  const up = run(HELICOPTER_SPAWN, 500, { lift: 1 });
  assert.equal(up.y, FLIGHT_CEILING);
  const rejected = run(up, 60, { throttle: 1, lift: -1 }, { ...clear, canMoveTo: () => false });
  assert.deepEqual(rejected, up);
  const turned = run(up, 55, { throttle: 1, turn: 1 });
  assert.ok(turned.yaw > 1 && turned.x > up.x && turned.z > up.z);
  const offPad = run(turned, 600, { lift: -1 });
  assert.equal(offPad.y, 4);
  assert.equal(offPad.grounded, false);
});
