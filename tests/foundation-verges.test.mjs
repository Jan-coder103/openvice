import test from 'node:test';
import assert from 'node:assert/strict';
import { FOUNDATION_DIRT, FOUNDATION_GRASS, foundationStrips } from '../src/world/foundation-verges.ts';
import { buildIslandMesh, DISTRICT_BUILDINGS, surfaceAt } from '../src/world/island.ts';

test('F094 foundation widths are reproducible, fade outward and join at corners', () => {
  const box = [{x:0,z:0},{x:8,z:0},{x:8,z:6},{x:0,z:6}];
  const a = foundationStrips(box, 18), b = foundationStrips(box, 18);
  assert.deepEqual(a.map(s=>s.polygon), b.map(s=>s.polygon));
  assert.deepEqual(a.map(s=>s.tuft), b.map(s=>s.tuft));
  for (const [i, strip] of a.entries()) {
    const next = a[(i + 1) % a.length];
    assert.deepEqual(strip.polygon[2], next.polygon[3]);
    assert.ok(strip.weight(strip.polygon[0]) > .99);
    assert.ok(strip.weight(strip.polygon[3]) < .001);
  }
  assert.notDeepEqual(foundationStrips(box, 19).map(s=>s.polygon), a.map(s=>s.polygon));
});

test('F094 both islands ground their houses without changing collision or paving', () => {
  for (const id of ['south-central-9', 'east-rural-house-1', 'supermarket']) {
    const { bounds } = DISTRICT_BUILDINGS.find(plot => plot.id === id);
    const padded = {min:{x:bounds.min.x-3,z:bounds.min.z-3},max:{x:bounds.max.x+3,z:bounds.max.z+3}};
    const before = buildIslandMesh(padded,'tile',undefined,[],false,[],false);
    const after = buildIslandMesh(padded);
    assert.deepEqual(before.collider, after.collider);
    assert.deepEqual(before.vehicleBarrier, after.vehicleBarrier);
    assert.deepEqual(before.fallbacks, after.fallbacks);
    const contact = [];
    for (let i=0; i<after.finish.length; i+=3) {
      if (after.finish[i] < FOUNDATION_GRASS) continue;
      const base = i*3;
      contact.push(i);
      const x = (after.positions[base] + after.positions[base+3] + after.positions[base+6]) / 3;
      const z = (after.positions[base+2] + after.positions[base+5] + after.positions[base+8]) / 3;
      assert.ok(['grass','dirt'].includes(surfaceAt({x,z})), id);
      assert.ok(after.finish[i] <= FOUNDATION_DIRT + 1);
    }
    assert.ok(contact.length >= 12, id);
    assert.ok(after.finish.length - before.finish.length < 1200, id);
  }
});

test('F094 verges match across a streamed seam through a building footprint', () => {
  const { bounds: b } = DISTRICT_BUILDINGS.find(plot => plot.id === 'east-rural-house-1');
  const x = (b.min.x + b.max.x) / 2;
  const edge = (lo, hi) => {
    const tile = buildIslandMesh({min:{x:lo,z:b.min.z-2},max:{x:hi,z:b.max.z+2}});
    const samples = new Map();
    for(let i=0; i<tile.finish.length; i++) {
      if(tile.positions[3*i] !== x || tile.finish[i] < FOUNDATION_GRASS) continue;
      samples.set(tile.positions[3*i+2], tile.finish[i]);
    }
    return samples;
  };
  const a = edge(b.min.x-2, x), bSide = edge(x, b.max.x+2);
  const shared = [...a.keys()].filter(z => bSide.has(z));
  assert.ok(shared.length >= 4);
  for (const z of shared) assert.ok(Math.abs(a.get(z)-bSide.get(z)) < .00002);
});
