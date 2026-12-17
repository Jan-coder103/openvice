import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorldContext, createTileStreamer, fitCollisionFootprints } from '../src/world/index.ts';
import { createFixedStepClock, PHYSICS_STEP_SECONDS as dt } from '../src/core/index.ts';
import { initializePhysicsDependency, createPhysicsSimulation } from '../src/physics/index.ts';
import { createWalkingController } from '../src/player/index.ts';

const definition = { id: 'streaming-fixture', revision: 1, seed: 'fixture', tileSize: 10 };
const relevant = (wanted, retained = wanted, protectedTiles = wanted) => ({ wanted, retained, protected: protectedTiles });
function fixture(overrides = {}) {
  const context = createWorldContext(definition);
  const live = new Set();
  const preparedDisposals = [];
  const errors = [];
  const streamer = createTileStreamer(context, { maxResident: 4, maxConcurrentLoads: 2, workPerUpdate: 1,
    load: tile => ({ activate() {
      assert.ok(!live.has(tile.id)); live.add(tile.id);
      return { dispose() { assert.ok(live.delete(tile.id)); } };
    }, dispose() { preparedDisposals.push(tile.id); } }), onError: error => errors.push(error), ...overrides });
  return { context, streamer, live, preparedDisposals, errors,
    tile: x => context.getTile({ x, z: 0 }), async dispose() { await streamer.dispose(); context.dispose(); } };
}
function pump(streamer, relevance, count = 12) { for (let i = 0; i < count; i++) streamer.update(relevance); }

test('streaming budgets bound starts, activation, residency and unloads through repeated travel', async () => {
  const f = fixture();
  try {
    for (let route = 0; route < 20; route++) {
      const tiles = [f.tile(route % 2 ? 10 : 0), f.tile(route % 2 ? 11 : 1)];
      const relevance = relevant(tiles);
      for (let i = 0; i < 8; i++) {
        const before = f.streamer.getSnapshot();
        f.streamer.update(relevance);
        const after = f.streamer.getSnapshot();
        assert.ok(after.loaded - before.loaded <= 1);
        assert.ok(after.unloaded - before.unloaded <= 1);
        assert.ok(after.resident <= 4 && after.loading <= 2 && after.requested <= 4);
        assert.ok(f.live.size <= 4);
      }
      assert.ok(f.streamer.isReady(tiles));
      assert.equal(f.live.size, 2);
    }
    assert.ok(f.streamer.getSnapshot().unloaded >= 38);
    assert.deepEqual(f.errors, []);
  } finally { await f.dispose(); }
  assert.equal(f.live.size, 0);
  assert.deepEqual(f.streamer.getSnapshot().tiles, []);
  assert.equal(f.streamer.getSnapshot().resident, 0);
  assert.throws(() => f.streamer.update(relevant([])), /disposed/);
});

test('retention keeps offscreen resources inactive while protected collision remains ready', async () => {
  const f = fixture();
  try {
    const a = f.tile(0), b = f.tile(1);
    pump(f.streamer, relevant([a, b]));
    pump(f.streamer, relevant([], [a, b], [a]));
    assert.ok(f.streamer.isReady([a, b]));
    assert.equal(f.streamer.getSnapshot().inactive, 1);
    const loaded = f.streamer.getSnapshot().loaded;
    pump(f.streamer, relevant([a, b]));
    assert.equal(f.streamer.getSnapshot().loaded, loaded);
    pump(f.streamer, relevant([], [], [a]));
    assert.ok(f.streamer.isReady([a]));
    assert.equal(f.streamer.isReady([b]), false);
  } finally { await f.dispose(); }
});

test('late cancelled preparation never activates and disposal awaits outstanding ownership', async () => {
  const releases = [];
  let staging = 0, activated = 0;
  const f = fixture({ load: (_tile, signal) => new Promise(resolve => {
    releases.push({ signal, release() { staging++; resolve({ activate() { activated++; return { dispose() {} }; }, dispose() { staging--; } }); } });
  }) });
  const a = f.tile(0), b = f.tile(1);
  f.streamer.update(relevant([a]));
  f.streamer.update(relevant([b]));
  assert.ok(releases[0].signal.aborted);
  assert.equal(f.streamer.getSnapshot().pendingLoads, 2);
  releases[0].release();
  await Promise.resolve();
  assert.equal(staging, 0);
  let settled = false;
  const stopped = f.streamer.dispose().then(() => { settled = true; });
  await Promise.resolve();
  assert.equal(settled, false);
  assert.ok(releases[1].signal.aborted);
  releases[1].release();
  await stopped;
  await f.dispose();
  assert.equal(activated, 0);
  assert.equal(staging, 0);
  assert.equal(f.streamer.getSnapshot().pendingLoads, 0);
  assert.equal(f.streamer.getSnapshot().resident, 0);
});

