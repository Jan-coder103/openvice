import { DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three/webgpu';
import { addBeachFixtures } from './beach-fixtures.ts';
import { createMarketArt } from './market-art.ts';
import { createWindFarmArt } from './wind-farm-art.ts';
import type { Vertex } from '../world/building-art.ts';
import type { PrefabArt } from '../world/prefab-art.ts';

function renderPart(category: string, mount: (root: Group) => {dispose(): void},
  collisionMode: 'mesh' | 'boxes' = 'mesh'): PrefabArt {
  return {
    category, centered: true, origin: [0, 0, 0], access: [], collision: [], collisionMode,
    emit(emit) {
      const root = new Group();
      const mounted = mount(root);
      try {
        root.updateMatrixWorld(true);
        const point = new Vector3();
        const instance = new Matrix4();
        root.traverse(object => {
          if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return;
          instance.identity();
          if (object instanceof InstancedMesh) {
            if (object.instanceMatrix.usage === DynamicDrawUsage || object.count === 0) return;
            object.getMatrixAt(0, instance);
          }
          const material: MeshStandardMaterial = object.material;
          const positions = object.geometry.getAttribute('position');
          const vertexColors = object.geometry.getAttribute('color');
          const corners = object.geometry.index;
          const indices = (corner: number) => corners ? corners.getX(corner) : corner;
          const position = (index: number): Vertex => {
            point.fromBufferAttribute(positions, index).applyMatrix4(instance).applyMatrix4(object.matrixWorld);
            return [point.x, point.y, point.z];
          };
          const color = (index: number): Vertex => vertexColors
            ? [vertexColors.getX(index), vertexColors.getY(index), vertexColors.getZ(index)]
            : [material.color.r, material.color.g, material.color.b];
          for (let cursor = 0; cursor < (corners?.count ?? positions.count); cursor += 3) {
            const a = indices(cursor), b = indices(cursor + 1), c = indices(cursor + 2);
            emit(position(a), position(b), position(c), color(a));
          }
        });
      } finally {
        mounted.dispose();
      }
    },
  };
}

export const renderedPrefabArt = {
  'procedural-wind-turbine-tower': renderPart('props/industrial', createWindFarmArt),
  'procedural-market-fruit-stall': renderPart('props/street', root => createMarketArt(root, 'fruit')),
  'procedural-market-fish-stall': renderPart('props/street', root => createMarketArt(root, 'fish')),
  'procedural-market-counter': renderPart('props/street', root => createMarketArt(root, 'counter')),
  'procedural-market-schedule-board': renderPart('props/street', root => createMarketArt(root, 'schedule-board')),
  'procedural-beach-umbrella-teal': renderPart('props/beach',
    root => addBeachFixtures(root, [], [{ x: 0, z: 0, radius: 1.27, color: '#277f86' }]), 'boxes'),
  'procedural-beach-umbrella-coral': renderPart('props/beach',
    root => addBeachFixtures(root, [], [{ x: 0, z: 0, radius: 1.27, color: '#cb654d' }]), 'boxes'),
  'procedural-beach-umbrella-blue': renderPart('props/beach',
    root => addBeachFixtures(root, [], [{ x: 0, z: 0, radius: 1.27, color: '#5d79a5' }]), 'boxes'),
} as const;
