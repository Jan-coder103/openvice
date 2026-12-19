import { BoxGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { VehicleDamage } from '../vehicles/index';

export interface VehicleDamageVisual {
  readonly id: string;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly yaw: number;
  readonly size: readonly [number, number, number];
  readonly damage: VehicleDamage;
}
export interface VehicleDamageSnapshot {
  readonly worn: readonly string[];
  readonly smoking: readonly string[];
  readonly instances: number;
}

/** Original bounded wear marks and six low-poly smoke puffs per damaged car.
 * Shared model materials and gameplay collision are never modified. */
export function createVehicleDamageLayer(parent: Object3D) {
  const root = new Group();
  parent.add(root);
  const scarGeometry = new BoxGeometry(1, 1, 1), smokeGeometry = new IcosahedronGeometry(1, 0);
  const scarMaterial = new MeshBasicMaterial({ color: '#302b28' });
  const smokeMaterial = new MeshBasicMaterial({ color: '#6e7370', transparent: true, opacity: .58, depthWrite: false });
  const disabledMaterial = new MeshBasicMaterial({ color: '#303734', transparent: true, opacity: .72, depthWrite: false });
  const fireMaterial = new MeshBasicMaterial({ color: '#e8762a', transparent: true, opacity: .8, depthWrite: false });
  type Entry = { group: Group; scars: InstancedMesh; smoke: InstancedMesh };
  const entries = new Map<string, Entry>();
  const matrix = new Matrix4(), position = new Vector3(), scale = new Vector3(), rotation = new Quaternion();
  let disposed = false;
  const remove = (entry: Entry) => {
    entry.group.removeFromParent();
    entry.scars.dispose(); entry.smoke.dispose(); entry.group.clear();
  };
  return {
    update(vehicles: readonly VehicleDamageVisual[], seconds: number): void {
      if (disposed) return;
      const relevant = new Set(vehicles.filter(v => v.damage.integrity < .98).map(v => v.id));
      for (const [id, entry] of entries) if (!relevant.has(id)) { remove(entry); entries.delete(id); }
      for (const v of vehicles) {
        if (!relevant.has(v.id)) continue;
        let entry = entries.get(v.id);
        if (!entry) {
          entry = { group: new Group(), scars: new InstancedMesh(scarGeometry, scarMaterial, 3),
            smoke: new InstancedMesh(smokeGeometry, smokeMaterial, 6) };
          entry.group.add(entry.scars, entry.smoke); root.add(entry.group); entries.set(v.id, entry);
        }
        const [width, height, length] = v.size;
        entry.group.position.copy(v.position); entry.group.rotation.y = v.yaw;
        for (let i = 0; i < 3; i++) {
          position.set((i - 1) * width * .16, height + .02, (i - 1) * length * .16);
          scale.set(width * (.25 + .22 * (1 - v.damage.integrity)), .035, .07);
          rotation.setFromAxisAngle({ x: 0, y: 1, z: 0 }, i % 2 ? -.6 : .4);
          entry.scars.setMatrixAt(i, matrix.compose(position, rotation, scale));
        }
        entry.scars.instanceMatrix.needsUpdate = true;
        entry.scars.computeBoundingSphere();
        entry.smoke.visible = v.damage.smoking || v.damage.exploded;
        entry.smoke.material = v.damage.exploded ? fireMaterial
          : v.damage.disabled ? disabledMaterial : smokeMaterial;
        if (!entry.smoke.visible) continue;
        rotation.identity();
        for (let i = 0; i < 6; i++) {
          const age = (seconds * .7 + i / 6) % 1;
          const radius = .14 + age * .44;
          position.set(Math.sin(i * 2.4 + age) * age * .4, height * .8 + age * 2.6, length * .32 + age * .35);
          scale.setScalar(radius);
          entry.smoke.setMatrixAt(i, matrix.compose(position, rotation, scale));
        }
        entry.smoke.instanceMatrix.needsUpdate = true;
        entry.smoke.computeBoundingSphere();
      }
    },
    snapshot(): VehicleDamageSnapshot {
      return { worn: [...entries.keys()].sort(), smoking: [...entries].filter(([,e]) => e.smoke.visible).map(([id]) => id).sort(),
        instances: entries.size * 9 };
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      for (const entry of entries.values()) remove(entry);
      entries.clear(); root.removeFromParent();
      scarGeometry.dispose(); smokeGeometry.dispose();
      scarMaterial.dispose(); smokeMaterial.dispose(); disabledMaterial.dispose(); fireMaterial.dispose();
    },
  };
}
