import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Object3D } from 'three/webgpu';
import type { Object3D as Parent } from 'three/webgpu';
import { PORTSIDE } from '../world/portside.ts';
import type { LightPhase } from './day-night.ts';

/**
 * F121: chimney smoke for Portside Works. One instanced mesh of soft
 * grey boxes, 36 puffs per chimney, deterministic in the world clock
 * (no per-frame allocation or simulation state). Puffs rise, drift
 * east on the sea breeze and grow; the whole layer hides beyond
 * 160 m from the yard and thins to a wisp at night, when the factory
 * runs a skeleton shift. No new shader: the same bounded instancing
 * pattern as the F115 jet spray.
 */
const PER_CHIMNEY = 36;
export function createPortsideSmoke(parent: Parent) {
  const count = PER_CHIMNEY * PORTSIDE.chimneys.length;
  const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ color: '#cfd4d2', transparent: true, opacity: .34 }), count);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(35048); // DynamicDrawUsage
  parent.add(mesh);
  const dummy = new Object3D(), matrix = new Matrix4();
  const hide = (index: number) => {
    matrix.makeScale(0, 0, 0); matrix.setPosition(0, -10, 0);
    mesh.setMatrixAt(index, matrix);
  };
  for (let i = 0; i < count; i++) hide(i);
  mesh.instanceMatrix.needsUpdate = true;
  let visible = 0;
  return {
    update(seconds: number, point: { readonly x: number; readonly z: number },
      phase?: LightPhase) {
      const near = Math.hypot(point.x - PORTSIDE.center.x, point.z - PORTSIDE.center.z) < 160;
      visible = 0;
      if (!near || !Number.isFinite(seconds)) {
        for (let i = 0; i < count; i++) hide(i);
        mesh.instanceMatrix.needsUpdate = true;
        return;
      }
      const night = phase === 'night';
      PORTSIDE.chimneys.forEach((chimney, stack) => {
        for (let i = 0; i < PER_CHIMNEY; i++) {
          const index = stack * PER_CHIMNEY + i;
          // Night skeleton shift: only every third puff leaves the stack.
          if (night && i % 3 !== 0) { hide(index); continue; }
          const life = ((seconds * .055 + i / PER_CHIMNEY + stack * .37) % 1 + 1) % 1;
          const sway = Math.sin(seconds * .7 + i * 1.7 + stack) * .35 * life;
          dummy.position.set(
            chimney.x + life * life * 9 + sway,
            chimney.top + .4 + life * 11,
            chimney.z + life * 2.2 + Math.cos(seconds * .5 + i) * .3 * life);
          const size = .55 + life * 2.6;
          dummy.scale.set(size, size * .72, size);
          dummy.rotation.set(0, i * .61 + seconds * .05, 0);
          dummy.updateMatrix();
          mesh.setMatrixAt(index, dummy.matrix);
          visible++;
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    snapshot: () => ({ puffs: visible }),
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.dispose();
    },
  };
}
