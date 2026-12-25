import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIslandMesh, isInsideBuildingSolid, surfaceAt } from '../src/world/island.ts';
import { WIND_FARM, insideWindFarmSolid, ROTOR_RADIUS } from '../src/world/wind-farm.ts';
import { FARM } from '../src/world/farm.ts';
import { PRISON } from '../src/world/prison.ts';
import { EAST_ISLAND, eastNorthShore } from '../src/world/east-island.ts';
import { GOLDEN_PALMS } from '../src/gameplay/golden-palms.ts';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
import { windFarmState, createWindFarmArt } from '../src/rendering/wind-farm-art.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';
import { Group } from 'three/webgpu';

const overlaps = (a, b) => a.min.x < b.max.x && a.max.x > b.min.x
  && a.min.z < b.max.z && a.max.z > b.min.z;

test('F122 six turbines stand on the open north-west ridge, clear of farm, prison and palms', () => {
  assert.equal(WIND_FARM.turbines.length, 6);
  for (const turbine of WIND_FARM.turbines) {
    assert.equal(surfaceAt(turbine), 'concrete', turbine.id);
    assert.ok(turbine.z > eastNorthShore(turbine.x) + 30, turbine.id + ' shore');
    assert.ok(turbine.hub + ROTOR_RADIUS > 32, turbine.id + ' landmark height');
    for (const other of WIND_FARM.turbines)
      if (other !== turbine)
        assert.ok(Math.hypot(turbine.x - other.x, turbine.z - other.z) >= 40,
          turbine.id + '/' + other.id + ' spacing');
    for (const palm of GOLDEN_PALMS)
      assert.ok(Math.hypot(turbine.x - palm.x, turbine.z - palm.z) > 25,
        turbine.id + ' palm ' + palm.id);
  }
  assert.equal(overlaps(WIND_FARM.bounds, FARM.bounds), false);
  assert.equal(overlaps(WIND_FARM.bounds, PRISON.bounds), false);
  assert.equal(overlaps(WIND_FARM.bounds, EAST_ISLAND.prisonReserve), false);
  assert.ok(WIND_FARM.bounds.max.x < EAST_ISLAND.downtownStart);
});

test('F122 service track runs from the rural crossing to every pad', () => {
  // Entrance leg: asphalt crossing, then dirt all the way north.
  for (let z = -196; z >= -232; z -= 2)
    assert.ok(['dirt', 'concrete'].includes(surfaceAt({ x: 652, z })), 'track z=' + z);
  assert.equal(surfaceAt({ x: 652, z: -186 }), 'asphalt');
  // Spine legs between pads stay on dirt or pad concrete.
  const legs = [[[652, -232], [696, -256]], [[696, -256], [740, -278]],
    [[696, -256], [672, -282]], [[672, -282], [716, -306]],
    [[716, -306], [760, -326]], [[740, -278], [760, -326]]];
  for (const [[ax, az], [bx, bz]] of legs)
    for (let t = 0; t <= 1; t += .05) {
      const point = { x: ax + (bx - ax) * t, z: az + (bz - az) * t };
      assert.ok(['dirt', 'concrete'].includes(surfaceAt(point)),
        JSON.stringify(point) + ' ' + surfaceAt(point));
    }
  assert.equal(surfaceAt(WIND_FARM.substation), 'dirt');
  assert.equal(surfaceAt(WIND_FARM.sign), 'grass');
  assert.notEqual(surfaceAt(WIND_FARM.preview), 'water');
  assert.equal(insideWindFarmSolid(WIND_FARM.preview, .3), false);
  assert.equal(insideWindFarmSolid(WIND_FARM.gate, .3), false);
});

