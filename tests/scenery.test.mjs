import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Group, Mesh } from 'three/webgpu';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createSceneryLayer, emptyScenerySnapshot } from '../src/rendering/scenery.ts';
import { buildIslandMesh, DISTRICT_BUILDINGS, DOCK, ISLAND_TILE_SIZE, surfaceAt } from '../src/world/island.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';

const registry = createAssetRegistry(JSON.parse(await readFile(new URL('../public/models/manifest.json', import.meta.url))));
const plan = createSceneryPlan('island-v1');
const tile = (x,z) => ({ min: {x,z}, max: {x:x+ISLAND_TILE_SIZE,z:z+ISLAND_TILE_SIZE} });

test('scenery is deterministic, uses approved assets, and does not change district or dock collision', () => {
  assert.deepEqual(plan.placements, createSceneryPlan('island-v1').placements);
  assert.equal(new Set(plan.placements.map(p => p.id)).size, plan.placements.length);
  for (const p of plan.placements) {
    const model = registry.getModel(p.model);
    assert.equal(model.redistribution.status, 'approved');
    assert(!p.model.includes('slipway-ramp'));
    assert(p.scale.every(n => Number.isFinite(n) && n > 0));
    if (p.id.startsWith('beach:')) assert.equal(surfaceAt({ x:p.position[0], z:p.position[2] }), 'sand');
    if (p.trim === 'deck') {
      assert(Math.abs(p.position[1] + p.scale[1] * 1.2 - .074) < 1e-10);
      assert(p.bounds.min.z >= DOCK.tip && p.bounds.min.x >= DOCK.headWest);
      assert(p.bounds.max.z < -216 && p.bounds.max.x <= DOCK.headEast);
    }
    const plot = DISTRICT_BUILDINGS.find(plot => plot.id === p.id);
    if (plot) assert.equal(p.yaw, plot.side > 0 ? Math.PI : 0);
  }
  const footprints = plan.placements.filter(p => p.replaces);
  for (const p of footprints) {
    const { min, max } = p.bounds;
    for (let x = Math.floor(min.x / 20) * 20; x < max.x; x += 20) {
      for (let z = Math.floor(min.z / 20) * 20; z < max.z; z += 20) {
        const bounds = tile(x,z);
        const unchanged = buildIslandMesh(bounds);
        const partitioned = buildIslandMesh(bounds, 'tile', plan.changes);
        assert.deepEqual(unchanged.collider, partitioned.collider);
        assert.equal(unchanged.positions.length, partitioned.positions.length
          + (partitioned.fallbacks ?? []).reduce((n, part) => n + part.positions.length, 0));
        assert(plan.inTile(bounds).some(site => site.id === p.id));
      }
    }
  }
  assert(plan.inTile(tile(300,-240)).some(p => p.id === 'dock:boardwalk-3'));
  assert(plan.inTile(tile(300,-220)).some(p => p.id === 'dock:boardwalk-3'));
});

test('scenery hides fallback on load, shares one instance across seams, and clears on release', async t => {
  const plot = plan.placements.find(p => p.id === 'harbor-east-3');
  const bytes = await readFile(new URL(`../public/${registry.getModel(plot.model).path}`, import.meta.url));
  let resolveResponse, fetchCount = 0;
  t.mock.method(globalThis, 'fetch', () => {
    fetchCount++;
    return new Promise(resolve => { resolveResponse = resolve; });
  });
  const scene = new Group();
  const layer = createSceneryLayer(scene, registry);
  const a = new Mesh(), b = new Mesh();
  const refA = layer.addTile([plot], new Map([[plot.id, a]]));
  const refB = layer.addTile([plot], new Map([[plot.id, b]]));
  assert.equal(fetchCount, 1);
  assert.equal(layer.snapshot().fallbackPieces, 2);
  resolveResponse(new Response(bytes));
  for (let i=0; i<80 && !layer.snapshot().placed.length; i++) await new Promise(resolve => setTimeout(resolve,5));
  assert.deepEqual(layer.snapshot().placed, [plot.id]);
  assert.equal(scene.children.length, 1);
  assert.equal(a.visible, false);
  assert.equal(b.visible, false);
  refA.dispose();
  assert.equal(scene.children.length, 1);
  refB.dispose();
  assert.equal(scene.children.length, 0);
  const refC = layer.addTile([plot], new Map([[plot.id, a]]));
  assert.equal(scene.children.length, 1);
  assert.equal(fetchCount, 1);
  refC.dispose();
  layer.dispose();
  assert.deepEqual(layer.snapshot(), emptyScenerySnapshot);
  a.geometry.dispose(); b.geometry.dispose();
  a.material.dispose(); b.material.dispose();
});

