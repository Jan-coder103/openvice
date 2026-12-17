import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isInsideBuildingSolid, sampleIsland, surfaceAt } from '../src/world/island.ts';
import { LIFEGUARD, insideLifeguardSolid } from '../src/world/lifeguard.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { WILDLIFE, WILDLIFE_CAP, createWildlife, sampleWildlife } from '../src/wildlife/index.ts';

const site = WILDLIFE.find(entry => entry.id === 'lifeguard');

test('F111 tower post stands on sand facing the water, clear of the promenade', () => {
  const setback = sampleIsland(LIFEGUARD.center.x).ocean - LIFEGUARD.center.z;
  assert.ok(setback > 6.5 && setback < 7.5, `setback ${setback}`);
  for (const corner of LIFEGUARD.corners) assert.equal(surfaceAt(corner), 'sand');
  LIFEGUARD.corners.forEach((a, i) => {
    const b = LIFEGUARD.corners[(i + 1) % LIFEGUARD.corners.length];
    assert.equal(surfaceAt({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }), 'sand');
  });
  // Front (+Z local) points at the water: positive shore-normal component.
  assert.ok(Math.sin(LIFEGUARD.yaw) > 0 && Math.cos(LIFEGUARD.yaw) > 0);
  assert.equal(surfaceAt(LIFEGUARD.preview), 'concrete');
  assert.ok(!insideLifeguardSolid(LIFEGUARD.preview, .45));
});

test('F111 tower is solid and streamed as non-optional scenery', () => {
  assert.ok(insideLifeguardSolid(LIFEGUARD.center, 0));
  assert.ok(isInsideBuildingSolid(LIFEGUARD.center, 0));
  const plan = createSceneryPlan('island-v1');
  const tower = plan.placements.find(p => p.id === 'beach:lifeguard-tower');
  assert.ok(tower);
  assert.equal(tower.model, 'lifeguard-tower-183c37');
  assert.equal(tower.optional, undefined);
  assert.deepEqual(tower.bounds, LIFEGUARD.bounds);
  const tile = { min: { x: 280, z: 0 }, max: { x: 320, z: 40 } };
  assert.ok(plan.inTile(tile).includes(tower));
  assert.ok(!plan.inTile({ min: { x: 0, z: -40 }, max: { x: 40, z: 0 } }).includes(tower));
});

test('F111 lifeguard patrols the waterline in front of the post and pauses', () => {
  assert.ok(site);
  assert.equal(site.model, 'lifeguard-321302');
  const states = Array.from({ length: 480 }, (_, i) => sampleWildlife(site, i * .25));
  assert.ok(states.some(p => p.moving) && states.some(p => !p.moving));
  for (const p of states) {
    assert.equal(surfaceAt(p), 'sand');
    assert.ok(p.x >= 293 && p.x <= 309, `patrol x ${p.x}`);
    assert.ok(!insideLifeguardSolid(p, site.radius), 'patrol stays clear of the tower');
  }
  // The route passes in front of the tower post.
  assert.ok(states.some(p => Math.abs(p.x - LIFEGUARD.center.x) < 1));
});

test('F111 daylight duty: present by day, gone at night and in rain', () => {
  const fleet = createWildlife(() => ({ move() {}, dispose() {} }));
  const view = { min: { x: 280, z: 0 }, max: { x: 320, z: 40 } };
  const player = { x: 300, z: 10 };
  const live = () => fleet.snapshot().live.some(entry => entry.id === 'lifeguard');
  fleet.update(player, view, () => true, { phase: 'day', raining: false });
  assert.ok(live());
  fleet.update(player, view, () => true, { phase: 'night', raining: false });
  assert.ok(!live());
  fleet.update(player, view, () => true, { phase: 'dusk', raining: false });
  assert.ok(live());
  fleet.update(player, view, () => true, { phase: 'day', raining: true });
  assert.ok(!live());
  assert.ok(fleet.snapshot().live.length <= WILDLIFE_CAP);
  fleet.dispose();
});
