import { BoxGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { OrangeSample } from '../gameplay/oranges.ts';
import { ORANGE_BAG, ORANGE_FRUIT } from '../world/neighborhood-sites.ts';

export function createOrangeArt(parent: Object3D) {
  const root = new Group();
  const fruitGeometry = new SphereGeometry(.125, 8, 5);
  const fruitMaterial = new MeshStandardMaterial({ color: '#ffa929', roughness: .88 });
  const bagGeometry = new BoxGeometry(.39, .165, .27);
  const bagMaterial = new MeshStandardMaterial({ color: '#a8743f', roughness: 1 });
  const bag = new Mesh(bagGeometry, bagMaterial);
  bag.position.set(ORANGE_BAG.x, .104, ORANGE_BAG.z);
  bag.rotation.set(.16, -.25, -.20);
  root.add(bag);
  const fruits = ORANGE_FRUIT.map(() => {
    const mesh = new Mesh(fruitGeometry, fruitMaterial);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  });
  parent.add(root);
  return {
    update({ fruits: poses }: OrangeSample) {
      for (const [i, fruit] of fruits.entries()) {
        const pose = poses[i]!;
        fruit.position.set(pose.x, pose.y, pose.z);
        fruit.visible = pose.shown;
      }
    },
    dispose() {
      root.removeFromParent();
      fruitGeometry.dispose(); fruitMaterial.dispose(); bagGeometry.dispose(); bagMaterial.dispose();
    },
  };
}