test('static scenery batches keep shared placement references and release per-batch resources', async t => {
  const members = plan.placements.filter(p => p.model === 'boardwalk-deck-run-c1f678');
  assert.equal(members.length, 4);
  assert.equal(new Set(members.map(p => p.staticBatch)).size, 1);
  assert.ok(members.every(p => p.staticBatch?.endsWith('@15,-12')));
  const houses = plan.placements.filter(p => p.staticBatch?.endsWith('@11,-11'));
  assert.deepEqual(houses.map(p => p.id), ['harbor-west-3', 'harbor-east-4']);
  const bytes = await readFile(new URL(`../public/${registry.getModel(members[0].model).path}`, import.meta.url));
  let finish, requests = 0;
  t.mock.method(globalThis, 'fetch', () => { requests++; return new Promise(resolve => { finish = resolve; }); });
  const scene = new Group();
  const layer = createSceneryLayer(scene, registry);
  t.after(() => layer.dispose());
  const first = layer.addTile(members, new Map());
  const last = layer.addTile(members.slice(-1), new Map());
  finish(new Response(bytes));
  for (let i=0; i<80 && !layer.snapshot().placed.length; i++) await new Promise(resolve => setTimeout(resolve,5));
  const all = scene.children.slice();
  assert.ok(all.length > 0);
  assert.ok(all.every(mesh => mesh.isInstancedMesh && mesh.count === 4 && mesh.castShadow && mesh.receiveShadow && mesh.boundingSphere));
  const [a] = all;
  const { Matrix4, Vector3 } = await import('three/webgpu');
  const matrix = new Matrix4(), position = new Vector3();
  a.getMatrixAt(3, matrix);
  assert.ok(position.setFromMatrixPosition(matrix).distanceTo(new Vector3(...members[3].position)) < 0.00005);
  let disposed = 0, geometryDisposed = 0;
  a.addEventListener('dispose', () => disposed++);
  a.geometry.addEventListener('dispose', () => geometryDisposed++);
  first.dispose();
  assert.equal(disposed, 1);
  assert.equal(geometryDisposed, 0);
  assert.deepEqual(layer.snapshot().placed, [members[3].id]);
  assert.ok(scene.children.every(mesh => mesh.count === 1));
  assert.equal(scene.children[0].geometry, a.geometry);
  last.dispose();
  assert.equal(scene.children.length, 0);
  const returned = layer.addTile(members, new Map());
  assert.equal(requests, 1);
  assert.deepEqual(layer.snapshot().placed, members.map(p => p.id).sort());
  assert.ok(scene.children.every(mesh => mesh.count === 4));
  returned.dispose();
  layer.dispose();
  assert.equal(geometryDisposed, 1);
  assert.deepEqual(layer.snapshot(), emptyScenerySnapshot);
});

test('D-138 benches, hydrants and bus shelters stand on concrete sidewalks', async () => {
  const { createSceneryPlan } = await import('../src/world/scenery.ts');
  const { CURB_HEIGHT, curbHeightAt, surfaceAt } = await import('../src/world/island.ts');
  const furniture = createSceneryPlan('island-v1').placements.filter(p => p.id.startsWith('street:'));
  for (const kind of ['bench', 'hydrant', 'shelter'])
    assert.ok(furniture.some(p => p.id.includes(kind)), kind);
  assert.ok(furniture.length < 80, `bounded count ${furniture.length}`);
  for (const p of furniture)
    assert.equal(surfaceAt({ x: p.position[0], z: p.position[2] }), 'concrete', p.id);
  // Benches lie along the road at the back edge of the sidewalk, not
  // across it: both ends stay on concrete and a walking strip of at
  // least half a metre stays clear in front of bench and hydrant alike
  // (owner feedback 2026-12-17). Shelters keep their pads behind the
  // sidewalk, covered by the F112 bus-service checks.
  for (const p of furniture.filter(p => !p.id.includes('shelter'))) {
    const [x, y, z] = p.position;
    const bench = p.id.includes('bench');
    const halfDepth = bench ? .37 : .26;
    const facing = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
    if (bench) for (const d of [-.85, .85]) {
      const end = { x: x + Math.cos(p.yaw) * d, z: z - Math.sin(p.yaw) * d };
      assert.equal(surfaceAt(end), 'concrete', `${p.id} end on concrete`);
    }
    if (curbHeightAt({ x, z }) > 0) {
      assert.ok(Math.abs(y - (.032 + CURB_HEIGHT)) < 1e-9, `${p.id} on the sidewalk top`);
      const clear = { x: x + facing.x * (halfDepth + .5), z: z + facing.z * (halfDepth + .5) };
      assert.ok(curbHeightAt(clear) > 0, `${p.id} leaves a clear walking strip`);
    }
  }
});

