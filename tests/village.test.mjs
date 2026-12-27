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

test('F125 village is a plaza cluster south of main street, not a road row', () => {
  assert.ok(VILLAGE.bounds.min.x > 797, 'clear of the 792 crossing band');
  assert.equal(surfaceAt({ x: 843, z: -247 }), 'asphalt', 'main street north');
  assert.equal(surfaceAt({ x: 837, z: -215 }), 'grass', 'village green');
  assert.equal(surfaceAt(VILLAGE.center), 'concrete', 'plaza path cross');
  assert.equal(surfaceAt({ x: 843, z: -208 }), 'asphalt', 'south ring lane');
  assert.equal(surfaceAt({ x: 843, z: -230.5 }), 'asphalt', 'north ring lane');
  assert.equal(surfaceAt({ x: 820, z: -235 }), 'asphalt', 'west side street');
  assert.equal(surfaceAt({ x: 866, z: -237 }), 'asphalt', 'east side street');
  assert.equal(surfaceAt(VILLAGE.preview), 'asphalt', 'preview on ring lane');
  assert.equal(insideVillageSolid(VILLAGE.preview, .3), false);
  const houses = VILLAGE.plots.filter(p => p.id !== 'village:shop');
  assert.ok(houses.some(p => p.x < VILLAGE.center.x - 18), 'west cluster');
  assert.ok(houses.some(p => p.x > VILLAGE.center.x + 18), 'east cluster');
  assert.ok(houses.some(p => p.z > VILLAGE.center.z + 14), 'south cluster');
  const facings = new Set(houses.map(p =>
    Math.round(Math.atan2(p.face.x, p.face.z) / (Math.PI / 4))));
  assert.ok(facings.size >= 5, 'varied house orientations');
  for (const palm of GOLDEN_PALMS)
    assert.ok(Math.hypot(VILLAGE.center.x - palm.x,
      VILLAGE.center.z - palm.z) > 40, palm.id);
  assert.equal(insideVillageSolid({ x: 828, z: -258.7 }, 0), false);
  assert.equal(insideVillageSolid({ x: 808, z: -277 }, 0), false);
});

test('F125 reserve houses and shop are placed, solid and facing their lane', () => {
  const plan = createSceneryPlan('island-v1').placements;
  const models = new Set();
  for (const placement of VILLAGE_PLACEMENTS) {
    const found = plan.find(p => p.id === placement.id);
    assert.ok(found, placement.id);
    assert.equal(found.model, placement.model);
  }
  for (const plot of VILLAGE.plots) {
    const placement = VILLAGE_PLACEMENTS.find(p => p.id === plot.id);
    models.add(plot.model);
    assert.equal(placement.yaw, Math.atan2(plot.face.x, plot.face.z), plot.id);
    assert.equal(insideVillageSolid({ x: plot.x, z: plot.z }, 0), true, plot.id);
    assert.equal(isInsideBuildingSolid({ x: plot.x, z: plot.z }, 0), true,
      plot.id + ' bubble solid');
    assert.equal(insideVillageSolid(plot.gate, .2), false, plot.id + ' gate');
    assert.notEqual(surfaceAt(plot.gate), 'grass', plot.id + ' path reaches lane');
  }
  assert.deepEqual([...models].sort(), ['colonial-house-d6f8fd',
    'corner-shop-5aec8c', 'modern-cube-house-453bc4',
    'shopfront-house-43d94d', 'split-level-house-40fe1a']);
  for (let i = 0; i < VILLAGE_PLACEMENTS.length; i++)
    for (let j = i + 1; j < VILLAGE_PLACEMENTS.length; j++)
      assert.equal(overlaps(VILLAGE_PLACEMENTS[i].bounds,
        VILLAGE_PLACEMENTS[j].bounds), false,
        VILLAGE_PLACEMENTS[i].id + ' ' + VILLAGE_PLACEMENTS[j].id);
});

test('F125 chapel, water tower, parking and walks are solid/paved', () => {
  assert.equal(insideVillageSolid(VILLAGE.chapel, 0), true);
  assert.equal(insideVillageSolid(VILLAGE.tower, 0), true);
  assert.equal(isInsideBuildingSolid(VILLAGE.chapel, 0), true, 'bubble solid');
  assert.equal(surfaceAt({ x: 834, z: -231 }), 'concrete', 'shop forecourt');
  const paint = VILLAGE.surfaces.filter(s => s.shade === 'line');
  assert.ok(paint.length >= 5 && paint.every(s => s.y > .032),
    'bay paint above pavement render height');
  assert.ok(VILLAGE.walks.length >= 4, 'resident walks through the village');
  for (const walk of VILLAGE.walks)
    for (const point of walk)
      assert.ok(['concrete', 'asphalt'].includes(surfaceAt(point)),
        'walk on pavement ' + JSON.stringify(point));
  const tile = buildIslandMesh({ min: { x: 800, z: -260 }, max: { x: 900, z: -190 } });
  assert.ok(tile.collider.vertices.some((n, i) => i % 3 === 1 && n > 17),
    'water tower collider height');
});

test('F125 vegetation stays out of village gardens', () => {
  const plants = createVegetationPlanner('island-v1')(VILLAGE.bounds);
  for (const plant of plants)
    for (const garden of VILLAGE.gardenBounds)
      assert.equal(overlaps(plant.clearance, garden), false, plant.id);
});

test('F125 village cast keeps shop hours on the plaza', () => {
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
