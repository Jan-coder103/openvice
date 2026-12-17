import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getIslandInterior } from '../src/world/island-interiors.ts';
import { STAND, ROADSIDE_FIXTURES } from '../src/world/retail-fixtures.ts';

const manifest = JSON.parse(readFileSync(new URL('../public/models/manifest.json', import.meta.url))).models;
const sites = [
  [getIslandInterior('sunline-diner'), 'hamburger-060fd6', 4],
  [getIslandInterior('north-front-5'), 'muffin-e3bd16', 8],
  [getIslandInterior('supermarket'), 'baguette-4eb3a2', 4],
  [STAND, 'hotdog-4e86d3', 3],
];

test('F113 food is registered, unique and fitted to noninteractive display surfaces', () => {
  const ids = new Set();
  for (const [site, model, count] of sites) {
    const asset = manifest.find(entry => entry.id === model);
    assert.equal(asset.category, 'props/small');
    const { boxes, decorations } = site;
    assert.equal(decorations.length, count);
    assert.equal(new Set(decorations.map(item => item.staticBatch)).size, 1);
    for (const { id, model: placedModel, position: [, y], bounds } of decorations) {
      assert(!ids.has(id));
      ids.add(id);
      assert.equal(placedModel, model);
      assert(boxes.some(box => {
        const { position: p, halfExtents: h } = box;
        return !box.solid && Math.abs(y - (p.y + h.y)) <= .002 &&
          bounds.min.x >= p.x - h.x && bounds.max.x <= p.x + h.x &&
          bounds.min.z >= p.z - h.z && bounds.max.z <= p.z + h.z;
      }), id + ' is unsupported or overhangs its display surface');
    }
  }
  assert.equal(getIslandInterior('paradise-records').decorations, undefined);
  assert.equal(getIslandInterior('marina').decorations, undefined);
  assert(ROADSIDE_FIXTURES.filter(site => site.decorations).every(site => site === STAND));
});
