import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIslandMesh, isInsideBuildingSolid, surfaceAt } from '../src/world/island.ts';
import { COURTHOUSE, COURTHOUSE_PLACEMENTS, insideCruiserYard, insideCourthouseSolid } from '../src/world/courthouse.ts';
import { DOWNTOWN } from '../src/world/downtown.ts';
import { CIVIC } from '../src/world/civic-square.ts';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
import { getIslandInterior, ISLAND_INTERIOR_DOORS } from '../src/world/island-interiors.ts';
import { applyArrestSettlement, arrestFine, ARREST_HOLD_SECONDS } from '../src/gameplay/arrest.ts';
import { createWanted } from '../src/police/wanted.ts';

test('F126 complex occupies the civic-and-retail-1 parcel near the civic square', () => {
  assert.equal(DOWNTOWN.reservations.courthouse, 'civic-and-retail-1');
  const { parcel } = COURTHOUSE;
  assert.deepEqual([parcel.min.x, parcel.max.x], [1082, 1110]);
  // Same row as the square, two blocks west; nothing accepted replaced.
  assert.ok(Math.abs(parcel.min.z - CIVIC.squareParcel.min.z) < 20);
  assert.ok(parcel.max.x < CIVIC.squareParcel.min.x);
  // Distinct parts on one axis: courthouse north, plaza, HQ south.
  assert.ok(COURTHOUSE.courthouse.s < COURTHOUSE.plaza.n);
  assert.ok(COURTHOUSE.plaza.s <= COURTHOUSE.hq.n);
  assert.ok(COURTHOUSE.hq.s < COURTHOUSE.yard.n);
  assert.equal(surfaceAt(COURTHOUSE.preview), 'concrete');
  assert.equal(insideCourthouseSolid(COURTHOUSE.preview, .3), false);
});

test('F126 plaza joins both entrances and the cross-street sidewalks, no grass gap', () => {
  for (let z = -159; z <= -149; z += 1)
    assert.equal(surfaceAt({ x: 1096, z }), 'concrete', 'plaza axis z=' + z);
  for (const point of [COURTHOUSE.courtEntrance, COURTHOUSE.hqEntrance,
    COURTHOUSE.respawn, { x: 1080.5, z: -155 }, { x: 1111.5, z: -155 },
    { x: 1084.4, z: -140 }, { x: 1084.4, z: -124 }, { x: 1108.8, z: -140 }]) {
    assert.equal(surfaceAt(point), 'concrete', JSON.stringify(point));
    assert.equal(insideCourthouseSolid(point, .3), false, JSON.stringify(point));
  }
});

test('F126 buildings, portico and fence are solid; doors and gate stay open', () => {
  assert.equal(insideCourthouseSolid({ x: 1096, z: -170 }, 0), true, 'courthouse');
  assert.equal(isInsideBuildingSolid({ x: 1096, z: -170 }, 0), true, 'bubble solid');
  assert.equal(insideCourthouseSolid({ x: 1096, z: -143 }, 0), true, 'HQ');
  assert.equal(insideCourthouseSolid({ x: 1095, z: -161.4 }, 0), true, 'column');
  assert.equal(insideCourthouseSolid({ x: 1096, z: -159.6 }, 0), true, 'steps');
  assert.equal(insideCourthouseSolid({ x: 1094, z: -126.8 }, 0), true, 'yard fence');
  assert.equal(insideCourthouseSolid({ x: 1102, z: -126.8 }, .3), false, 'yard gate');
  const tile = buildIslandMesh({ min: { x: 1078, z: -180 }, max: { x: 1114, z: -120 } });
  let maxY = 0;
  for (let i = 1; i < tile.positions.length; i += 3)
    maxY = Math.max(maxY, tile.positions[i]);
  assert.ok(maxY > 15, 'cupola height ' + maxY);
  assert.ok(tile.collider.vertices.some((n, i) => i % 3 === 1 && n > 9),
    'building collider height');
});