test('activation is bounded after asynchronous preparation and stale prepared data is released', async () => {
  let released = 0, activated = 0;
  const f = fixture({ load: async () => ({ activate() { activated++; return { dispose() {} }; }, dispose() { released++; } }) });
  try {
    const a = f.tile(0), b = f.tile(1);
    f.streamer.update(relevant([a, b]));
    await f.streamer.waitForLoads();
    assert.equal(activated, 0);
    f.streamer.update(relevant([b]));
    assert.equal(released, 1);
    await f.streamer.waitForLoads();
    f.streamer.update(relevant([b]));
    assert.equal(activated, 1);
    assert.equal(released, 2);
    assert.ok(f.streamer.isReady([b]));
  } finally { await f.dispose(); }
});

test('invalid/foreign requests and loader failures do not silently become ready', async () => {
  const f = fixture();
  try {
    const foreign = createWorldContext({ ...definition, id: 'another-world' });
    assert.throws(() => f.streamer.update(relevant([foreign.getTile({ x: 0, z: 0 })])), /Foreign/);
    foreign.dispose();
    // Oversized optional requests truncate to the budget without weakening collision.
    f.streamer.update(relevant(Array.from({ length: 5 }, (_, i) => f.tile(i)), [], []));
    assert.ok(f.streamer.getSnapshot().requested <= 4);
    assert.throws(() => createTileStreamer(f.context, { maxResident: 1, maxConcurrentLoads: 2, workPerUpdate: 1 }), /budget/);
  } finally { await f.dispose(); }
  const failure = new Error('source failed');
  const failed = fixture({ load: async () => { throw failure; } });
  failed.streamer.update(relevant([failed.tile(0)]));
  await failed.streamer.waitForLoads();
  assert.deepEqual(failed.errors, [failure]);
  assert.throws(() => failed.streamer.isReady([failed.tile(0)]), error => error === failure);
  await failed.dispose();
});

test('cleanup continues through disposal failures and reports the failure', async () => {
  let cleaned = 0;
  const f = fixture({ load: () => ({ activate() { return { dispose() { cleaned++; throw new Error('cleanup'); } }; }, dispose() {} }) });
  pump(f.streamer, relevant([f.tile(0), f.tile(1)]));
  await assert.rejects(f.streamer.dispose(), /Tile cleanup failed/);
  assert.equal(cleaned, 2);
  assert.equal(f.streamer.getSnapshot().resident, 0);
  f.context.dispose();
});

await initializePhysicsDependency();
test('missing collision retains physics time debt; streamed seams preserve walking and ground contact', async () => {
  const physics = createPhysicsSimulation(dt);
  const context = createWorldContext(definition);
  const releases = [];
  const streamer = createTileStreamer(context, { maxResident: 4, maxConcurrentLoads: 2, workPerUpdate: 2,
    load: tile => new Promise(resolve => { releases.push(() => resolve({ activate() {
      const body = physics.createCuboid({ kind: 'fixed', position: { x: (tile.bounds.min.x + tile.bounds.max.x) / 2,
        y: -0.5, z: 5 }, halfExtents: { x: 5, y: 0.5, z: 5 } });
      return { dispose() { physics.removeBody(body); } };
    }, dispose() {} })); }), onError: error => { throw error; } });
  const tiles = [context.getTile({ x: -1, z: 0 }), context.getTile({ x: 0, z: 0 })];
  const player = createWalkingController(physics, { right: { x: 1, z: 0 }, up: { x: 0, z: -1 } }, dt, { x: -1, y: 0.92, z: 5 });
  const clock = createFixedStepClock(() => {
    if (!streamer.isReady(tiles)) return false;
    player.step({ moveRight: true, moveLeft: false, moveUp: false, moveDown: false }); physics.step();
    return true;
  });
  try {
    const initialPose = player.getPose();
    streamer.update(relevant(tiles));
    clock.advance(0);
    const waiting = clock.advance(500);
    assert.equal(waiting.steps, 0);
    assert.equal(waiting.backlogSeconds, 0.5);
    assert.equal(physics.getSnapshot().steps, 0);
    assert.deepEqual(player.getPose(), initialPose);
    for (const release of releases) release();
    await streamer.waitForLoads();
    streamer.update(relevant(tiles));
    let timing = clock.advance(500);
    while (timing.backlogSeconds > 1e-10) timing = clock.advance(500);
    assert.equal(physics.getSnapshot().steps, 30);
    assert.ok(Math.abs(player.getPose().position.x - 1) < 0.01);
    assert.ok(Math.abs(player.getPose().position.y - 0.9) < 0.015);
    // Current/player floor is protected even when render relevance becomes empty.
    pump(streamer, relevant([], [], tiles));
    assert.ok(streamer.isReady(tiles));
  } finally { await streamer.dispose(); player.dispose(); physics.dispose(); context.dispose(); }
});

