import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Frustum, Group, Matrix4, PerspectiveCamera, Sphere } from 'three/webgpu';
import { createVegetationLayer, emptyVegetationSnapshot } from '../src/rendering/vegetation.ts';

const palm = 'palm-tree-a307da';
const manifest = JSON.parse(await readFile(new URL('../public/models/manifest.json', import.meta.url), 'utf8'));
const model = manifest.models.find(asset => asset.id === palm);
const bytes = await readFile(new URL(`../public/${model.path}`, import.meta.url));
const registry = { getModel: () => model, getModelUrl: () => `/${model.path}` };
const planting = (x, z) => ({ id: `${x},${z}`, model: palm, origin: { x, z }, scale: 1.1, yaw: .65 });
const until = async predicate => {
  for (let i = 0; i < 80; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.fail('vegetation did not settle');
};

test('tile batches share model resources and cull full canopy bounds; eviction releases buffers only', async t => {
  let fetches = 0;
  t.mock.method(globalThis, 'fetch', async () => { fetches++; return new Response(bytes); });
  const scene = new Group();
  const layer = createVegetationLayer(scene, registry);
  t.after(() => layer.dispose());
  const near = layer.addTile('test-tile', [planting(0, 0), planting(9, -1)]);
  const far = layer.addTile('far-tile', [planting(160, 0)]);
  await until(() => layer.snapshot().models[palm] === 'ready');
  assert.equal(fetches, 1);
  assert.deepEqual(layer.snapshot(), {
    models: { [palm]: 'ready' }, instances: { [palm]: 3 }, batches: 2, cachedPrimitives: 1, instanceBufferBytes: 192,
  });
  const [nearGroup, farGroup] = scene.children;
  const camera = new PerspectiveCamera(35, 1, .1, 200);
  camera.position.set(0, 20, 20);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const frustum = new Frustum().setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
  scene.updateMatrixWorld(true);
  for (let j = 0; j < nearGroup.children.length; j++) {
    const a = nearGroup.children[j], b = farGroup.children[j];
    assert.equal(a.geometry, b.geometry);
    assert.equal(a.material, b.material);
    assert.equal(a.count, 2);
    assert(a.isInstancedMesh);
    assert(frustum.intersectsObject(a));
    assert(!frustum.intersectsObject(b));
    for (let i = 0; i < a.count; i++) {
      const matrix = new Matrix4();
      a.getMatrixAt(i, matrix);
      const full = new Sphere().copy(a.geometry.boundingSphere).applyMatrix4(matrix);
      assert(a.boundingSphere.center.distanceTo(full.center) + full.radius <= a.boundingSphere.radius + 1e-8);
    }
  }
  const oldBatch = nearGroup.children[0];
  let batchDisposals = 0, geometryDisposals = 0;
  nearGroup.children.forEach(batch => {
    batch.addEventListener('dispose', () => batchDisposals++);
    batch.geometry.addEventListener('dispose', () => geometryDisposals++);
  });
  near.dispose();
  near.dispose();
  assert.equal(batchDisposals, 1);
  assert.equal(geometryDisposals, 0);
  assert.equal(layer.snapshot().instanceBufferBytes, 64);
  const returned = layer.addTile('test-tile', [planting(0, 0), planting(9, -1)]);
  assert.equal(fetches, 1);
  assert.equal(layer.snapshot().instanceBufferBytes, 192);
  const newBatch = scene.children.at(-1).children[0];
  assert.equal(newBatch.userData.traceAssetId, palm);
  assert.equal(newBatch.userData.traceSubjectId, oldBatch.userData.traceSubjectId);
  assert.notEqual(newBatch.id, oldBatch.id);
  returned.dispose();
  far.dispose();
  assert.equal(layer.snapshot().batches, 0);
  assert.equal(layer.snapshot().cachedPrimitives, 1);
  layer.dispose();
  assert.deepEqual(layer.snapshot(), emptyVegetationSnapshot);
  assert.equal(geometryDisposals, 1);
  assert.equal(scene.children.length, 0);
});

test('a late vegetation response cannot repopulate evicted tiles or a stopped scene', async t => {
  let respond;
  let signal;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    signal = init.signal;
    return new Promise(resolve => { respond = resolve; });
  });
  const scene = new Group();
  const layer = createVegetationLayer(scene, registry);
  const evicted = layer.addTile('test-tile', [planting(0, 0)]);
  evicted.dispose();
  assert.equal(scene.children.length, 0);
  respond(new Response(bytes));
  await until(() => layer.snapshot().models[palm] === 'ready');
  assert.equal(layer.snapshot().batches, 0);
  const tile = layer.addTile('test-tile', [planting(0, 0)]);
  assert.equal(layer.snapshot().batches, 1);
  layer.dispose();
  tile.dispose();
  assert.equal(signal.aborted, true);
  assert.deepEqual(layer.snapshot(), emptyVegetationSnapshot);
  assert.equal(scene.children.length, 0);

  const stopped = createVegetationLayer(scene, registry);
  stopped.addTile('test-tile', [planting(0, 0)]);
  stopped.dispose();
  assert.equal(signal.aborted, true);
  // A deliberately non-cooperative request resolves despite the abort.
  respond(new Response(bytes));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(stopped.snapshot(), emptyVegetationSnapshot);
  assert.equal(scene.children.length, 0);
});

