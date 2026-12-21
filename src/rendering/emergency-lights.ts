import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';

export type EmergencyLightPose = Readonly<{
  position: Readonly<{ x: number; y: number; z: number }>;
  yaw: number;
}>;

/** F118: flashing red roof bar for the player's ambulance on a callout. */
export function createEmergencyLights(scene: Object3D) {
  const root = new Group();
  scene.add(root);
  const baseGeometry = new BoxGeometry(1.15, .1, .3);
  const bulbGeometry = new BoxGeometry(.5, .16, .26);
  const base = new MeshBasicMaterial({ color: '#2a2f36' });
  const lit = new MeshBasicMaterial({ color: '#ff4038' });
  const dim = new MeshBasicMaterial({ color: '#6e2a28' });
  const bar = new Group();
  bar.add(new Mesh(baseGeometry, base));
  const bulbs = [-1, 1].map(side => {
    const bulb = new Mesh(bulbGeometry, dim);
    bulb.position.set(side * .29, .09, 0);
    bar.add(bulb);
    return bulb;
  });
  bar.visible = false;
  root.add(bar);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  return {
    update(pose: EmergencyLightPose | null, seconds: number) {
      bar.visible = Boolean(pose);
      if (!pose) return;
      bar.position.set(pose.position.x, pose.position.y, pose.position.z);
      bar.rotation.y = pose.yaw;
      const phase = Math.floor(seconds * 2.4) % 2;
      for (const [i, bulb] of bulbs.entries()) {
        bulb.material = reduced.matches || i === phase ? lit : dim;
      }
    },
    dispose() {
      root.removeFromParent();
      baseGeometry.dispose();
      bulbGeometry.dispose();
      base.dispose();
      lit.dispose();
      dim.dispose();
    },
  };
}
