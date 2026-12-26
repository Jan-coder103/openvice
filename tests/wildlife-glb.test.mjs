import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const cases = [
  ['crow-base', ['Fly', 'Idle', 'Walk'], 1_100_000],
  ['shore-crab-6889f5', ['Walk Sideways'], 700_000],
];

for (const [id, names, budget] of cases) {
  test(`D-126 ${id} retains playable clips within its size budget`, async () => {
    const bytes = readFileSync(new URL(`../public/models/wildlife/${id}.glb`, import.meta.url));
    assert.ok(bytes.byteLength < budget);
    const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const { scene, animations } = await new GLTFLoader().parseAsync(data, '');
    assert.ok(scene.getObjectByProperty('isSkinnedMesh', true));
    assert.deepEqual(animations.map(clip => clip.name).sort(), names);
    for (const clip of animations) {
      assert.ok(clip.duration > 0 && clip.tracks.length > 0 && clip.validate());
      for (const track of clip.tracks) {
        const duration = track.times.at(-1) - track.times[0];
        assert.ok(track.times.length <= duration * 31 + 2,
          `${clip.name}/${track.name}: too many keyframes for ${duration}s`);
      }
    }
  });
}

test('D-126 the real crab rig holds and resumes its walk pose without an Idle clip', async t => {
  const { Group } = await import('three/webgpu');
  const { createWildlifeLayer } = await import('../src/rendering/wildlife.ts');
  const bytes = readFileSync(new URL('../public/models/wildlife/shore-crab-6889f5.glb', import.meta.url));
  t.mock.method(globalThis, 'fetch', async () => new Response(bytes));
  const root = new Group();
  const prepared=[];
  const layer = createWildlifeLayer(root, {
    getModel: () => ({ category: 'wildlife' }),
    getModelUrl: () => '/test-crab.glb',
  }, undefined, async (id,source)=>{assert.equal(source.parent,null);prepared.push(id)}, true);
  t.after(() => layer.dispose());
  const crab = layer.add({ id: 'shore-crab', model: 'shore-crab-6889f5', scale: 3.2, clip: 'Walk Sideways' });
  crab.move({ x: 0, z: 0, yaw: 0, moving: true, seconds: 0 });
  for (let i = 0; i < 50 && layer.snapshot().models['shore-crab'] === 'loading'; i++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(layer.snapshot().models['shore-crab'], 'ready');
  assert.deepEqual(prepared,['shore-crab-6889f5']);
  crab.move({ x: .1, z: 0, yaw: 0, moving: true, seconds: .2 });
  const rig = () => layer.snapshot().rigs[0];
  const runningTime = rig().time;
  assert.equal(rig().clip, 'Walk Sideways');
  assert.ok(runningTime > 0);
  crab.move({ x: .1, z: 0, yaw: .3, moving: false, seconds: .2 });
  crab.move({ x: .1, z: 0, yaw: 1, moving: false, seconds: .6 });
  assert.equal(rig().time, runningTime);
  assert.equal(root.children[0].rotation.y, 1);
  crab.move({ x: .2, z: 0, yaw: 1, moving: true, seconds: .7 });
  assert.ok(rig().time > runningTime);
  crab.dispose();
  assert.equal(root.children.length, 0);
});
