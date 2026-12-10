import type { SceneBox, PhysicsPose } from '../core/index.ts';
import { createWorldDefinition } from './index.ts';

type Point = Pick<PhysicsPose['position'], 'x' | 'z'>;
export type RoomBox = SceneBox & Readonly<{ color: string; solid?: boolean }>;
export type Interior = Readonly<{
  id: string;
  name: string;
  entrance: Point;
  exit: Point;
  spawn: Point;
  boxes: readonly RoomBox[];
}>;

export const DOOR_RANGE = 1.65;
export const nearDoor = (point: Point, door: Point): boolean =>
  Math.hypot(point.x - door.x, point.z - door.z) <= DOOR_RANGE;

export function nearestEntrance(rooms: readonly Interior[], point: Point): Interior | undefined {
  let nearest: Interior | undefined, distance = DOOR_RANGE;
  for (const room of rooms) {
    const next = Math.hypot(point.x - room.entrance.x, point.z - room.entrance.z);
    if (next <= DOOR_RANGE && (!nearest || next < distance)) {
      nearest = room;
      distance = next;
    }
  }
  return nearest;
}

export const interiorDefinition = (id: string) => createWorldDefinition({
  id: 'interior-' + id, revision: 1, seed: id, tileSize: 16,
});
