import test from 'node:test';
import assert from 'node:assert/strict';
import { createBenchSitting, benchExitCandidates, benchLocalCoords,
  benchLocalPoint, benchSeatPose } from '../src/player/bench-sitting.ts';
import { createBenchSeats } from '../src/world/bench-seats.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';

const plan = createSceneryPlan('island-v1');
const seats = createBenchSeats(plan.placements);
const byPrefix = prefix => seats.filter(seat => seat.id.startsWith(prefix));

test('bench registry covers every main-world bench placement family', () => {
  // Street park benches, wooden promenade/civic benches from scenery.
  assert.equal(byPrefix('street:bench').length, 37);
  assert.equal(byPrefix('civic:').length, 14);
  assert.equal(byPrefix('promenade:').length, 7);
  // Catalog village-green benches, waterfront slats, hospital benches.
  assert.equal(byPrefix('village:bench').length, 4);
  assert.equal(byPrefix('waterfront:bench').length, 8);
  assert.equal(byPrefix('hospital:').length, 3);
  assert.equal(byPrefix('palm-ridge:').length, 3);
  assert.equal(byPrefix('reservoir:').length, 3);
  assert.equal(seats.length, 79);
  assert.equal(new Set(seats.map(seat => seat.id)).size, seats.length);
  for (const seat of seats) {
    assert.ok([seat.x, seat.y, seat.z, seat.yaw].every(Number.isFinite), seat.id);
    assert.ok(seat.halfLength >= .6 && seat.seatHeight >= .45 && seat.seatHeight <= .55, seat.id);
  }
  // Every scenery bench placement is registered at its own pose.
  const sceneryBenches = plan.placements.filter(p =>
    ['park-bench-dc8b62', 'wooden-bench-661da4'].includes(p.model));
  assert.equal(sceneryBenches.length, 64);
  for (const placement of sceneryBenches) {
    const seat = seats.find(candidate => candidate.id === placement.id);
    assert.ok(seat, placement.id);
    assert.deepEqual([seat.x, seat.y, seat.z, seat.yaw],
      [...placement.position, placement.yaw], placement.id);
    assert.ok(placement.solids?.length, `${placement.id} keeps its solid`);
  }
  // A district wooden bench registers too if its site ever clears.
  const district = createBenchSeats([{ id: 'district:bench', model: 'wooden-bench-661da4',
    position: [303, .012, -206], yaw: .13, scale: [1, 1, 1],
    bounds: { min: { x: 302, z: -207 }, max: { x: 304, z: -205 } } }]);
  assert.equal(district.filter(seat => seat.id === 'district:bench').length, 1);
  // Village benches face the green from both sides.
  for (const seat of byPrefix('village:bench'))
    assert.equal(seat.yaw, seat.z < -219 ? 0 : Math.PI, seat.id);
});

test('nearby prompts only from the front or side, at walking height', () => {
  const seat = { id: 'test:bench', x: 10, y: 0, z: 20, yaw: Math.PI / 2,
    halfLength: .9, seatHeight: .45 };
  const bench = createBenchSitting([seat]);
  const at = (u, v, y = .93) => ({ ...benchLocalPoint(seat, u, v), y });
  // Front centre and front offset prompt, with the approach offset kept.
  assert.equal(bench.nearby(at(0, .9))?.seat.id, 'test:bench');
  assert.ok(Math.abs(bench.nearby(at(.5, .8)).u - .5) < 1e-9);
  // Side approach past the bench end prompts within range.
  assert.ok(bench.nearby(at(1.5, .2)));
  // Behind the backrest, too far in front, and overhead do not.
  assert.equal(bench.nearby(at(0, -.8)), null);
  assert.equal(bench.nearby(at(0, 1.8)), null);
  assert.equal(bench.nearby(at(2.6, .2)), null);
  assert.equal(bench.nearby(at(0, .9, 3.4)), null);
  // Local coordinates round-trip for a rotated bench.
  const point = at(-.4, .7);
  const local = benchLocalCoords(seat, point);
  assert.ok(Math.abs(local.u + .4) < 1e-9 && Math.abs(local.v - .7) < 1e-9);
  // The nearest of two benches wins.
  const other = { ...seat, id: 'test:other', x: 13 };
  const both = createBenchSitting([other, seat]);
  assert.equal(both.nearby(at(0, .9))?.seat.id, 'test:bench');
});

