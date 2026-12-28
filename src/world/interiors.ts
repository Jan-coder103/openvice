import type { CatalogBoxPlacement } from './catalog-box-art.ts';
import type { SceneryPlacement } from './scenery.ts';
import type { SceneBox, PhysicsPose } from '../core/index.ts';
import { createWorldDefinition } from './index.ts';

type Point = Pick<PhysicsPose['position'], 'x' | 'z'>;
export type RoomBox = SceneBox & Readonly<{ color: string; solid?: boolean }>;
export type FixtureBox = RoomBox & Readonly<{ opacity?: number }>;
export type InteriorDoor = Readonly<{ id: string; name: string; entrance: Point }>;
export type Interior = InteriorDoor & Readonly<{
  exit: Point;
  spawn: Point;
  boxes: readonly RoomBox[];
  catalogBoxes?: readonly CatalogBoxPlacement[];
  cameraDistance?: number;
  decorations?: readonly SceneryPlacement[];
}>;

export const DOOR_RANGE = 1.65;
export const nearDoor = (point: Point, door: Point): boolean =>
  Math.hypot(point.x - door.x, point.z - door.z) <= DOOR_RANGE;

export function nearestEntrance<T extends Pick<InteriorDoor, 'entrance'>>(rooms: readonly T[], point: Point): T | undefined {
  let nearest: T | undefined, distance = DOOR_RANGE;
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
