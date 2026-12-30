import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIslandMesh, isInsideBuildingSolid, surfaceAt, surfaceInfoAt } from '../src/world/island.ts';
import {
  insidePalmRidge, insidePalmRidgeSolid, onPalmRidgeTrack, PALM_RIDGE,
  PALM_RIDGE_PLACEMENTS, PALM_RIDGE_PLANTINGS, palmRidgeDriveSupport,
  palmRidgeHeightAt, palmRidgePolar, palmRidgeTrackAt, palmRidgeTrackPoint,
  palmRidgeUpperSupport,
} from '../src/world/palm-ridge.ts';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
import { createBenchSeats } from '../src/world/bench-seats.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';

test('F127 hill is an organic 18 m landform on free north pasture', () => {
  assert.equal(PALM_RIDGE.summitY, 18);
  assert.equal(palmRidgeHeightAt(PALM_RIDGE.center), 18);
  // Foot contour is irregular: radii vary by direction, never a
  // rectangle or a plain ellipse, and height reaches 0 at the foot.
  const radii = Array.from({ length: 24 }, (_, i) => {
    const p = palmRidgePolar(i * Math.PI / 12, 1);
    assert.ok(Math.abs(palmRidgeHeightAt(p)) < .65, 'foot bench fill');
    assert.equal(palmRidgeHeightAt(palmRidgePolar(i * Math.PI / 12, 1.08)), 0);
    return Math.hypot(p.x - PALM_RIDGE.center.x, p.z - PALM_RIDGE.center.z);
  });
  assert.ok(Math.max(...radii) - Math.min(...radii) > 12, 'organic outline');
  // Clear of the farm (south), prison (east) and wind farm (west).
  assert.ok(PALM_RIDGE.bounds.max.x <= 856, 'prison clear');
  assert.ok(PALM_RIDGE.parking.n > -322, 'farm clear');
  assert.equal(surfaceAt(PALM_RIDGE.preview), 'dirt');
  assert.equal(insidePalmRidgeSolid(PALM_RIDGE.preview, .3), false);
});

test('F127 switchback track spirals foot to summit at drivable grade', () => {
  let previous = null, maxGrade = 0, length = 0;
  for (let u = 0; u <= 1.0001; u += .005) {
    const point = palmRidgeTrackPoint(Math.min(1, u));
    const height = palmRidgeHeightAt(point);
    if (u > 0 && u < 1) assert.equal(onPalmRidgeTrack(point), true, 'on track u=' + u);
    if (previous) {
      const step = Math.hypot(point.x - previous.point.x, point.z - previous.point.z);
      length += step;
      maxGrade = Math.max(maxGrade, Math.abs(height - previous.height) / step);
      assert.ok(height >= previous.height - .01, 'monotonic climb');
    }
    previous = { point, height };
  }
  assert.ok(length > 150, 'track length ' + length);
  assert.ok(maxGrade < .22, 'max grade ' + maxGrade);
  assert.equal(palmRidgeHeightAt(palmRidgeTrackPoint(0)), 0);
  assert.equal(palmRidgeHeightAt(palmRidgeTrackPoint(1)), 18);
  // West face first (sunset), then north, then east.
  assert.ok(palmRidgeTrackPoint(.25).x < PALM_RIDGE.center.x - 20);
  assert.ok(palmRidgeTrackPoint(.5).z < PALM_RIDGE.center.z - 25);
  assert.ok(palmRidgeTrackPoint(.75).x > PALM_RIDGE.center.x + 15);
  // Bench cross-slope is flat across the drivable width.
  for (const u of [.2, .45, .7]) {
    const theta = Math.PI / 2 + u * 2 * Math.PI;
    const centreK = 1 - .72 * u;
    const heights = [-.04, 0, .04].map(dk =>
      palmRidgeHeightAt(palmRidgePolar(theta, centreK + dk)));
    assert.ok(Math.max(...heights) - Math.min(...heights) < .05,
      'flat bench u=' + u);
  }
  // Drive support climbs gradually, never teleports up a face.
  const mid = palmRidgeTrackPoint(.5);
  assert.equal(palmRidgeDriveSupport(mid, 8), 9);
  assert.equal(palmRidgeDriveSupport(mid, 0), null);
  assert.equal(palmRidgeUpperSupport(mid, 9), 9);
  assert.equal(palmRidgeUpperSupport(mid, 0), null);
});