test('protected work still takes priority and rejected relevance leaves residency unchanged', async () => {
  const f = fixture();
  try {
    const a = f.tile(0), b = f.tile(1);
    f.streamer.update(relevant([a, b], [a, b], [b]));
    f.streamer.update(relevant([a, b], [a, b], [b]));
    assert.ok(f.streamer.isReady([b]));
    assert.equal(f.streamer.isReady([a]), false);
    const before = f.streamer.getSnapshot();
    // Even a forged object that maps to a warm cache entry cannot change relevance.
    assert.throws(() => f.streamer.update(relevant([a], [{ ...b, worldRevision: 2 }], [a])), /Foreign/);
    assert.deepEqual(f.streamer.getSnapshot(), before);
  } finally { await f.dispose(); }
});

test('oversized relevance is truncated to the budget instead of failing the scene', async () => {
  const f = fixture(); // maxResident 4
  try {
    const tiles = [0, 1, 2, 3, 4, 5, 6, 7].map(x => f.tile(x));
    // Protected tiles win over wanted, wanted over retained-only; the
    // streamer must not throw (owner laptop driving crash, 2026-12-17).
    const relevance = { protected: [tiles[7]], wanted: tiles, retained: [...tiles].reverse() };
    pump(f.streamer, relevance);
    const snapshot = f.streamer.getSnapshot();
    assert.ok(snapshot.resident <= 4);
    assert.ok(f.streamer.isReady([tiles[7]]), 'protected tile survives truncation');
    assert.equal(f.errors.length, 0);
  } finally { await f.dispose(); }
});

test('over-budget collision drops whole optional actors before waiting, even at a tight zoom', async () => {
  const f = fixture();
  try {
    const core = [f.tile(0), f.tile(1)];
    const nearby = { tiles: [f.tile(1), f.tile(2)] };
    const remote = { tiles: [f.tile(3), f.tile(4)] };
    const shared = { tiles: [f.tile(2)] };
    const actors = [nearby, remote, shared];
    const raw = [...core, ...actors.flatMap(actor => actor.tiles)];
    assert.throws(() => f.streamer.update({ protected: raw, wanted: [], retained: [] }), /Protected collision/);
    const result = fitCollisionFootprints(core, actors, 4);
    assert.deepEqual(result.deferred, [remote]);
    // The tight view contributes no extra cells. Without whole-actor
    // deferral it still cannot satisfy the physics gate (5 cells vs 4).
    const plan = { protected: result.tiles, wanted: core, retained: core };
    pump(f.streamer, plan);
    const liveCollision = [...core, ...actors.filter(actor => !result.deferred.includes(actor)).flatMap(actor => actor.tiles)];
    assert(f.streamer.isReady(liveCollision));
    assert(!f.streamer.isReady(raw));
    assert.equal(f.streamer.getSnapshot().resident, 3);

    // Advance over a seam when every slot is occupied. Collision has
    // priority over the old view and no half-footprint is simulated.
    const next = fitCollisionFootprints([f.tile(1), f.tile(2)], [{ tiles: [f.tile(3), f.tile(4)] }], 4);
    pump(f.streamer, { protected: next.tiles, wanted: [...core, f.tile(5)], retained: [] });
    assert(f.streamer.isReady(next.tiles));
    assert.equal(f.streamer.getSnapshot().peakResident, 4);
    assert.equal(f.errors.length, 0);
  } finally { await f.dispose(); }
});
