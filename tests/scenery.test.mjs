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
