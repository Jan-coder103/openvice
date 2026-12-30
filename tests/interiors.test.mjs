import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorldContext } from '../src/world/index.ts';
import { DOOR_RANGE, interiorDefinition, nearDoor, nearestEntrance } from '../src/world/interiors.ts';

test('interior contexts have independent stable tile identities and lifetimes', () => {
  const office = createWorldContext(interiorDefinition('marina'));
  const market = createWorldContext(interiorDefinition('supermarket'));
  const point = {x: 0, z: 0};
  const key = office.getTileAt(point).id;
  assert.notEqual(key, market.getTileAt(point).id);
  office.dispose();
  assert.throws(() => office.getTileAt(point));
  assert.equal(createWorldContext(interiorDefinition('marina')).getTileAt(point).id, key);
  assert.equal(market.getSnapshot().disposed, false);
});

test('nearby doors are bounded and resolve to the closest stable entrance', () => {
  const point = {x: 0, z: 0};
  const rooms = [{ entrance: {x: 0, z: 1.5} }, { entrance: {x: 0, z: .7} }];
  assert.equal(nearestEntrance(rooms, point), rooms[1]);
  assert.equal(nearestEntrance(rooms, {x: 1e4, z: 1e4}), undefined);
  assert.equal(nearDoor({x: DOOR_RANGE, z: 0}, point), true);
  assert.equal(nearDoor({x: 0, z: -DOOR_RANGE-.01}, point), false);
});

test('all authored rooms keep door and spawn clear on collidable ground', async () => {
  const { ISLAND_INTERIORS } = await import('../src/world/island-interiors.ts');
  const { DISTRICT_BUILDINGS, surfaceAt } = await import('../src/world/island.ts');
  assert.deepEqual(ISLAND_INTERIORS.map(room => room.id), ['marina', 'supermarket', 'north-front-5', 'motel-suite', 'courthouse', 'police-hq']);
  const { MOTEL } = await import('../src/world/motel.ts');
  for (const room of ISLAND_INTERIORS) {
    const plot = DISTRICT_BUILDINGS.find(plot => plot.id === room.id);
    if (room.id === 'motel-suite') assert.deepEqual(room.entrance, MOTEL.suiteDoor);
    else if (room.id === 'courthouse' || room.id === 'police-hq')
      assert.equal(room.entrance.x, 1096);
    else assert.equal(room.entrance.x, plot.center.x);
    assert.notEqual(surfaceAt(room.entrance), 'water');
    assert.ok(nearDoor(room.spawn, room.exit));
    for (const point of [room.spawn, room.exit]) {
      const intersects = box => Math.abs(point.x - box.position.x) < box.halfExtents.x + .35 &&
        Math.abs(point.z - box.position.z) < box.halfExtents.z + .35;
      assert.ok(room.boxes.some(box => box.solid && box.position.y + box.halfExtents.y === 0 && intersects(box)));
      assert.ok(!room.boxes.some(box => box.solid && box.position.y > 0 && intersects(box)));
    }
  }
});

test('every existing plot has a stable, bounded room selected lazily by its own ID', async () => {
  const { getIslandInterior, ISLAND_INTERIOR_DOORS, ISLAND_INTERIORS } = await import('../src/world/island-interiors.ts');
  const { DISTRICT_BUILDINGS } = await import('../src/world/island.ts');
  assert.equal(ISLAND_INTERIOR_DOORS.length, DISTRICT_BUILDINGS.length + 5);
  assert.equal(new Set(ISLAND_INTERIOR_DOORS.map(d => d.id)).size, ISLAND_INTERIOR_DOORS.length);
  assert.equal(getIslandInterior('missing-plot'), undefined);
  const shapes = new Set();
  for (const [index, plot] of DISTRICT_BUILDINGS.entries()) {
    const door = ISLAND_INTERIOR_DOORS[index];
    const room = getIslandInterior(plot.id);
    assert.equal(door.id, plot.id);
    assert.ok(!('boxes' in door));
    assert.deepEqual(room.entrance, door.entrance);
    const authored = ISLAND_INTERIORS.find(i => i.id === plot.id);
    if (authored) { assert.equal(room, authored); continue; }
    assert.ok(room.boxes.length >= 20 && room.boxes.length <= 30, plot.id);
    assert.ok(nearDoor(room.exit, room.spawn));
    const key = JSON.stringify(room.boxes);
    assert.ok(!shapes.has(key), 'duplicate layout for ' + plot.id);
    shapes.add(key);
    const next = getIslandInterior(plot.id);
    assert.deepEqual(next, room);
    assert.notEqual(next.boxes, room.boxes, 'no resident generated geometry cache');

    const [ground, back] = room.boxes;
    assert.ok(ground.halfExtents.x * 2 < plot.width && ground.halfExtents.z * 2 < plot.depth);
    for (let z = back.position.z + .75; z <= room.exit.z; z += .1) {
      const blocksCenter = room.boxes.some(b => b.solid && b.position.y > 0 &&
        Math.abs(b.position.x) < b.halfExtents.x + .55 && Math.abs(z - b.position.z) < b.halfExtents.z + .36);
      assert.ok(!blocksCenter, 'center aisle blocked in ' + plot.id);
    }
  }
});

test('each generated entrance has Rapier capsule clearance on the real island approach', async () => {
  const { ISLAND_INTERIOR_DOORS, ISLAND_INTERIORS } = await import('../src/world/island-interiors.ts');
  const { DISTRICT_BUILDINGS, buildIslandMesh } = await import('../src/world/island.ts');
  const { createPhysicsSimulation, initializePhysicsDependency } = await import('../src/physics/index.ts');
  const { frontDoor } = await import('../src/world/procedural-interiors.ts');
  await initializePhysicsDependency();
  const half = { x: .35, y: .9, z: .35 };
  for (const door of ISLAND_INTERIOR_DOORS) {
    if (ISLAND_INTERIORS.some(i => i.id === door.id)) continue;
    const plot = DISTRICT_BUILDINGS.find(p => p.id === door.id);
    if (!plot) continue; // F105 has its own exterior/collision coverage.
    assert.equal(frontDoor(plot, () => 'water'), undefined);
    const { x, z } = door.entrance;
    const outer = (plot.approach[0].z + plot.approach[1].z) / 2;
    const bounds = { min: {x:x-2,z:Math.min(outer,z)-1}, max:{x:x+2,z:Math.max(outer,z)+1} };
    const collider = buildIslandMesh(bounds).collider;
    assert.ok(collider);
    const physics = createPhysicsSimulation(1 / 60);
    try {
      physics.createStaticTriangleMesh(collider);
      physics.step();
      for (let i = 0; i <= 16; i++) {
        const sample = { x, z: outer + (z - outer) * i / 16 };
        assert.ok(physics.findCharacterStand(sample, half), 'blocked outdoor approach for ' + door.id + ' at step ' + i);
      }
    } finally { physics.dispose(); }
  }
});
