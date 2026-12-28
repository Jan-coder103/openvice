import { CHARTER_BOXES } from './charter-pier.ts';
import { DEALERSHIP, DEALER_SHOWROOM_BOXES } from './dealership.ts';
import { SUITE_FURNITURE, supermarketShelfPrefab } from './island-interiors.ts';
import type { RoomBox } from './interiors.ts';
import type { PrefabArt } from './prefab-art.ts';
import { CAFE_PATIO, FOOD_TRUCK, STAND } from './retail-fixtures.ts';
import { WORKSHOP_BOXES } from './workshop.ts';
import type { Vertex } from './building-art.ts';

function localPart(category: string, emit: PrefabArt['emit'],
  options: Partial<Pick<PrefabArt, 'frontYaw' | 'surface' | 'interior' | 'access' | 'anchor'>> = {}): PrefabArt {
  return { category, origin: [0, 0, 0], access: [], collision: [], centered: true, collisionMode: 'mesh', emit, ...options };
}

function boxParts(category: string, boxes: readonly RoomBox[], options?: Parameters<typeof localPart>[2]): PrefabArt {
  const limits = ({position, halfExtents}: RoomBox) => ({
    min: [position.x - halfExtents.x, position.y - halfExtents.y, position.z - halfExtents.z] as Vertex,
    max: [position.x + halfExtents.x, position.y + halfExtents.y, position.z + halfExtents.z] as Vertex,
  });
  const result = localPart(category, emit => {
    for (const item of boxes) {
      const { min: [l, b, n], max: [r, t, s] } = limits(item);
      const vertices: readonly Vertex[] = [
        [l, b, n], [r, b, n], [r, t, n], [l, t, n],
        [l, b, s], [r, b, s], [r, t, s], [l, t, s],
      ];
      for (const [a, b, c, d] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 4, 7, 3],
        [1, 2, 6, 5], [3, 7, 6, 2], [0, 1, 5, 4]] as const) {
        const part = 'part' in item && item.part === 'cutaway' ? 'roof'
          : 'opacity' in item && typeof item.opacity === 'number' ? `opacity-${Math.round(item.opacity * 100)}` : undefined;
        emit(vertices[a]!, vertices[b]!, vertices[c]!, item.color, part);
        emit(vertices[a]!, vertices[c]!, vertices[d]!, item.color, part);
      }
    }
  }, options);
  return { ...result, collisionMode: 'boxes', collision: boxes.filter(item => item.solid).map(limits) };
}

export const fixedPrefabArt: Record<string, PrefabArt> = {
  ...Object.fromEntries(Object.entries(SUITE_FURNITURE).map(([id, boxes]) => [
    `procedural-suite-${id}`, boxParts('props/interior', boxes),
  ])),
  'procedural-supermarket-shelf': boxParts('props/interior', supermarketShelfPrefab()),
  'procedural-dealership-showroom': boxParts('buildings', DEALER_SHOWROOM_BOXES, {
    frontYaw: Math.PI, access: [[DEALERSHIP.entrance.x, 0, DEALERSHIP.entrance.z - .5]],
  }),
  'procedural-workshop': boxParts('buildings', WORKSHOP_BOXES.filter(box => box.part !== 'paint'), {
    frontYaw: Math.PI, access: [[227, 0, 13]],
  }),
  'procedural-charter-counter': boxParts('props/marina', CHARTER_BOXES.filter(box => box.position.y > .18), {
    frontYaw: Math.PI, access: [[318.75, .058, -227.55]],
  }),
  'procedural-roadside-food-stand': boxParts('buildings', STAND.boxes.slice(1), {
    frontYaw: 0, access: [[232, .036, -90.6]],
  }),
  'procedural-food-truck-counter': boxParts('props/street', FOOD_TRUCK.boxes.slice(1, 5)),
  'procedural-cafe-patio': boxParts('props/garden', CAFE_PATIO.boxes.slice(1)),
};