test('benches and bus shelters are solid and never optional-hidden', async () => {
  const { scenerySolidBoxes } = await import('../src/world/scenery.ts');
  const furniture = plan.placements.filter(p =>
    ['park-bench-dc8b62', 'wooden-bench-661da4', 'bus-shelter-f786b4'].includes(p.model));
  assert.ok(furniture.length >= 70, `bounded furniture ${furniture.length}`);
  for (const p of furniture) {
    assert.equal(p.optional, undefined, `${p.id} collision must stay visible`);
    assert.ok(p.solids?.length, `${p.id} has solids`);
    for (const box of scenerySolidBoxes(p)) {
      assert.ok([box.position.x, box.position.y, box.position.z].every(Number.isFinite), p.id);
      assert.ok(box.halfExtents.x > 0 && box.halfExtents.y > 0 && box.halfExtents.z > 0, p.id);
    }
  }
  // Shelter: back/side walls solid, +Z entrance and interior open.
  const inside = (p, u, v) => p.solids.some(s => s.base < 1
    && Math.abs(u - s.offset[0]) <= s.halfExtents[0]
    && Math.abs(v - s.offset[1]) <= s.halfExtents[1]);
  for (const shelter of furniture.filter(p => p.model === 'bus-shelter-f786b4')) {
    assert.ok(inside(shelter, 0, -.88), `${shelter.id} back wall`);
    assert.ok(inside(shelter, -1.93, 0) && inside(shelter, 1.93, 0), `${shelter.id} side walls`);
    assert.ok(!inside(shelter, 0, 0), `${shelter.id} interior open`);
    assert.ok(!inside(shelter, 0, .95), `${shelter.id} entrance open`);
    assert.ok(shelter.solids.some(s => s.base >= 2.3), `${shelter.id} roof solid`);
  }
  for (const bench of furniture.filter(p => p.model !== 'bus-shelter-f786b4'))
    assert.ok(inside(bench, 0, 0), `${bench.id} seat blocked`);
});

test('bench and shelter solids block a walking capsule and a car body', async () => {
  const { scenerySolidBoxes } = await import('../src/world/scenery.ts');
  const { initializePhysicsDependency, createPhysicsSimulation } = await import('../src/physics/index.ts');
  await initializePhysicsDependency();
  const bench = plan.placements.find(p => p.id.startsWith('street:bench'));
  const shelter = plan.placements.find(p => p.model === 'bus-shelter-f786b4');
  const run = (placement, local) => {
    const sim = createPhysicsSimulation(1 / 60);
    try {
      sim.createCuboid({ kind: 'fixed', position: { x: placement.position[0], y: -.5, z: placement.position[2] },
        halfExtents: { x: 30, y: .5, z: 30 } });
      for (const box of scenerySolidBoxes(placement))
        sim.createCuboid({ kind: 'fixed', ...box });
      const cos = Math.cos(placement.yaw), sin = Math.sin(placement.yaw);
      const at = (u, v) => ({ x: placement.position[0] + u * cos + v * sin,
        z: placement.position[2] - u * sin + v * cos });
      // Walk into the solid from local +Z; the capsule must stop outside it.
      const start = at(local.u, local.v + 2.2);
      const walker = sim.createCharacter({ ...start, y: .92 }, { x: .35, y: .9, z: .35 });
      const dir = at(local.u, local.v);
      const dx = dir.x - start.x, dz = dir.z - start.z, len = Math.hypot(dx, dz);
      for (let i = 0; i < 120; i++) {
        sim.setCharacterVelocity(walker, { x: dx / len * 4, z: dz / len * 4 });
        sim.step();
      }
      const end = sim.getPose(walker).position;
      const travelled = Math.hypot(end.x - start.x, end.z - start.z);
      assert.ok(travelled < 2.2 - .3, `${placement.id} stops walker after ${travelled.toFixed(2)} m`);
      // A car-sized body resting against the same solid is not clear there.
      const target = at(local.u, local.v);
      assert.equal(sim.isRoadSpawnClear({ ...target, y: .8 },
        { x: .9, y: .75, z: 2.2 }, placement.yaw), false, `${placement.id} blocks car footprint`);
    } finally { sim.dispose(); }
  };
  run(bench, { u: 0, v: 0 });
  run(shelter, { u: 0, v: -.88 });
});

