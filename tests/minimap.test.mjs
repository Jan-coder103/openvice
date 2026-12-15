import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMinimapImage, projectToMinimap } from '../src/ui/minimap.ts';
import { BRIDGES, DISTRICT_BUILDINGS, DOCK, ISLAND_BOUNDS, getIslandMapLayers } from '../src/world/island.ts';

test('F019 map uses common world bounds and remains north-up', () => {
  assert.deepEqual(projectToMinimap(ISLAND_BOUNDS.min, ISLAND_BOUNDS), { x: 0, z: 0 });
  assert.deepEqual(projectToMinimap(ISLAND_BOUNDS.max, ISLAND_BOUNDS), { x: 1, z: 1 });
  const point = projectToMinimap({ x: 0, z: 0 }, ISLAND_BOUNDS);
  const northEast = projectToMinimap({ x: 1, z: -1 }, ISLAND_BOUNDS);
  assert.ok(northEast.x > point.x && northEast.z < point.z);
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
  assert.match(svg, /viewBox="-468 -590 1898 825"/);
  assert.equal(svg.match(/<rect /g)?.length, 1 + DISTRICT_BUILDINGS.length);
});

test('F077 static map labels the café and both roadside vendors', () => {
  const image = buildMinimapImage(ISLAND_BOUNDS, [], [], [
    { x: 239.4, z: -169, label: 'C' }, { x: 232, z: -91.5, label: 'F' }, { x: 250, z: -95.1, label: 'F' },
  ]);
  const svg = decodeURIComponent(image.split(',')[1]);
  assert.equal(svg.match(/>C<\/text>/g)?.length, 1);
  assert.equal(svg.match(/>F<\/text>/g)?.length, 2);
});
