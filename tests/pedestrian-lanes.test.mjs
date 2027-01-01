import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPedestrianController, createPedestrianCore,
} from '../src/pedestrians/lane-controller.ts';
import {
  approachingVehicle, getResidentReactionInspection, pedestrianTargetCount,
} from '../src/pedestrians/index.ts';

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

test('F148 review: blocked crossing waits, no hidden progress or step jump', () => {
  const lanes = [
    lane('west', [{ x: -40, z: 0 }, { x: 0, z: 0 }], ['east']),
    lane('east', [{ x: 8, z: 0 }, { x: 48, z: 0 }], []),
  ];
  const pedestrians = controller(lanes);
  const player = { x: -24, z: 26 };
  for (let i = 0; i < 30 && !pedestrians.snapshot().live.length; i++) {
    pedestrians.update(player, view, 1, [], () => true);
    pedestrians.step(.5, [], () => true);
  }
  assert.equal(pedestrians.snapshot().live.length, 1);
  const hazard = [{ x: 4, z: 0, radius: .8 }];
  let previous = pedestrians.snapshot().live[0];
  let blockedAt = null;
  for (let i = 0; i < 60 * 90; i++) {
    pedestrians.step(1 / 60, hazard, () => true);
    const actor = pedestrians.snapshot().live[0];
    const step = Math.hypot(actor.x - previous.x, actor.z - previous.z);
    assert.ok(step <= 2.5 / 60 + .01, 'pose step bounded: ' + step);
    assert.ok(actor.x < 4 - .8, 'never enters/crosses blocker: ' + actor.x);
    if (actor.motion === 'idle' && actor.x > 0) blockedAt = actor.x;
    previous = actor;
  }
  assert.ok(blockedAt !== null && blockedAt > 1.5,
    'waits at the blocked crossing, at ' + blockedAt);
  // Clearing the hazard resumes from the same spot, not beyond it.
  for (let i = 0; i < 60 * 20; i++) pedestrians.step(1 / 60, [], () => true);
  assert.ok(pedestrians.snapshot().live[0].x > 8, 'crosses once clear');
  pedestrians.dispose();
});

test('F148 review: witness phone is visible in the render payload', () => {
  const moves = [];
  const pedestrians = createPedestrianController({
    lanes: junctionLanes(), supportY: () => 0,
    attach: () => ({ move: pose => moves.push(pose), dispose() {} }),
    body, random: () => .5,
  });
  for (let i = 0; i < 40; i++) {
    pedestrians.update({ x: 0, z: 30 }, view, 6, [], () => true);
    pedestrians.step(.5, [], () => true);
  }
  const actor = pedestrians.snapshot().live[0];
  assert.ok(actor);
  assert.equal(pedestrians.reportCrash({ x: actor.x + 2, z: actor.z }), true);
  moves.length = 0;
  for (let i = 0; i < 60; i++) {
    pedestrians.step(1 / 60, [], () => true);
    pedestrians.render(1);
  }
  assert.ok(moves.some(pose => (pose.phoneRaise ?? 0) > .9),
    'phoneRaise reaches the visual');
  pedestrians.dispose();
});