test('tree collision has a visible trunk fallback before loading and after an asset failure', async t => {
  const replies = [];
  t.mock.method(globalThis, 'fetch', () => new Promise(resolve => { replies.push(resolve); }));
  const scene = new Group();
  const layer = createVegetationLayer(scene, registry);
  try {
    const tile = layer.addTile('test-tile', [planting(4, 5), { ...planting(7, 8), model: 'bush-8bb596' }]);
    const [group] = scene.children;
    assert.equal(group.children.length, 1, 'only a tree gets fallback art');
    const [fallback] = group.children;
    assert.equal(fallback.count, 1, 'the full-height trunk is visible');
    for (const reply of replies) reply(new Response(null, { status: 404 }));
    await until(() => layer.snapshot().models[palm] === 'unavailable'
      && layer.snapshot().models['bush-8bb596'] === 'unavailable');
    assert.equal(group.children[0], fallback);
    tile.dispose();
    assert.equal(scene.children.length, 0);
  } finally { layer.dispose(); }
});

test('palm preparation keeps the trunk visible and never installs into an evicted tile', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(bytes));
  const scene = new Group();
  let resolvePreparation, target;
  const layer = createVegetationLayer(scene, registry, undefined, (id, object) => {
    assert.equal(id, palm);
    target = object;
    return new Promise(resolve => { resolvePreparation = resolve; });
  });
  const first = layer.addTile('first', [planting(0, 0)]);
  await until(() => resolvePreparation);
  assert.equal(scene.children[0].children.length, 1);
  assert.match(scene.children[0].children[0].userData.traceSubjectId, /^vegetation-fallback/);
  assert.equal(target.parent, null);
  first.dispose();
  layer.addTile('second', [planting(45, 50)]);
  resolvePreparation();
  await until(() => layer.snapshot().models[palm] === 'ready');
  assert.equal(scene.children.length, 1);
  assert.equal(scene.children[0].children[0].geometry, target.children[0].geometry);
  assert.equal(scene.children[0].children[0].material, target.children[0].material);
  layer.dispose();
  assert.deepEqual(layer.snapshot(), emptyVegetationSnapshot);
});

test('automatic preparation includes non-palm vegetation with the real instance layout', async t => {
  const id='tropical-fern-bush-c70147', model=manifest.models.find(asset=>asset.id===id);
  const data=await readFile(new URL(`../public/${model.path}`,import.meta.url));
  t.mock.method(globalThis,'fetch',async()=>new Response(data));
  let finish, template;
  const scene=new Group(), layer=createVegetationLayer(scene,{getModel:()=>model,getModelUrl:()=>model.path},undefined,(asset,root)=>{
    assert.equal(asset,id);template=root;return new Promise(resolve=>{finish=resolve});
  },true);
  t.after(()=>layer.dispose());
  layer.addTile('fern',[{...planting(0,0),model:id}]);
  await until(()=>finish);
  assert.equal(layer.snapshot().models[id],'loading');
  assert.equal(template.parent,null);
  assert(template.children.every(mesh=>mesh.isInstancedMesh&&mesh.count===1&&mesh.castShadow&&!mesh.receiveShadow));
  finish();await until(()=>layer.snapshot().models[id]==='ready');
  const live=scene.getObjectByProperty('isInstancedMesh',true);
  assert(template.children.some(mesh=>mesh.geometry===live.geometry&&mesh.material===live.material));
});
