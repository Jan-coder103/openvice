import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EAST_ISLAND, ruralRoadCenter } from '../src/world/east-island.ts';
import { FARM, insideFarmSolid } from '../src/world/farm.ts';
import { buildIslandMesh, DISTRICT_BUILDINGS, isInsideBuildingSolid,
  isVegetationFootprintClear, surfaceAt } from '../src/world/island.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';
import { WILDLIFE, sampleWildlife } from '../src/wildlife/index.ts';

const intersects = (a,b) => a.min.x<b.max.x && a.max.x>b.min.x && a.min.z<b.max.z && a.max.z>b.min.z;

test('F109 farm sits in the rural pasture clear of houses and the prison reserve', () => {
  assert.ok(FARM.bounds.max.x < EAST_ISLAND.ruralEnd);
  assert.ok(!intersects(FARM.bounds, EAST_ISLAND.prisonReserve));
  assert.ok(!DISTRICT_BUILDINGS.some(plot => intersects(plot.bounds, FARM.bounds)));
  assert.ok(isInsideBuildingSolid({ x: FARM.center.x - 8.5, z: FARM.center.z - 9 }, 0), 'barn solid');
  assert.ok(insideFarmSolid({ x: FARM.bounds.min.x + 1, z: FARM.center.z }, 0), 'west fence solid');
  // Gate stays walkable from the track into the yard.
  for (let z = FARM.preview.z; z >= FARM.yard.z; z -= .5)
    assert.ok(!insideFarmSolid({ x: FARM.center.x, z }, .45), `gate z=${z}`);
});

test('F109 dirt track joins the north country road and blocks vegetation', () => {
  const x = FARM.center.x, road = ruralRoadCenter(x, -1);
  for (let z = road; z >= FARM.yard.z; z -= .5)
    assert.ok(['asphalt','concrete','dirt','grass'].includes(surfaceAt({ x, z })), `track z=${z} ${surfaceAt({x,z})}`);
  assert.equal(surfaceAt({ x, z: FARM.gate.z + 4 }), 'dirt');
  assert.equal(isVegetationFootprintClear(
    { min: { x: x-2, z: FARM.center.z-2 }, max: { x: x+2, z: FARM.center.z+2 } }), false);
  const plants = createVegetationPlanner('island-v1')(
    { min: { x: 780, z: -310 }, max: { x: 840, z: -230 } });
  assert.ok(!plants.some(plant => intersects(plant.clearance, FARM.bounds)));
});

test('F109 cows and chickens stay inside their fences on authored ground', () => {
  const animals = WILDLIFE.filter(site => site.id.startsWith('farm-'));
  assert.deepEqual(animals.map(site => site.model).sort(),
    ['chicken-base','chicken-base','chicken-base','cow-base','cow-base']);
  for (const site of animals) {
    const cow = site.model === 'cow-base';
    for (let t = 0; t < 180; t += .25) {
      const p = sampleWildlife(site, t);
      assert.ok(p.x > FARM.bounds.min.x + 1 && p.x < FARM.bounds.max.x - 1, `${site.id} x`);
      assert.ok(p.z > FARM.center.z - 16 && p.z < FARM.center.z + 16, `${site.id} z`);
      if (cow) assert.ok(p.x > FARM.center.x + 2, `${site.id} pasture side`);
      else assert.ok(p.x < FARM.center.x - 2 && p.z > FARM.center.z + 5, `${site.id} chicken run`);
      assert.ok(!insideFarmSolid(p, .3), `${site.id} clear of solids`);
      assert.ok(['grass','dirt'].includes(surfaceAt(p)), `${site.id} ground ${surfaceAt(p)}`);
    }
    const states = Array.from({ length: 600 }, (_, i) => sampleWildlife(site, i * .2));
    assert.ok(states.some(p => p.moving) && states.some(p => !p.moving), `${site.id} pauses`);
  }
});

test('F109 farm tiles clip visual vertices and colliders to their boundaries', () => {
  let detailed = 0;
  for (let x = 780; x < 840; x += 20) for (let z = -300; z < -220; z += 20) {
    const bounds = { min: { x, z }, max: { x: x+20, z: z+20 } };
    const { positions, colors, finish, collider } = buildIslandMesh(bounds);
    assert.equal(colors.length, positions.length);
    assert.equal(finish.length, positions.length / 3);
    for (const xyz of [positions, collider?.vertices ?? []])
      for (let i = 0; i < xyz.length; i += 3) {
        assert.ok(xyz[i] >= bounds.min.x && xyz[i] <= bounds.max.x);
        assert.ok(xyz[i+2] >= bounds.min.z && xyz[i+2] <= bounds.max.z);
      }
    if (positions.some((value, i) => i % 3 === 1 && value > 3)) detailed++;
  }
  assert.ok(detailed >= 1, 'barn roof present');
});