test('F127 access, parking and apron join road to track entrance, no grass gap', () => {
  // Dirt track from the rural north road to the apron.
  for (let z = -300; z <= -255; z += 5)
    assert.equal(surfaceAt({ x: 841, z }), 'dirt', 'access z=' + z);
  assert.equal(surfaceAt({ x: 841, z: -247 }), 'asphalt', 'country road');
  // Apron tongue meets the spiral entrance.
  for (let z = -328; z <= -308; z += 2)
    assert.notEqual(surfaceAt({ x: 814, z }), 'grass', 'apron z=' + z);
  assert.equal(surfaceAt(PALM_RIDGE.entrance), 'dirt');
  // Bay paint above the gravel render height; accessible bay empty
  // and nearest the west path; visitor cars in marked bays.
  const paint = PALM_RIDGE.surfaces.filter(s => s.shade === 'line');
  assert.ok(paint.length >= 18);
  assert.ok(paint.every(s => s.y >= .054));
  assert.equal(PALM_RIDGE.bays.length, 6);
  const accessible = PALM_RIDGE.bays.find(b => b.accessible);
  assert.ok(accessible);
  assert.equal(accessible.x, Math.min(...PALM_RIDGE.bays.map(b => b.x)));
  assert.equal(PALM_RIDGE_PLACEMENTS.some(p =>
    Math.abs(p.position[0] - accessible.x) < 2
    && Math.abs(p.position[2] - accessible.z) < 2), false);
  for (const placement of PALM_RIDGE_PLACEMENTS.filter(p => p.id.includes('visitor')))
    assert.ok(PALM_RIDGE.bays.some(bay =>
      Math.abs(bay.x - placement.position[0]) < .1
      && Math.abs(bay.z - placement.position[2]) < .1), placement.id);
  // Driving lane south of the bays stays clear of solids.
  for (let x = 818; x <= 852; x += 4)
    assert.equal(insidePalmRidgeSolid({ x, z: -309 }, .3), false, 'lane x=' + x);
});

test('F127 summit deck, railing gap, benches and palm grove', () => {
  assert.deepEqual(surfaceInfoAt(PALM_RIDGE.summit),
    { kind: 'wood', y: PALM_RIDGE.deck.y });
  assert.equal(insidePalmRidgeSolid(PALM_RIDGE.summit, .3), false);
  assert.equal(isInsideBuildingSolid(PALM_RIDGE.summit, .3), false);
  // Railing solid west, open south where the track arrives.
  const tile = buildIslandMesh({ min: { x: 760, z: -420 }, max: { x: 860, z: -300 } });
  let maxY = 0;
  for (let i = 1; i < tile.positions.length; i += 3)
    maxY = Math.max(maxY, tile.positions[i]);
  assert.ok(maxY > 22, 'lamp height ' + maxY);
  assert.ok(tile.collider.vertices.some((n, i) => i % 3 === 1 && n > 17),
    'hill collider height');
  // Benches render at deck height and are sittable seats.
  const seats = createBenchSeats(createSceneryPlan('island-v1').placements)
    .filter(seat => seat.id.startsWith('palm-ridge:'));
  assert.equal(seats.length, 3);
  assert.ok(seats.every(seat => seat.y === PALM_RIDGE.deck.y));
  assert.ok(seats.filter(seat => seat.yaw === -Math.PI / 2).length >= 2,
    'west-facing sunset benches');
  // Palm grove grounded at analytic height, clear of the track.
  const palms = PALM_RIDGE_PLANTINGS.filter(p => p.model === 'palm-tree-a307da');
  assert.ok(palms.length >= 14);
  for (const planting of PALM_RIDGE_PLANTINGS) {
    assert.equal(planting.height, palmRidgeHeightAt(planting.origin), planting.id);
    const track = palmRidgeTrackAt(planting.origin);
    const offset = Math.min(Math.abs(track.k - track.centreK),
      Math.abs(track.k - (track.centreK - .72)),
      Math.abs(track.k - (track.centreK + .72)));
    assert.ok(offset > .15, planting.id + ' clear of track');
    assert.equal(insidePalmRidge(planting.origin), true, planting.id);
  }
});

test('F127 summit cast: day three, rain and night one watcher', () => {
  const site = FIXED_AMBIENT_SITES.find(s => s.id === 'palm-ridge-summit');
  assert.ok(site);
  const day = site.sample(10, { phase: 'day' });
  assert.equal(day.length, 3);
  assert.equal(site.sample(10, { phase: 'day', raining: true }).length, 1);
  assert.equal(site.sample(10, { phase: 'night' }).length, 1);
  for (const actor of day) {
    assert.equal(actor.pose.footY, PALM_RIDGE.deck.y, actor.id);
    assert.equal(surfaceAt(actor.pose), 'wood', actor.id);
    assert.equal(insidePalmRidgeSolid(actor.pose, .18), false, actor.id);
  }
});
