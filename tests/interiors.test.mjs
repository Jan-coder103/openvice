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

test('both authored rooms keep door and spawn clear on collidable ground', async () => {
  const { ISLAND_INTERIORS } = await import('../src/world/island-interiors.ts');
  const { DISTRICT_BUILDINGS, surfaceAt } = await import('../src/world/island.ts');
  assert.deepEqual(ISLAND_INTERIORS.map(room => room.id), ['marina', 'supermarket']);
  for (const room of ISLAND_INTERIORS) {
    const plot = DISTRICT_BUILDINGS.find(plot => plot.id === room.id);
    assert.equal(room.entrance.x, plot.center.x);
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
