import test from 'node:test';
import assert from 'node:assert/strict';
import { islandCoastVertices } from '../src/rendering/island-coasts.ts';
import { EAST_SHORE, eastNorthShore, eastSouthShore } from '../src/world/east-island.ts';
import { buildIslandMesh, ISLAND_SECTIONS, sampleIsland } from '../src/world/island.ts';

const sample = (x, z) => [...islandCoastVertices(new Float32Array([x, 0, z]))];
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < .00015,
  `expected ${expected}, received ${actual}`);

test('F091/F094 shore attributes follow both edges on both islands', () => {
  for (const [x] of ISLAND_SECTIONS.concat([[286], [296], [319], [333]])) {
    const { bay, ocean, beach } = sampleIsland(x);
    close(sample(x, bay)[0], 0);
    const [_north, distance, northBeach, southBeach] = sample(x, ocean);
    close(distance, 0);
    assert.equal(northBeach, 0);
    close(southBeach, beach);
  }
  for (const [x, north, south] of EAST_SHORE) {
    close(sample(x, north - 5)[0], 5);
    close(sample(x, south + 5)[1], 5);
    assert.deepEqual(sample(x, south).slice(2), [4, 9]);
  }
});

test('F091/F094 streamed neighbors carry identical natural-shore attributes on a shared edge', () => {
  for (const [x, shore] of [[280, sampleIsland(280).ocean], [1200, eastSouthShore(1200)],
    [920, eastNorthShore(920)]]) {
    const z = Math.floor(shore / 40) * 40;
    const edge = (lo, hi) => {
      const { positions } = buildIslandMesh({ min: { x: lo, z }, max: { x: hi, z: z + 40 } });
      const values = islandCoastVertices(positions);
      const points = new Map();
      for (let i = 0, j = 0; i < positions.length; i += 3, j += 4) {
        if (positions[i] !== x) continue;
        points.set(positions[i + 2], [...values.slice(j, j + 4)]);
      }
      return points;
    };
    const a = edge(x - 40, x), b = edge(x, x + 40);
    const shared = [...a.keys()].filter(k => b.has(k));
    assert.ok(shared.length >= 2, `shared shore samples at ${x}`);
    for (const k of shared) assert.deepEqual(a.get(k), b.get(k));
  }
});
