import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Group } from 'three/webgpu';
import { createPropVisual, createStreetLampArt, STREET_LAMP_MODEL } from '../src/rendering/props.ts';

const id = STREET_LAMP_MODEL;
const bytes = await readFile(new URL(`../public/models/props/street/${id}.glb`, import.meta.url));
const registry = { getModelUrl: () => `/${id}.glb` };
const definition = { id: 'street-light', model: id, collider: { center: [0, 2, 0], halfExtents: [.2, 2, .2] } };
function mesh(root) { return root.getObjectByProperty('isMesh', true); }
async function until(predicate) {
  for (let i = 0; i < 80; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.fail('lamp preparation did not settle');
}

test('streamed lamps share one prepared asset, preserve the loading proxy and drop clone bindings only', async t => {
  let fetches = 0, release, warmRoot;
  t.mock.method(globalThis, 'fetch', async () => { fetches++; return new Response(bytes); });
  const world = new Group();
  const art = createStreetLampArt(registry, (key, root) => {
    assert.equal(key, id); warmRoot = root;
    return new Promise(resolve => { release = resolve; });
  });
  const first = createPropVisual(world, registry, definition, art);
  const second = createPropVisual(world, registry, definition, art);
  t.after(() => { first.dispose(); second.dispose(); art.dispose(); });
  await until(() => release);
  assert.equal(fetches, 1);
  assert.equal(warmRoot.parent, null);
  assert.equal(world.children[0].children[0].visible, true);
  release();
  await until(() => first.state() === 'ready' && second.state() === 'ready');
  const a = mesh(world.children[0].children[1]), b = mesh(world.children[1].children[1]);
  assert.notEqual(a, b);
  assert.equal(a.geometry, b.geometry);
  assert.equal(a.material, b.material);
  assert.equal(a.frustumCulled, true);
  let objectDisposals = 0, materialDisposals = 0;
  a.addEventListener('dispose', () => objectDisposals++);
  a.material.addEventListener('dispose', () => materialDisposals++);
  first.dispose();
  assert.equal(objectDisposals, 1);
  assert.equal(materialDisposals, 0);
  assert.equal(world.children.length, 1);
  second.dispose();
  art.dispose();
  assert.equal(materialDisposals, 1);
});
