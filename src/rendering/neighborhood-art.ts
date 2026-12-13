import type { AnglerSample } from '../gameplay/angler.ts';
import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three/webgpu';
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

/** One original low-poly fish and line driven by the dock-side catch pose. */
export function createAnglerArt(parent: Object3D) {
  const root = new Group();
  const stick = new CylinderGeometry(.018, .035, 1, 6);
  const thread = new CylinderGeometry(.011, .011, 1, 5);
  const fishBody = new SphereGeometry(.23, 8, 5);
  const fishTail = new ConeGeometry(.14, .24, 4);
  const timber = new MeshStandardMaterial({ color: '#b88e56', roughness: .88 });
  const line = new MeshBasicMaterial({ color: '#eee8d7' });
  const scales = new MeshStandardMaterial({ color: '#65bbc1', roughness: .36, metalness: .28 });
  const rod = new Mesh(stick, timber), filament = new Mesh(thread, line);
  const fish = new Group();
  const body = new Mesh(fishBody, scales);
  body.scale.set(1.03, .47, .61);
  const tail = new Mesh(fishTail, scales);
  tail.rotation.z = -Math.PI / 2; tail.position.x = -.27;
  fish.add(body, tail);
  root.add(rod, filament, fish);
  parent.add(root);
  const up = new Vector3(0, 1, 0), direction = new Vector3();
  const hand = new Vector3(), tip = new Vector3(), end = new Vector3();
  const segment = (mesh: Mesh, a: Vector3, b: Vector3) => {
    direction.subVectors(b, a);
    mesh.scale.y = direction.length();
    mesh.position.copy(a).lerp(b, .5);
    mesh.quaternion.setFromUnitVectors(up, direction.normalize());
  };
  return {
    update({ angler, fish: pose, phase }: AnglerSample) {
      const lift = angler.fishingLift ?? 0;
      hand.set(angler.x + .28, 1.04 + lift * .3, angler.z - .40);
      tip.set(angler.x + .15, 1.24 + lift * 1.21, angler.z - 1.97 + lift * .72);
      end.set(pose.x, pose.y, pose.z);
      segment(rod, hand, tip);
      segment(filament, tip, end);
      filament.visible = phase !== 'finished';
      fish.visible = pose.shown;
      fish.position.copy(end);
      fish.rotation.set(0, Math.sin(angler.seconds * 13) * .4, .45 + Math.sin(angler.seconds * 19) * .25);
    },
    dispose() {
      root.removeFromParent();
      for (const resource of [stick, thread, fishBody, fishTail, timber, line, scales]) resource.dispose();
    },
  };
}
