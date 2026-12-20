import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Object3D } from 'three/webgpu';
import type { Object3D as Parent } from 'three/webgpu';

export type JetSprayPose = Readonly<{ x: number; z: number; yaw: number; speed: number }>;

/** F115: bounded stern spray for the rented jet ski; no allocation per frame. */
export function createJetSpray(parent: Parent) {
  const count = 90;
  const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ color: '#e8fbff', transparent: true, opacity: .72 }), count);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(35048); // DynamicDrawUsage
  parent.add(mesh);
  const dummy = new Object3D(), matrix = new Matrix4();
  const drops = Array.from({ length: count }, () => ({ life: 0, x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, size: .1 }));
  let cursor = 0, emitted = 0, accumulator = 0;
  const hide = (index: number) => {
    matrix.makeScale(0, 0, 0); matrix.setPosition(0, -10, 0);
    mesh.setMatrixAt(index, matrix);
  };
  for (let i = 0; i < count; i++) hide(i);
  mesh.instanceMatrix.needsUpdate = true;
  // Deterministic spread keeps the effect stable without Math.random churn.
  const spread = () => { emitted++; return ((emitted * 2654435761) % 1000) / 1000 - .5; };
  return {
    update(pose: JetSprayPose | null, dt: number) {
      const step = Number.isFinite(dt) ? Math.max(0, Math.min(.05, dt)) : 0;
      if (pose && pose.speed > 3) {
        accumulator += step * Math.min(70, 14 + pose.speed * 3.2);
        const sin = Math.sin(pose.yaw), cos = Math.cos(pose.yaw);
        while (accumulator >= 1) {
          accumulator -= 1;
          const drop = drops[cursor]!; cursor = (cursor + 1) % count;
          const side = spread() * .8, back = 1.45 + Math.abs(spread()) * .3;
          drop.x = pose.x - sin * back + cos * side;
          drop.z = pose.z - cos * back - sin * side;
          drop.y = .12;
          const jet = 2.2 + pose.speed * .42;
          drop.vx = -sin * jet + cos * side * 2.4;
          drop.vz = -cos * jet - sin * side * 2.4;
          drop.vy = 1.5 + Math.abs(spread()) * 2.1 + pose.speed * .07;
          drop.life = .42 + Math.abs(spread()) * .3;
          drop.size = .07 + Math.abs(spread()) * .11;
        }
      } else accumulator = 0;
      for (const [i, drop] of drops.entries()) {
        if (drop.life <= 0) continue;
        drop.life -= step;
        if (drop.life <= 0 || drop.y < -.05) { drop.life = 0; hide(i); continue; }
        drop.vy -= 7.5 * step;
        drop.x += drop.vx * step; drop.y += drop.vy * step; drop.z += drop.vz * step;
        dummy.position.set(drop.x, Math.max(.03, drop.y), drop.z);
        dummy.scale.setScalar(drop.size * (0.6 + drop.life));
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    snapshot: () => ({ drops: drops.filter(drop => drop.life > 0).length }),
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.dispose();
    },
  };
}
