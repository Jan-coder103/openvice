import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBrush, createIslandDraft } from '../src/editor/map.ts';
import { CITY_PRESETS, cityJSON, createCity, createCityHistory, heightAtVertex,
  migrateIslandDraft, mintId, readCityJSON, surfaceAtCell } from '../src/editor/city.ts';
import { createCityRepository, createMemoryCityBackend } from '../src/editor/city-store.ts';
import { compileChunk, createCityCompiler, expandDirty } from '../src/editor/city-compiler.ts';

const f = (x, z) => ({ x, z });
function island() {
  const m = createIslandDraft(123);
  for (const x of [-52, -26, 0, 26, 52]) applyBrush(m, f(x, 0), 37, 'land');
  applyBrush(m, f(0, 0), 20, 'grass');
  applyBrush(m, f(0, 0), 9, 'raise');
  m.spawn = f(0, 0);
  m.roads.push({ kind: 'main', points: [f(-48, 0), f(0, 2), f(48, 0)] });
  m.props.push({ kind: 'house', point: f(6, 8), yaw: .5 });
  m.regions.push({ density: 2, points: [f(-40, -31), f(40, -31), f(40, 26), f(-40, 26)] });
  return m;
}

test('F133 presets are water-first, sparse and round-trip', () => {
  for (const extent of CITY_PRESETS) {
    const doc = createCity(extent, 'Test ' + extent, 7, 'city-test-' + extent);
    assert.equal(doc.tiles.length, 0);
    assert.ok(cityJSON(doc).length < 512, extent + ' m empty city stays tiny');
    assert.deepEqual(readCityJSON(cityJSON(doc)), doc);
  }
  assert.throws(() => createCity(300), /size/);
  assert.throws(() => readCityJSON('{"version":2}'), /identity|format/);
  assert.throws(() => readCityJSON(' '.repeat(17 * 1024 * 1024)), /large/);
});

test('F133 v1 migration preserves metres, heights, roads, props, spawn', () => {
  const draft = island();
  const doc = migrateIslandDraft(draft, 'city-migrated');
  assert.equal(doc.extent, 192);
  assert.equal(doc.cellSize, 3);
  assert.equal(doc.migratedFrom, 1);
  assert.deepEqual(doc.spawn, draft.spawn);
  assert.equal(doc.tiles.length, 16);
  // Every v1 cell and vertex survives exactly.
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++)
    assert.equal(surfaceAtCell(doc, x, z),
      ['water', 'sand', 'grass', 'dirt', 'asphalt', 'concrete'][draft.land[z * 64 + x]]);
  for (let z = 0; z <= 64; z++) for (let x = 0; x <= 64; x++)
    assert.equal(heightAtVertex(doc, x, z), draft.heights[z * 65 + x]);
  assert.equal(doc.roadEdges.length, 1);
  assert.deepEqual(doc.roadEdges[0].points, draft.roads[0].points);
  assert.equal(doc.placements[0].assetId, 'legacy:house');
  assert.equal(doc.zones[0].kind, 'vegetation');
  assert.deepEqual(readCityJSON(cityJSON(doc)), doc);
  // Deterministic ids: migrating twice mints the same entity ids.
  const again = migrateIslandDraft(draft, 'city-migrated');
  assert.deepEqual(again.roadEdges.map(e => e.id), doc.roadEdges.map(e => e.id));
});

test('F133 validation rejects duplicates, dangling refs and out-of-bounds', () => {
  const doc = migrateIslandDraft(island(), 'city-valid');
  const bad = (mutate, pattern) => {
    const copy = structuredClone(doc); mutate(copy);
    assert.throws(() => readCityJSON(JSON.stringify(copy)), pattern);
  };
  bad(c => { c.tiles[1] = c.tiles[0]; }, /Duplicate city tile/);
  bad(c => { c.roadEdges[0].to = 'node-missing'; }, /road edge/);
  bad(c => { c.spawn = f(500, 0); }, /outside/);
  bad(c => { c.tiles[0].surfaces = [1, 3]; }, /cover/);
  bad(c => { c.placements[0].id = c.zones[0].id; }, /duplicate/);
  bad(c => { c.extent = 512; }, /grid|size/);
});

test('F133 undo stores deltas, not document clones', () => {
  const doc = createCity(2048, 'Big', 9, 'city-big');
  const history = createCityHistory();
  const placement = {
    id: mintId(doc, 'place'), assetId: 'house', point: f(10, 10), yaw: 0,
    scale: 1, origin: 'manual', parcelId: null, role: 'static',
  };
  const dirty = history.commit(doc, [{ kind: 'placement', id: placement.id, value: placement }]);
  assert.equal(doc.placements.length, 1);
  assert.ok(dirty.length >= 1);
  assert.ok(history.retainedBytes() < 1024, 'delta stays small on a 2 km map');
  history.undo(doc);
  assert.equal(doc.placements.length, 0);
  history.redo(doc);
  assert.equal(doc.placements.length, 1);
  // Bounded: oldest transactions drop out.
  const small = createCityHistory(2);
  for (let i = 0; i < 5; i++)
    small.commit(doc, [{ kind: 'meta', name: 'Name ' + i, settings: doc.settings }]);
  assert.equal(small.canUndo(), true);
  small.undo(doc); small.undo(doc);
  assert.equal(small.canUndo(), false);
});

