import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMinimapImage, projectToMinimap, minimapRotation } from '../src/ui/minimap.ts';
import { BRIDGES, DISTRICT_BUILDINGS, DOCK, ISLAND_BOUNDS, getIslandMapLayers } from '../src/world/island.ts';

test('F019 map uses common world bounds and remains north-up', () => {
  assert.deepEqual(projectToMinimap(ISLAND_BOUNDS.min, ISLAND_BOUNDS), { x: 0, z: 0 });
  assert.deepEqual(projectToMinimap(ISLAND_BOUNDS.max, ISLAND_BOUNDS), { x: 1, z: 1 });
  const point = projectToMinimap({ x: 0, z: 0 }, ISLAND_BOUNDS);
  const northEast = projectToMinimap({ x: 1, z: -1 }, ISLAND_BOUNDS);
  assert.ok(northEast.x > point.x && northEast.z < point.z);
});

test('F029 rotated minimap keeps the complete island visible and facing upward', () => {
  const width = 936, height = 503;
  for (const yaw of [0, .6, Math.PI / 2, Math.PI, -2.7]) {
    const { degrees, scale } = minimapRotation(yaw, ISLAND_BOUNDS);
    assert.equal(degrees, yaw * 180 / Math.PI);
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    for (const x of [-width / 2, width / 2]) for (const z of [-height / 2, height / 2]) {
      assert.ok(Math.abs(scale * (x * cos - z * sin)) <= width / 2 + 1e-10);
      assert.ok(Math.abs(scale * (x * sin + z * cos)) <= height / 2 + 1e-10);
    }
    // CSS map rotation and camera yaw use the same angle and metric aspect.
    const forward = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    assert.ok(Math.abs(forward.x * cos - forward.z * sin) < 1e-12);
    assert.ok(forward.x * sin + forward.z * cos < 0);
  }
  assert.equal(minimapRotation(0, ISLAND_BOUNDS).scale, 1);
  assert.throws(() => minimapRotation(NaN, ISLAND_BOUNDS));
});

test('F019 static map preserves detailed island geometry at its native aspect', () => {
  const layers = getIslandMapLayers();
  for (const kind of ['asphalt', 'concrete', 'dirt', 'grass', 'sand', 'shallows', 'wood']) {
    assert.ok(layers.some(layer => layer.kind === kind), kind);
  }
  for (const bridge of BRIDGES) {
    assert.ok(layers.some(layer => layer.kind === 'concrete' && layer.polygon.some(point => point.x === bridge.to.x)));
  }
  assert.ok(layers.some(layer => layer.kind === 'wood' && layer.polygon.some(point => point.z === DOCK.tip)));
  const map = (bounds) => buildMinimapImage(ISLAND_BOUNDS, layers, bounds);
  const plots = DISTRICT_BUILDINGS.map(plot => plot.bounds);
  const image = map(plots);
  assert.equal(image, map(DISTRICT_BUILDINGS.map(plot => plot.bounds)));
  const svg = decodeURIComponent(image.split(',')[1]);
  assert.match(svg, /viewBox="-468 -268 936 503"/);
  assert.equal(svg.match(/<rect /g)?.length, 1 + DISTRICT_BUILDINGS.length);
});
