import { DoubleSide, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, RingGeometry } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';

export function createDeliveryMarker(parent: Object3D) {
  const group = new Group();
  const circle = new RingGeometry(.78, .96, 24);
  circle.rotateX(-Math.PI / 2);
  const tip = new OctahedronGeometry(.26);
  const material = new MeshBasicMaterial({ color:'#d9a8ff', side:DoubleSide });
  const sign = new Mesh(tip,material);
  sign.position.y = 1.38;
  group.add(new Mesh(circle,material), sign);
  group.visible = false;
  parent.add(group);
  return {
    update(point: { x:number; z:number; y?:number } | null) {
      group.visible = point !== null;
      if (point) group.position.set(point.x,(point.y??0)+.065,point.z);
    },
    dispose() { group.removeFromParent(); circle.dispose(); tip.dispose(); material.dispose(); },
  };
}