test('seat pose sits on the surface and exits clear the bench solid', () => {
  for (const seat of seats) {
    const pose = benchSeatPose(seat, 0);
    const local = benchLocalCoords(seat, pose);
    assert.ok(Math.abs(local.u) < 1e-9 && local.v > -.15 && local.v < 0, seat.id);
    // Centre height grows only with seats taller than the standard .45 m.
    assert.ok(Math.abs(pose.y - seat.y - .868 - Math.max(0, seat.seatHeight - .45)) < 1e-9, seat.id);
    const exits = benchExitCandidates(seat, 0);
    assert.equal(exits.length, 7, seat.id);
    // Primary exit is in front, clear of the solid half-depth plus the
    // .35 m capsule radius, so standing never starts inside the bench.
    const front = benchLocalCoords(seat, exits[0]);
    assert.ok(front.v >= .8 && front.v - .37 > .35, seat.id);
    // Fallbacks cover wider front, offset fronts, both ends and behind.
    const locals = exits.map(exit => benchLocalCoords(seat, exit));
    assert.ok(locals[1].v > locals[0].v, seat.id);
    assert.ok(locals[4].u < -seat.halfLength && locals[5].u > seat.halfLength, seat.id);
    assert.ok(locals[6].v < -.9, seat.id);
    for (const exit of exits) assert.ok(Math.abs(exit.y - seat.y - .9) < 1e-9, seat.id);
  }
});

test('sit, seated and stand transitions blend pose and amount', () => {
  const seat = { id: 'test:bench', x: 0, y: 0, z: 0, yaw: 0,
    halfLength: .9, seatHeight: .45 };
  const bench = createBenchSitting([seat]);
  const approach = { x: .4, y: .93, z: .95 };
  const candidate = bench.nearby(approach);
  assert.ok(candidate);
  bench.sit(candidate, approach, Math.PI);
  assert.equal(bench.phase(), 'sitting');
  assert.equal(bench.seatId(), 'test:bench');
  assert.equal(bench.pose().amount, 0);
  // Movement during the transition never stands or soft-locks.
  for (let i = 0; i < 10; i++) assert.equal(bench.step(1 / 60, 1), null);
  const midway = bench.pose();
  assert.ok(midway.amount > 0 && midway.amount < 1);
  for (let i = 0; i < 40 && bench.phase() === 'sitting'; i++) bench.step(1 / 60, 0);
  assert.equal(bench.phase(), 'seated');
  const seated = bench.pose();
  assert.equal(seated.amount, 1);
  assert.ok(Math.abs(seated.yaw) < 1e-9);
  // Hips stay near the approach offset, clamped off the bench end.
  assert.ok(Math.abs(seated.position.x - .4) < 1e-9);
  assert.ok(seated.position.z < 0 && seated.position.z > -.15);
  // A second sit while seated is ignored.
  bench.sit(candidate, approach, 0);
  assert.equal(bench.phase(), 'seated');
  // Stand toward the validated front exit.
  const exit = bench.exitCandidates()[0];
  bench.stand(exit);
  assert.equal(bench.phase(), 'standing');
  let event = null;
  for (let i = 0; i < 60 && !event; i++) event = bench.step(1 / 60, 0);
  assert.equal(event, 'stood');
  assert.equal(bench.phase(), 'idle');
  assert.equal(bench.active(), false);
  assert.equal(bench.pose(), null);
  assert.deepEqual(bench.exitPose(), { position: exit, yaw: 0 });
  // Stepping while idle is a no-op.
  assert.equal(bench.step(1 / 60, 1), null);
});

test('movement stands only after a neutral input, and retries while held', () => {
  const seat = { id: 'test:bench', x: 0, y: 0, z: 0, yaw: 0,
    halfLength: .8, seatHeight: .45 };
  const bench = createBenchSitting([seat]);
  const approach = { x: 0, y: .93, z: .9 };
  bench.sit(bench.nearby(approach), approach, Math.PI);
  for (let i = 0; i < 40 && bench.phase() === 'sitting'; i++) bench.step(1 / 60, 1);
  assert.equal(bench.phase(), 'seated');
  // Movement held since before sitting does not stand immediately.
  assert.equal(bench.step(1 / 60, 1), null);
  // Neutral input arms the stand; a small drift does not trigger it.
  assert.equal(bench.step(1 / 60, 0), null);
  assert.equal(bench.step(1 / 60, .2), null);
  // Fresh movement requests a stand and keeps requesting while held,
  // so a blocked exit retries instead of soft-locking.
  assert.equal(bench.step(1 / 60, .8), 'stand-requested');
  assert.equal(bench.step(1 / 60, .8), 'stand-requested');
  assert.equal(bench.phase(), 'seated');
  bench.stand(bench.exitCandidates()[0]);
  let event = null;
  for (let i = 0; i < 60 && !event; i++) event = bench.step(1 / 60, .8);
  assert.equal(event, 'stood');
});

test('F147 reset drops a sit transition without an exit event', () => {
  const bench = createBenchSitting([{ id: 'b', x: 0, y: 0, z: 0, yaw: 0,
    halfLength: .9, seatHeight: .45 }]);
  bench.sit(bench.nearby({ x: .4, y: .9, z: .8 }));
  assert.equal(bench.phase(), 'sitting');
  bench.reset();
  assert.equal(bench.phase(), 'idle');
  assert.equal(bench.active(), false);
  assert.equal(bench.seatId(), null);
  assert.equal(bench.step(1), null);
});
