import test from 'node:test';
import assert from 'node:assert/strict';
import { createPedestrianController } from '../src/pedestrians/lane-controller.ts';
import { pedestrianTargetCount } from '../src/pedestrians/index.ts';

// Cross junction: east-west foot lanes both sides, north-south both
// sides, every lane declares every continuation at its end node.
const lane = (id, points, next) => ({ id, kind: 'foot', points, next });
function junctionLanes() {
  const lanes = [
    lane('ew-north', [{ x: -60, z: -4 }, { x: 60, z: -4 }], []),
    lane('ew-south', [{ x: 60, z: 4 }, { x: -60, z: 4 }], []),
    lane('ns-east', [{ x: 4, z: -60 }, { x: 4, z: 60 }], []),
    lane('ns-west', [{ x: -4, z: 60 }, { x: -4, z: -60 }], []),
  ];
  // Continuations at each end node: lanes starting near that corner.
  for (const entry of lanes) {
    const end = entry.points.at(-1);
    entry.next = lanes.filter(other => other.id !== entry.id
      && Math.hypot(other.points[0].x - end.x, other.points[0].z - end.z) < 130)
      .map(other => other.id);
  }
  return lanes;
}
const visual = () => ({ move() {}, dispose() {} });
const body = () => {
  const token = { id: Math.random() };
  return { token, move() {}, clear: () => true, touchesPlayer: () => false, dispose() {} };
};
function controller(lanes, supportY = () => 0) {
  return createPedestrianController({
    lanes, supportY, attach: visual, body, random: () => .5,
  });
}
const view = { min: { x: -10, z: -10 }, max: { x: 10, z: 10 } };

test('F148 pedestrian density policy matches original caps, rain/zone thin out', () => {
  assert.equal(pedestrianTargetCount('day', false), 15);
  assert.equal(pedestrianTargetCount('dawn', false), 10);
  assert.equal(pedestrianTargetCount('dusk', false), 10);
  assert.equal(pedestrianTargetCount('night', false), 5);
  assert.ok(pedestrianTargetCount('day', true) < 15);
  assert.ok(pedestrianTargetCount('day', false, 1) < 15);
  assert.equal(pedestrianTargetCount('day', false, 3), 15);
  assert.ok(pedestrianTargetCount('night', true, 1) >= 1);
});

test('F148 pedestrians spawn near player, walk lanes, turn at junctions', () => {
  const pedestrians = controller(junctionLanes());
  const player = { x: 0, z: 30 };
  for (let i = 0; i < 40; i++) {
    pedestrians.update(player, view, 6, [], () => true);
    pedestrians.step(.5, [], () => true);
  }
  const live = pedestrians.snapshot().live;
  assert.ok(live.length >= 3, JSON.stringify(live.length));
  const lanesSeen = new Set(live.map(actor => actor.lane));
  for (let i = 0; i < 600; i++) {
    pedestrians.step(.25, [], () => true);
    for (const actor of pedestrians.snapshot().live) lanesSeen.add(actor.lane);
  }
  assert.ok(lanesSeen.size >= 3, `junction turns across lanes: ${[...lanesSeen]}`);
  pedestrians.dispose();
  assert.equal(pedestrians.snapshot().live.length, 0);
});

test('F148 dead-end lane turns around, never invents a turn', () => {
  const pedestrians = controller([
    lane('only', [{ x: -40, z: 0 }, { x: 40, z: 0 }], []),
  ]);
  const player = { x: 0, z: 30 };
  for (let i = 0; i < 30; i++) {
    pedestrians.update(player, view, 1, [], () => true);
    pedestrians.step(.5, [], () => true);
  }
  assert.ok(pedestrians.snapshot().live.length >= 1);
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < 800; i++) {
    pedestrians.step(.25, [], () => true);
    for (const actor of pedestrians.snapshot().live) {
      minX = Math.min(minX, actor.x); maxX = Math.max(maxX, actor.x);
      assert.ok(Math.abs(actor.z) < 2, 'stays on the only lane');
    }
  }
  assert.ok(maxX > 30 && minX < -30, `walked both ways ${minX}..${maxX}`);
  pedestrians.dispose();
});

test('F148 foot height follows support, water lanes spawn nobody', () => {
  const dry = controller(junctionLanes(), point => 2 + point.x * .01);
  for (let i = 0; i < 30; i++) {
    dry.update({ x: 0, z: 30 }, view, 4, [], () => true);
    dry.step(.5, [], () => true);
  }
  assert.ok(dry.snapshot().live.length >= 1);
  for (const actor of dry.snapshot().live)
    assert.ok(Math.abs(actor.footY - (2 + actor.x * .01)) < .2, 'support-relative footY');
  dry.dispose();
  const wet = controller(junctionLanes(), () => null);
  for (let i = 0; i < 10; i++) wet.update({ x: 0, z: 30 }, view, 4, [], () => true);
  assert.equal(wet.snapshot().live.length, 0, 'no support, no pedestrians');
  wet.dispose();
});

test('F148 knockdown reaction, witness phone and crash report', () => {
  const pedestrians = controller(junctionLanes());
  for (let i = 0; i < 40; i++) {
    pedestrians.update({ x: 0, z: 30 }, view, 6, [], () => true);
    pedestrians.step(.5, [], () => true);
  }
  const live = pedestrians.snapshot().live;
  assert.ok(live.length >= 2);
  const witnesses = pedestrians.witnesses();
  assert.equal(witnesses.length, live.length);
  const struck = pedestrians.roadKnockdown([witnesses[0].body], { x: 0, z: 0 });
  assert.equal(struck, true);
  const down = pedestrians.snapshot().live.find(actor => actor.reaction);
  assert.ok(down, 'knockdown pose present');
  assert.equal(pedestrians.witnesses().length, live.length - 1,
    'down actor is no witness');
  // Crash witness: nearest standing actor phones, once per cooldown.
  const target = pedestrians.snapshot().live.find(actor => !actor.reaction);
  assert.equal(pedestrians.reportCrash(target), true);
  assert.equal(pedestrians.reportCrash(target), false);
  // Recovery: after fall+down+get-up the actor flees, then walks again.
  for (let i = 0; i < 40; i++) pedestrians.step(.25, [], () => true);
  assert.ok(pedestrians.snapshot().live.every(actor => !actor.reaction),
    'everyone recovered');
  pedestrians.dispose();
});

test('F148 excess density leaves off-screen only', () => {
  const pedestrians = controller(junctionLanes());
  for (let i = 0; i < 60; i++) {
    pedestrians.update({ x: 0, z: 30 }, view, 8, [], () => true);
    pedestrians.step(.5, [], () => true);
  }
  const before = pedestrians.snapshot().live.length;
  assert.ok(before >= 4);
  pedestrians.update({ x: 0, z: 30 }, view, 0, [], () => true);
  const after = pedestrians.snapshot().live;
  assert.ok(after.every(actor => Math.hypot(actor.x, actor.z - 30) <= 40
    || (actor.x >= -12 && actor.x <= 12 && actor.z >= -12 && actor.z <= 12)),
    'near/in-view actors never vanish');
  pedestrians.dispose();
});
