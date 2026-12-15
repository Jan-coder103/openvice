import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createPropRegistry } from '../src/props/index.ts';
import { getResidentPaths, RESIDENT_CAP } from '../src/pedestrians/index.ts';
import { DOWNTOWN } from '../src/world/downtown.ts';
import { CIVIC, emitCivic } from '../src/world/civic-square.ts';
import { buildIslandMesh, curbHeightAt, isInsideBuildingSolid, surfaceAt } from '../src/world/island.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { createStreetLightSites } from '../src/world/street-lights.ts';
import { createLaneGraph, sampleLane } from '../src/traffic/lanes.ts';
import { FINISH } from '../src/world/surface-finish.ts';

const assets = createAssetRegistry(JSON.parse(await readFile('public/models/manifest.json')));

test('F104 the square occupies only its reserved parcel with a solid fountain', () => {
  assert.equal(CIVIC.squareParcel.id, DOWNTOWN.reservations.civicSquare);
  assert.equal(CIVIC.parkParcel.id, DOWNTOWN.reservations.pocketPark);
  const { min, max } = CIVIC.squareParcel;
  assert.ok(CIVIC.fountain.x > min.x && CIVIC.fountain.x < max.x);
  assert.ok(CIVIC.fountain.z > min.z && CIVIC.fountain.z < max.z);
  assert.equal(surfaceAt(CIVIC.fountain), 'concrete');
  assert.ok(isInsideBuildingSolid(CIVIC.fountain, .3), 'basin blocks walking through');
  assert.ok(isInsideBuildingSolid({ x: CIVIC.fountain.x + 3.4, z: CIVIC.fountain.z }, .1), 'basin rim solid');
  assert.equal(isInsideBuildingSolid({ x: CIVIC.fountain.x + 4.6, z: CIVIC.fountain.z }, .3), false, 'apron walkable');
  // Plaza paving is concrete across the parcel interior.
  for (let x = min.x + 2; x <= max.x - 2; x += 2)
    for (let z = min.z + 2; z <= max.z - 2; z += 2)
      assert.equal(surfaceAt({ x, z }), 'concrete', `${x}/${z}`);
  // Every ground solid stays inside the square bounds (parcel plus its
  // entrance connectors); nothing reaches a vehicle lane.
  for (const solid of CIVIC.solids)
    for (const corner of solid.corners)
      assert.ok(CIVIC.bounds.some(b => corner.x >= b.min.x && corner.x <= b.max.x
        && corner.z >= b.min.z && corner.z <= b.max.z), JSON.stringify(corner));
});

test('F104 the square is reachable on foot from all four sides with dropped curbs', () => {
  assert.deepEqual(CIVIC.entrances.map(e => e.id),
    ['square-north', 'square-south', 'square-west', 'square-east']);
  for (const entrance of CIVIC.entrances) {
    // Walkers pass between the entrance bollards, offset from the axis.
    const dx = entrance.inside.x - entrance.outside.x, dz = entrance.inside.z - entrance.outside.z;
    const len = Math.hypot(dx, dz), ox = -dz / len * .95, oz = dx / len * .95;
    for (let t = 0; t <= 1.001; t += .05) {
      const q = { x: entrance.outside.x + dx * t + ox,
        z: entrance.outside.z + dz * t + oz };
      assert.equal(surfaceAt(q), 'concrete', `${entrance.id} at ${t.toFixed(2)}`);
      assert.equal(isInsideBuildingSolid(q, .25), false, `${entrance.id} blocked at ${t.toFixed(2)}`);
      // The raised F102 curb drops where the entrance crosses the sidewalk.
      if (t >= .25) assert.equal(curbHeightAt(q), 0, `${entrance.id} curb at ${t.toFixed(2)}`);
    }
  }
});

test('F104 furniture and lamps stay off the lanes inside existing budgets', () => {
  const graph = createLaneGraph();
  const lanePoints = graph.lanes.filter(l => l.id.startsWith('downtown-'))
    .flatMap(lane => Array.from({ length: Math.floor(lane.length) }, (_, d) => sampleLane(lane, d + .5)));
  for (const item of CIVIC.furniture) {
    assert.equal(surfaceAt(item.position), 'concrete', item.id);
    assert.equal(isInsideBuildingSolid(item.position, .45), false, item.id);
    const nearest = Math.min(...lanePoints.map(q =>
      Math.hypot(q.x - item.position.x, q.z - item.position.z)));
    assert.ok(nearest > 4, `${item.id} is ${nearest.toFixed(1)} m from a lane`);
  }
  const plan = createSceneryPlan('island-v1');
  const benches = plan.placements.filter(p => p.id.startsWith('civic:') && p.id.includes('bench'));
  const signs = plan.placements.filter(p => p.id.startsWith('civic:') && p.id.includes('sign'));
  assert.ok(benches.length >= 8, `benches ${benches.length}`);
  assert.equal(signs.length, 2);
  const lamps = createStreetLightSites(id => createPropRegistry(assets).get(id))
    .filter(site => site.road === 'civic');
  assert.equal(lamps.length, CIVIC.furniture.filter(f => f.kind === 'lamp').length);
  assert.equal(RESIDENT_CAP, 6, 'actor cap unchanged');
});

test('F104 residents stroll the fountain loop without crossing furniture', () => {
  const paths = getResidentPaths();
  const loop = paths.find(path => path.points.some(q =>
    Math.hypot(q.x - (CIVIC.fountain.x - 7.6), q.z - CIVIC.fountain.z) < 1));
  assert.ok(loop, 'resident loop path exists');
  for (const q of loop.points) {
    assert.equal(surfaceAt(q), 'concrete');
    assert.equal(isInsideBuildingSolid(q, .3), false);
    assert.ok(Math.hypot(q.x - CIVIC.fountain.x, q.z - CIVIC.fountain.z) > 5, 'loop clears the basin');
  }
});

test('F104 geometry is bounded, tile-clipped and reuses the night finish', () => {
  let triangles = 0;
  const finishes = new Set();
  emitCivic((a, b, c, color, finish) => {
    triangles++;
    finishes.add(finish);
    assert.match(color, /^#[a-f0-9]{6}$/i);
    for (const v of [a, b, c]) assert.ok(v.every(Number.isFinite));
  });
  assert.ok(triangles > 500 && triangles < 6000, `triangles ${triangles}`);
  assert.ok(finishes.has(FINISH.windowLit), 'rim studs use the F078 lit finish');
  let colliderTiles = 0;
  for (let x = 1160; x < 1200; x += 20)
    for (let z = -180; z < -120; z += 20) {
      const mesh = buildIslandMesh({ min: { x, z }, max: { x: x + 20, z: z + 20 } });
      assert.equal(mesh.positions.length, mesh.colors.length);
      if (mesh.collider) colliderTiles++;
      for (let i = 0; i < mesh.positions.length; i += 3) {
        assert.ok(mesh.positions[i] >= x - .01 && mesh.positions[i] <= x + 20.01);
        assert.ok(mesh.positions[i + 2] >= z - .01 && mesh.positions[i + 2] <= z + 20.01);
      }
    }
  assert.ok(colliderTiles >= 4, `collider tiles ${colliderTiles}`);
});
