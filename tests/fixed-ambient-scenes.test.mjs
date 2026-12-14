import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFixedAmbientScenes } from '../src/gameplay/ambient-scenes.ts';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
import { isInsideBuildingSolid, surfaceAt } from '../src/world/island.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';
import { ROADSIDE_FIXTURES, CAFE_PATIO, overlapsRetail } from '../src/world/retail-fixtures.ts';

const expand = ({ min, max }, metres) => ({
  min: { x: min.x - metres, z: min.z - metres }, max: { x: max.x + metres, z: max.z + metres },
});
const supported = point => {
  assert.ok(['grass', 'sand', 'concrete'].includes(surfaceAt(point)), JSON.stringify(point));
  assert.equal(isInsideBuildingSolid(point, .18), false, JSON.stringify(point));
};

test('F080 has five fixed scenes with supported off-road props and continuous bounded cast paths', () => {
  assert.equal(FIXED_AMBIENT_SITES.length, 5);
  const roles = new Set();
  const scenery = createSceneryPlan('island-v1').placements;
  const vegetation = createVegetationPlanner('island-v1');
  for (const site of FIXED_AMBIENT_SITES) {
    for (const placement of [...scenery, ...ROADSIDE_FIXTURES, CAFE_PATIO]) {
      assert.equal(overlapsRetail(placement.bounds, site.bounds), false, site.id + ' ' + placement.id);
    }
    for (const plant of vegetation(expand(site.bounds, 6))) {
      assert.equal(overlapsRetail(plant.clearance, site.bounds), false, site.id + ' ' + plant.id);
    }
    for (const prop of site.boxes) {
      assert.equal(prop.solid, false);
      for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
        const point = { x: prop.position.x + prop.halfExtents.x * x, z: prop.position.z + prop.halfExtents.z * z };
        supported(point);
      }
    }
    let previous;
    for (let n = 0; n < 180; n++) {
      const current = site.sample(n / 15);
      assert.ok(current.length >= 2 && current.length <= 3);
      for (const [i, actor] of current.entries()) {
        const { pose } = actor;
        roles.add(actor.role);
        assert.ok(pose.x >= site.bounds.min.x && pose.x <= site.bounds.max.x
          && pose.z >= site.bounds.min.z && pose.z <= site.bounds.max.z, actor.id);
        supported(pose);
        if (previous) {
          assert.equal(actor.id, previous[i].id);
          const prior = previous[i].pose;
          assert.ok(Math.hypot(pose.x - prior.x, pose.z - prior.z) < .35, actor.id);
        }
      }
      previous = current;
    }
  }
  assert.deepEqual([...roles], ['musician', 'listener', 'vendor', 'shopper', 'beachgoer', 'jogger', 'child']);
});

test('F080 leases at most one ready scene, retains visible fixtures and releases all handles', () => {
  let fixtures = 0, ready = false;
  const actors = new Map();
  const runtime = createFixedAmbientScenes({
    addFixtureBoxes() { fixtures++; return { dispose() { fixtures--; } }; },
    addResident(id) {
      assert.equal(actors.has(id), false);
      actors.set(id, null);
      return { move(pose) { actors.set(id, pose); }, dispose() { actors.delete(id); } };
    },
  }, () => ready);
  const site = FIXED_AMBIENT_SITES.find(site => site.id === 'harbor-musician');
  const end = FIXED_AMBIENT_SITES.find(site => site.id === 'neighborhood-playground');
  runtime.update(site.anchor, site.bounds, 0);
  assert.equal(runtime.snapshot().id, null);
  ready = true;
  runtime.update(site.anchor, site.bounds, 1);
  assert.equal(runtime.snapshot().id, site.id);
  assert.equal(fixtures, 1);
  assert.equal(actors.size, 2);
  runtime.update(end.anchor, site.bounds, 2);
  assert.equal(runtime.snapshot().id, site.id, 'a visible previous site is not displaced by a nearer one');
  runtime.update(end.anchor, end.bounds, 3);
  assert.equal(runtime.snapshot().id, end.id);
  assert.equal(fixtures, 1);
  assert.equal(actors.size, 2);
  ready = false;
  runtime.update(end.anchor, end.bounds, 4);
  assert.equal(fixtures, 0);
  assert.equal(actors.size, 0);
  assert.deepEqual(runtime.snapshot(), { id: null, fixtures: 0, actors: [] });
  ready = true;
  runtime.update(site.anchor, site.bounds, 5);
  runtime.dispose();
  runtime.dispose();
  assert.equal(fixtures, 0);
  assert.equal(actors.size, 0);
});