test('F126 cruiser yard and visitor lot: connected paving, visible markings, clear lanes', () => {
  // Driveways cross the avenue sidewalk to the avenue, unblocked.
  for (const x of [1102, 1090.5])
    for (let z = -130; z <= -118; z += 1) {
      assert.notEqual(surfaceAt({ x, z }), 'grass', `driveway x=${x} z=${z}`);
      assert.equal(insideCourthouseSolid({ x, z }, .3), false, `lane x=${x} z=${z}`);
    }
  assert.equal(surfaceAt({ x: 1102, z: -118 }), 'asphalt', 'avenue');
  // Bay paint sits above the pavement render height.
  const paint = COURTHOUSE.surfaces.filter(s => s.shade === 'line');
  assert.ok(paint.length >= 18);
  assert.ok(paint.every(s => s.y >= .054));
  // Ready cruisers nose-out in marked bays, visitor cars nose-west,
  // accessible bay empty and closest to the west path.
  assert.equal(COURTHOUSE.cruiserBays.length, 3);
  assert.equal(COURTHOUSE_PLACEMENTS.filter(p => p.model === 'police-cruiser-a2d25e').length, 2);
  assert.equal(COURTHOUSE.cruiserHome.x, COURTHOUSE.cruiserBays[2].x);
  assert.equal(COURTHOUSE.cruiserHome.yaw, 0, 'nose-out to the gate');
  const accessible = COURTHOUSE.visitorBays.find(b => b.accessible);
  assert.ok(accessible);
  assert.equal(COURTHOUSE_PLACEMENTS.some(p =>
    Math.abs(p.position[0] - accessible.x) < 2
    && Math.abs(p.position[2] - accessible.z) < 2), false);
  // Yard is restricted, visitor lot and plaza are public.
  assert.equal(insideCruiserYard({ x: 1102, z: -132 }), true);
  assert.equal(insideCruiserYard({ x: 1088, z: -132 }), false);
  assert.equal(insideCruiserYard(COURTHOUSE.preview), false);
  const wanted = createWanted();
  wanted.report('trespass', { x: 1102, y: 1, z: -132 });
  assert.equal(wanted.snapshot().stars, 1);
});

test('F126 courtroom and HQ lobby interiors hang on the plaza doors', () => {
  for (const [id, entrance] of [['courthouse', COURTHOUSE.courtEntrance],
      ['police-hq', COURTHOUSE.hqEntrance]]) {
    const room = getIslandInterior(id);
    assert.ok(room, id);
    assert.deepEqual(room.entrance, entrance);
    assert.ok(room.boxes.length > 40, id + ' furnished');
    assert.ok(ISLAND_INTERIOR_DOORS.some(d => d.id === id && !('boxes' in d)));
  }
});

test('F126 cast: duty officer around the clock, day/rain/night counts', () => {
  const site = FIXED_AMBIENT_SITES.find(s => s.id === 'courthouse-complex');
  assert.ok(site);
  const day = site.sample(10, { phase: 'day' });
  assert.equal(day.length, 4);
  assert.equal(day.filter(a => a.role === 'officer').length, 2);
  assert.equal(site.sample(10, { phase: 'day', raining: true }).length, 2);
  const night = site.sample(10, { phase: 'night' });
  assert.equal(night.length, 1);
  assert.equal(night[0].role, 'officer');
  for (const actor of day)
    assert.equal(insideCourthouseSolid(actor.pose, .3), false, actor.id);
});

test('F126 arrest fine is per star and capped at the balance', () => {
  assert.equal(ARREST_HOLD_SECONDS, 3);
  assert.equal(arrestFine(500, 1), 50);
  assert.equal(arrestFine(30, 1), 30);
  assert.equal(arrestFine(0, 1), 0);
  assert.equal(arrestFine(500, 0), 0);
  let balance = 80;
  const charged = applyArrestSettlement(balance, 1, amount => {
    if (amount > balance) return false;
    balance -= amount; return true;
  });
  assert.equal(charged, 50);
  assert.equal(balance, 30);
  // Respawn stands on plaza concrete outside the HQ entrance.
  assert.equal(surfaceAt(COURTHOUSE.respawn), 'concrete');
  assert.equal(insideCourthouseSolid(COURTHOUSE.respawn, .35), false);
  assert.ok(COURTHOUSE.respawn.z < COURTHOUSE.hq.n);
});
