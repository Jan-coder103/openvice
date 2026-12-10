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