test('F148 parity: custom and original adapter configs behave identically', () => {
  // Same lane (a real original sidewalk strip, so the original
  // surface threat filter applies), same support, same spawn
  // geometry; only the adapter hooks differ, exactly as
  // createPedestrianController and createResidents configure the
  // shared core. The whole scenario trace must match.
  const fixture = getResidentReactionInspection();
  const lanes = [{ id: 'path', points: fixture.path.points }];
  const view = {
    min: { x: fixture.player.x - 2, z: fixture.player.z - 2 },
    max: { x: fixture.player.x + 2, z: fixture.player.z + 2 },
  };
  const dt = 1 / 60;
  function run(original) {
    const state = { touch: false, moves: [] };
    const token = { id: 7 };
    const shared = {
      lanes, supportY: () => .172, random: () => .5,
      attach: () => ({ move: pose => state.moves.push(pose), dispose() {} }),
      body: () => ({
        token, move() {}, clear: () => true,
        touchesPlayer: () => state.touch, dispose() {},
      }),
    };
    const pedestrians = createPedestrianCore(original ? {
      ...shared, idPrefix: 'resident:', uniqueLaneSpawn: true,
      tryAllSpawnCandidates: true, threatFilter: approachingVehicle,
      hopOnPlayerVehicle: true, walkSpacing: 1.15, freeSpacing: .58,
      freeMoveHazards: false, witnessY: () => 1.32,
      driverReserve: 2, driverPullBaseY: .032,
      describe: view => ({ path: view.laneId }),
    } : {
      ...shared, cullExcess: true,
      describe: view => ({ lane: view.laneId }),
    });
    const trace = [], events = [];
    const actor = () => pedestrians.snapshot().live[0];
    const step = (count, hazards = [], threats = {}) => {
      for (let i = 0; i < count; i++) {
        pedestrians.step(dt, hazards, () => true, threats);
        const a = actor();
        trace.push([a.motion, a.reaction?.stage ?? '',
          Math.round(a.x * 1e4) / 1e4, Math.round(a.z * 1e4) / 1e4]);
      }
    };
    pedestrians.update(fixture.player, view, 1, [], () => true);
    events.push(['spawned', pedestrians.snapshot().live.length]);
    step(120); // walk
    const blockedAt = actor();
    step(60, [{ x: blockedAt.x, z: blockedAt.z, radius: 1 }]); // blocker
    events.push(['blocked-idle', actor().motion,
      actor().x === blockedAt.x && actor().z === blockedAt.z]);
    step(60); // clear, walk again
    const heading = () => ({
      dx: Math.sin(actor().yaw), dz: Math.cos(actor().yaw),
    });
    state.touch = true;
    const h = heading();
    step(1, [], { walker: {
      x: actor().x - h.dx, z: actor().z - h.dz, ...h, sprint: false,
    } }); // flee from walker
    state.touch = false;
    events.push(['flee-motion', actor().motion]);
    step(240); // flee, return to lane, walk
    events.push(['witnesses', pedestrians.witnesses().length]);
    events.push(['crash', pedestrians.reportCrash(actor()),
      pedestrians.reportCrash(actor())]); // witness phone, cooldown
    step(30);
    state.moves.length = 0;
    pedestrians.render(1);
    events.push(['phoneRaise', state.moves.at(-1).phoneRaise]);
    step(240); // phone lowers, walk resumes
    events.push(['knockdown',
      pedestrians.roadKnockdown([token], { x: actor().x - 1, z: actor().z }),
      actor().reaction?.stage]);
    step(180); // fall, down, get up, run away
    events.push(['recovered', actor().reaction === undefined]);
    step(240); // return, walk, cooldowns expire
    const v = heading(), a = actor();
    step(1, [], { vehicles: [{
      x: a.x - 4 * v.dx, z: a.z - 4 * v.dz,
      vx: 4 * v.dx, vz: 4 * v.dz, halfWidth: .85, halfLength: 2,
      player: true,
    }] }); // flee player vehicle
    events.push(['vehicle-flee-motion', actor().motion]);
    step(8);
    state.moves.length = 0;
    pedestrians.render(1);
    events.push(['scold', state.moves.at(-1).scold]);
    const hopFootY = state.moves.at(-1).footY;
    step(240);
    pedestrians.dispose();
    return { trace, events, hopFootY };
  }
  const custom = run(false), original = run(true);
  assert.deepEqual(original.events, custom.events);
  assert.deepEqual(original.trace, custom.trace);
  // The one documented adapter difference in this scenario: only the
  // original hops when fleeing the player's vehicle.
  assert.ok(original.hopFootY > custom.hopFootY + .1,
    `hop ${original.hopFootY} vs ${custom.hopFootY}`);
});