test('F122 tower bases, substation and fence are solid; turbines stay out of the bubble solids', () => {
  for (const turbine of WIND_FARM.turbines) {
    assert.equal(insideWindFarmSolid(turbine, 0), true, turbine.id);
    assert.equal(insideWindFarmSolid({ x: turbine.x + 3, z: turbine.z }, 0), false);
    // F131 owner decision: only buildings trigger the occlusion bubble.
    assert.equal(isInsideBuildingSolid(turbine, 0), false, turbine.id);
  }
  assert.equal(insideWindFarmSolid({ x: 661.5, z: -230.5 }, 0), true, 'shed');
  assert.equal(insideWindFarmSolid({ x: 666.2, z: -230.3 }, 0), true, 'transformer');
  assert.equal(insideWindFarmSolid({ x: 664, z: -234 }, 0), true, 'north fence');
  assert.equal(insideWindFarmSolid({ x: 663.5, z: -224 }, 0), false, 'gate gap');
  // Tile mesh carries the substation faces and tower colliders.
  const tile = buildIslandMesh({ min: { x: 640, z: -320 }, max: { x: 680, z: -280 } });
  assert.ok(tile.collider.vertices.some((n, i) => i % 3 === 1 && n > 20),
    'tower collider height');
});

test('F122 pads and track stay free of planted vegetation', () => {
  const plants = createVegetationPlanner('island-v1')(WIND_FARM.bounds);
  for (const plant of plants) {
    const cx = (plant.clearance.min.x + plant.clearance.max.x) / 2;
    const cz = (plant.clearance.min.z + plant.clearance.max.z) / 2;
    for (const turbine of WIND_FARM.turbines)
      assert.ok(Math.hypot(cx - turbine.x, cz - turbine.z) > 5.5,
        plant.id + ' at ' + turbine.id);
    assert.equal(overlaps(plant.clearance,
      { min: { x: 658, z: -234 }, max: { x: 670, z: -224 } }), false,
      plant.id + ' in substation yard');
  }
});

test('F122 rotors turn slowly out of sync and beacons pulse only at night', () => {
  const day = windFarmState(10, 0, 'high', WIND_FARM.center);
  assert.equal(day.visible, true);
  assert.equal(day.beacon, 0);
  assert.equal(day.turbines, 6);
  const later = windFarmState(20, 0, 'high', WIND_FARM.center);
  day.angles.forEach((angle, i) => {
    const turned = later.angles[i] - angle;
    assert.ok(turned > 4 && turned < 6, 'slow rotor ' + i + ' ' + turned);
  });
  assert.equal(new Set(day.angles.map(a => a.toFixed(3))).size, 6, 'out of sync');
  const night = windFarmState(0.4, 1, 'high', WIND_FARM.center);
  assert.ok(night.beacon > .9, 'beacon peak ' + night.beacon);
  assert.ok(windFarmState(1.2, 1, 'high', WIND_FARM.center).beacon < .4, 'beacon trough');
  assert.equal(windFarmState(0, 1, 'low', WIND_FARM.center).glow, false);
  assert.equal(windFarmState(0, 1, 'high',
    { x: WIND_FARM.center.x + 400, z: WIND_FARM.center.z }).visible, false);
  const group = new Group();
  const art = createWindFarmArt(group);
  art.update(3, 1, 'balanced', WIND_FARM.center);
  group.traverse(object => assert.notEqual(object.isLight, true));
  assert.equal(art.snapshot().visible, true);
  art.dispose();
  assert.equal(group.children.length, 0);
});

test('F122 technicians work the substation by day and leave it unmanned at night', () => {
  const site = FIXED_AMBIENT_SITES.find(entry => entry.id === 'wind-farm-crew');
  assert.ok(site);
  assert.equal(site.sample(0, { phase: 'day' }).length, 2);
  assert.equal(site.sample(0, { phase: 'night' }).length, 0);
  assert.equal(site.sample(0, { phase: 'day', raining: true }).length, 1);
  for (let n = 0; n < 120; n++)
    for (const actor of site.sample(n / 10, { phase: 'day' })) {
      assert.equal(insideWindFarmSolid(actor.pose, .18), false, actor.id);
      assert.equal(surfaceAt(actor.pose), 'dirt', actor.id);
    }
});