test('F133 repository: named cities, autosave backup, recovery, isolation', async () => {
  const backend = createMemoryCityBackend();
  const repo = createCityRepository(backend, () => 1000);
  const a = await repo.create(createCity(512, 'Alpha', 1, 'city-a'));
  await repo.create(createCity(2048, 'Beta', 2, 'city-b'));
  assert.equal((await repo.list()).length, 2);
  await assert.rejects(repo.create(createCity(512, 'Again', 1, 'city-a')), /already exists/);
  a.name = 'Alpha Prime'; a.revision++;
  await repo.save(a, 1);
  assert.equal((await repo.load('city-a')).doc.name, 'Alpha Prime');
  // Corrupt the primary: last-known-good backup recovers the prior revision.
  backend.records.get('city-a').json = '{"version":2,"broken":true}';
  const recovered = await repo.load('city-a');
  assert.equal(recovered.recovered, true);
  assert.equal(recovered.doc.name, 'Alpha');
  // Stale writer rejected.
  const stale = createCity(512, 'Stale', 1, 'city-b'); stale.revision = 1;
  const beta = (await repo.load('city-b')).doc; beta.revision = 5; await repo.save(beta, 1);
  await assert.rejects(repo.save(stale, 1), /changed in another tab/);
  const copy = await repo.copy('city-b', 'Beta copy');
  assert.notEqual(copy.id, 'city-b');
  assert.equal((await repo.list()).length, 3);
  await repo.rename(copy.id, 'Gamma');
  assert.equal((await repo.load(copy.id)).doc.name, 'Gamma');
  const exported = await repo.exportJSON('city-b');
  const imported = await repo.importJSON(exported);
  assert.notEqual(imported.id, 'city-b', 'import never clobbers an existing city');
  await repo.remove(copy.id);
  assert.equal(await repo.load(copy.id), null);
});

test('F133 compiler: seam expansion, chunk content, readiness, bounds', async () => {
  const doc = migrateIslandDraft(island(), 'city-compile');
  assert.deepEqual(expandDirty(doc, ['0:0']).sort(), ['0:0', '0:1', '1:0', '1:1']);
  assert.equal(expandDirty(doc, ['1:1']).length, 9);
  const chunk = compileChunk(doc, 1, 1);
  assert.ok(chunk.landCells > 0);
  assert.equal(chunk.positions.length, chunk.landCells * 18 + chunk.shoreTriangles * 9);
  assert.ok(chunk.collider.indices.length > 0);
  assert.ok(chunk.placements.length + chunk.roadEdges.length + chunk.zones.length > 0);
  const compiler = createCityCompiler({ maxChunks: 4, yieldControl: async () => {} });
  assert.equal(compiler.collisionReady(doc), false);
  await compiler.compile(doc, ['1:1', '2:1', '1:2', '2:2']);
  assert.ok(compiler.stats().retainedChunks <= 4, 'cache stays bounded');
  assert.ok(compiler.stats().retainedBytes > 0);
  const wide = createCityCompiler({ yieldControl: async () => {} });
  await wide.compile(doc, ['1:1', '2:1', '1:2', '2:2']);
  assert.equal(wide.collisionReady(doc), true);
  doc.revision++;
  assert.equal(wide.collisionReady(doc), false, 'stale revision is not play-ready');
});

test('F133 compiler discards superseded revisions', async () => {
  const doc = migrateIslandDraft(island(), 'city-stale');
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let yields = 0;
  const compiler = createCityCompiler({
    yieldControl: async () => { if (++yields === 1) await gate; },
  });
  const first = compiler.compile(doc, ['1:1']);
  doc.revision++;
  const second = compiler.compile(doc, ['1:1']);
  release();
  await Promise.all([first, second]);
  assert.ok(compiler.stats().discarded >= 1);
  assert.equal(compiler.get('1:1').revision, doc.revision);
});

test('F133 large-map compile stays tile-bounded, not full-map', async () => {
  const doc = createCity(2048, 'Huge', 3, 'city-huge');
  const compiler = createCityCompiler({ yieldControl: async () => {} });
  const started = performance.now();
  const installed = await compiler.compile(doc, ['16:16']);
  const ms = performance.now() - started;
  assert.equal(installed.length, 9, 'one dirty tile compiles itself plus seams only');
  assert.ok(ms < 1000, 'empty-water neighbourhood compiles fast: ' + ms.toFixed(1) + ' ms');
});
