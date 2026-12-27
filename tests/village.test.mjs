import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIslandMesh, isInsideBuildingSolid, surfaceAt } from '../src/world/island.ts';
import { VILLAGE, VILLAGE_PLACEMENTS, insideVillageSolid } from '../src/world/village.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';
import { GOLDEN_PALMS } from '../src/gameplay/golden-palms.ts';

const overlaps = (a, b) => a.min.x < b.max.x && a.max.x > b.min.x
  && a.min.z < b.max.z && a.max.z > b.min.z;

test('F125 village lines the rural north road, clear of palms and crossings', () => {
  assert.ok(VILLAGE.bounds.min.x > 656, 'west of the 652 crossing band');
  for (const plot of VILLAGE.plots)
    assert.ok(plot.x + plot.halfX <= 782, plot.id + ' clear of 792 crossing');
  for (const palm of GOLDEN_PALMS)
    assert.ok(Math.hypot(VILLAGE.center.x - palm.x,
      VILLAGE.center.z - palm.z) > 40, palm.id);
  assert.equal(surfaceAt(VILLAGE.center), 'asphalt', 'main street');
  assert.equal(surfaceAt(VILLAGE.preview), 'concrete', 'south sidewalk');
  assert.equal(insideVillageSolid(VILLAGE.preview, .3), false);
  // Existing rural houses stay untouched and outside village solids.
  assert.equal(insideVillageSolid({ x: 677, z: -210.2 }, 0), false);
  assert.equal(insideVillageSolid({ x: 739, z: -246.5 }, 0), false);
});

test('F125 reserve houses and shop are placed, solid and facing the street', () => {
  const plan = createSceneryPlan('island-v1').placements;
  const models = new Set();
  for (const placement of VILLAGE_PLACEMENTS) {
    const found = plan.find(p => p.id === placement.id);
    assert.ok(found, placement.id);
    assert.equal(found.model, placement.model);
    models.add(placement.model);
    const plot = VILLAGE.plots.find(p => p.id === placement.id);
    assert.equal(found.yaw, plot.side > 0 ? Math.PI : 0, placement.id);
    assert.equal(insideVillageSolid({ x: plot.x, z: plot.z }, 0), true, placement.id);
    assert.equal(isInsideBuildingSolid({ x: plot.x, z: plot.z }, 0), true,
      placement.id + ' bubble solid');
    // Front path gap in the hedge stays walkable.
    const frontZ = plot.z - plot.side * (plot.halfZ + 2.6);
    assert.equal(insideVillageSolid({ x: plot.x, z: frontZ }, .2), false,
      placement.id + ' garden gate');
    assert.equal(surfaceAt({ x: plot.x, z: plot.z - plot.side * (plot.halfZ + 1) }),
      'concrete', placement.id + ' approach');
  }
  assert.deepEqual([...models].sort(), ['colonial-house-d6f8fd',
    'corner-shop-5aec8c', 'modern-cube-house-453bc4',
    'shopfront-house-43d94d', 'split-level-house-40fe1a']);
  // No two village placements overlap.
  for (let i = 0; i < VILLAGE_PLACEMENTS.length; i++)
    for (let j = i + 1; j < VILLAGE_PLACEMENTS.length; j++)
      assert.equal(overlaps(VILLAGE_PLACEMENTS[i].bounds,
        VILLAGE_PLACEMENTS[j].bounds), false,
        VILLAGE_PLACEMENTS[i].id + ' ' + VILLAGE_PLACEMENTS[j].id);
});

test('F125 chapel, water tower and shop forecourt are solid/paved', () => {
  assert.equal(insideVillageSolid(VILLAGE.chapel, 0), true);
  assert.equal(insideVillageSolid(VILLAGE.tower, 0), true);
  assert.equal(isInsideBuildingSolid(VILLAGE.chapel, 0), true, 'bubble solid');
  assert.equal(surfaceAt({ x: 740, z: -224 }), 'concrete', 'shop forecourt');
  assert.equal(surfaceAt({ x: 749.5, z: -255 }), 'dirt', 'chapel yard gate');
  assert.equal(surfaceAt(VILLAGE.green), 'dirt', 'village green');
  const paint = VILLAGE.surfaces.filter(s => s.shade === 'line');
  assert.ok(paint.length >= 5 && paint.every(s => s.y > .032),
    'bay paint above pavement render height');
  const tile = buildIslandMesh({ min: { x: 740, z: -280 }, max: { x: 800, z: -220 } });
  assert.ok(tile.collider.vertices.some((n, i) => i % 3 === 1 && n > 17),
    'water tower collider height');
});

test('F125 vegetation stays out of village gardens', () => {
  const plants = createVegetationPlanner('island-v1')(VILLAGE.bounds);
  for (const plant of plants)
    for (const garden of VILLAGE.gardenBounds)
      assert.equal(overlaps(plant.clearance, garden), false, plant.id);
});

test('F125 village cast keeps shop hours', () => {
  const site = FIXED_AMBIENT_SITES.find(s => s.id === 'heron-village');
  assert.ok(site);
  assert.equal(site.sample(0).length, 3, 'day cast');
  assert.equal(site.sample(0, { raining: true }).length, 1, 'rain cast');
  assert.equal(site.sample(0, { phase: 'night' }).length, 0, 'night cast');
  for (let n = 0; n < 240; n++)
    for (const actor of site.sample(n / 15)) {
      assert.equal(insideVillageSolid(actor.pose, .18), false, actor.id);
      assert.equal(surfaceAt(actor.pose), 'concrete', actor.id);
    }
});