test('automatic scenery preparation uses finished instanced source before removing fallback', async t => {
  const plot=plan.placements.find(p=>p.id==='harbor-east-3');
  const bytes=await readFile(new URL(`../public/${registry.getModel(plot.model).path}`,import.meta.url));
  let prepared,finish,requests=0;
  t.mock.method(globalThis,'fetch',async()=>{requests++;return new Response(bytes)});
  const scene=new Group(), fallback=new Mesh();
  const layer=createSceneryLayer(scene,registry,undefined,undefined,true,(id,root)=>{
    assert.equal(id,plot.model);prepared=root;return new Promise(resolve=>{finish=resolve});
  });
  t.after(()=>{layer.dispose();fallback.geometry.dispose();fallback.material.dispose()});
  const ref=layer.addTile([plot],new Map([[plot.id,fallback]]));
  for(let i=0;i<80&&!finish;i++)await new Promise(r=>setTimeout(r,5));
  assert.equal(typeof finish,'function');assert.equal(prepared.parent,null);
  assert(prepared.children.every(mesh=>mesh.isInstancedMesh&&mesh.count===1&&mesh.castShadow&&mesh.receiveShadow));
  assert.equal(fallback.visible,true);assert.equal(scene.children.length,0);
  finish();for(let i=0;i<80&&!layer.snapshot().placed.length;i++)await new Promise(r=>setTimeout(r,5));
  assert.equal(fallback.visible,false);assert.equal(requests,1);
  const live=scene.getObjectByProperty('isInstancedMesh',true);
  assert(prepared.children.some(mesh=>mesh.geometry===live.geometry&&mesh.material===live.material));
  let disposed=0;prepared.children[0].addEventListener('dispose',()=>disposed++);
  ref.dispose();assert.equal(disposed,0);layer.dispose();assert.equal(disposed,1);
});

test('movable vehicle art follows moveVehicle regardless of id prefix; static art does not', async t => {
  // Regression: jet-ski:charter / hospital:ambulance / courthouse:cruiser were
  // silently dropped by an id-prefix whitelist, so the model stayed at spawn
  // while physics, sound and sirens drove away.
  t.mock.method(globalThis, 'fetch', () => new Promise(() => {}));
  const scene = new Group();
  const layer = createSceneryLayer(scene, registry);
  t.after(() => layer.dispose());
  const bounds = tile(0, 0);
  for (const id of ['jet-ski:charter', 'hospital:ambulance', 'courthouse:cruiser', 'parked:1', 'boat:marina']) {
    const fallback = new Mesh();
    const placement = { id, model: 'codex-jet-ski', position: [0, 0, 0], scale: [1, 1, 1], yaw: 0, bounds, movable: true };
    const ref = layer.addTile([placement], new Map([[id, fallback]]));
    layer.moveVehicle(id, { position: [10, 0, -5], yaw: 0 });
    assert.equal(fallback.matrix.elements[12], 10, `${id} fallback x`);
    assert.equal(fallback.matrix.elements[14], -5, `${id} fallback z`);
    ref.dispose();
    fallback.geometry.dispose(); fallback.material.dispose();
  }
  const still = new Mesh();
  const placement = { id: 'static:bench', model: 'codex-jet-ski', position: [0, 0, 0], scale: [1, 1, 1], yaw: 0, bounds };
  const ref = layer.addTile([placement], new Map([[placement.id, still]]));
  layer.moveVehicle(placement.id, { position: [10, 0, -5], yaw: 0 });
  assert.equal(still.matrixAutoUpdate, true, 'static scenery must not move');
  ref.dispose();
  still.geometry.dispose(); still.material.dispose();
});

test('F149 tile-parked original cars are built movable so their art follows physics', async t => {
  // Regression: main.ts built the tile placement for parked:* sites without
  // movable, so scenery.moveVehicle returned early and a driven parked car
  // left its model at the spawn bay. Pin the construction site, then prove
  // the art sync for that exact placement shape.
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const construction = main.match(/\.\.\.activeSites\.map\(site => \(\{[\s\S]*?\}\)\)/);
  assert.ok(construction, 'activeSites placement construction found');
  assert.match(construction[0], /movable: true/, 'parked placement is movable');
  t.mock.method(globalThis, 'fetch', () => new Promise(() => {}));
  const layer = createSceneryLayer(new Group(), registry);
  t.after(() => layer.dispose());
  const fallback = new Mesh();
  const placement = { id: 'parked:6', model: 'boxy-delivery-van-a3ceae',
    position: [0, 0, 0], scale: [.84, .84, .84], yaw: 0,
    bounds: tile(0, 0), movable: true };
  const ref = layer.addTile([placement], new Map([['parked:6', fallback]]));
  layer.moveVehicle('parked:6', { position: [16, 0, 12], yaw: 0 });
  assert.equal(fallback.matrix.elements[12], 16, 'fallback x follows the body');
  assert.equal(fallback.matrix.elements[14], 12, 'fallback z follows the body');
  ref.dispose();
  fallback.geometry.dispose(); fallback.material.dispose();
});
