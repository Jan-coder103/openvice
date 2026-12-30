import { BoxGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { VehicleDamage } from '../vehicles/index';

export interface VehicleDamageVisual {
  readonly id: string;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly yaw: number;
  readonly size: readonly [number, number, number];
  readonly damage: VehicleDamage;
}
export function hasVisibleVehicleDamage(damage: VehicleDamage): boolean { return damage.integrity < .98; }

export interface VehicleDamageSnapshot {
  readonly worn: readonly string[];
  readonly smoking: readonly string[];
  /** Vehicles currently playing the explosion burst animation. */
  readonly bursting: readonly string[];
  readonly instances: number;
}
/** Seconds the fireball/ring/debris burst plays after an explosion. */
export const EXPLOSION_BURST_SECONDS = 1.4;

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
  type Entry = { group: Group; scars: InstancedMesh; smoke: InstancedMesh;
    fireball: Mesh; ring: Mesh; debris: InstancedMesh;
    burstMaterials: MeshBasicMaterial[]; explodedSince?: number;
    width: number; height: number; length: number; integrity: number };
  const entries = new Map<string, Entry>(), relevant = new Set<string>();
  const matrix = new Matrix4(), position = new Vector3(), scale = new Vector3(), rotation = new Quaternion();
  let disposed = false, updates = 0, payloads = 0, scarUploads = 0, smokeUploads = 0;
  const remove = (entry: Entry) => {
    entry.group.removeFromParent();
    entry.scars.dispose(); entry.smoke.dispose(); entry.debris.dispose();
    for (const material of entry.burstMaterials) material.dispose();
    entry.group.clear();
  };
  return {
    update(vehicles: readonly VehicleDamageVisual[], seconds: number): void {
      if (disposed) return;
      updates++; payloads += vehicles.length;
      if (vehicles.length === 0 && entries.size === 0) return;
      relevant.clear();
      for (const v of vehicles) if (hasVisibleVehicleDamage(v.damage)) relevant.add(v.id);
      for (const [id, entry] of entries) if (!relevant.has(id)) { remove(entry); entries.delete(id); }
      for (const v of vehicles) {
        if (!hasVisibleVehicleDamage(v.damage)) continue;
        let entry = entries.get(v.id);
        if (!entry) {
          const burstMaterials = [
            new MeshBasicMaterial({ color: '#ffb03a', transparent: true, opacity: .9, depthWrite: false }),
            new MeshBasicMaterial({ color: '#ff7a26', transparent: true, opacity: .55, depthWrite: false }),
            new MeshBasicMaterial({ color: '#3a332c' }),
          ];
          entry = { group: new Group(), scars: new InstancedMesh(scarGeometry, scarMaterial, 3),
            smoke: new InstancedMesh(smokeGeometry, smokeMaterial, 6),
            fireball: new Mesh(smokeGeometry, burstMaterials[0]),
            ring: new Mesh(smokeGeometry, burstMaterials[1]),
            debris: new InstancedMesh(scarGeometry, burstMaterials[2], 18),
            burstMaterials, width: NaN, height: NaN, length: NaN, integrity: NaN };
          entry.fireball.visible = entry.ring.visible = entry.debris.visible = false;
          entry.group.add(entry.scars, entry.smoke, entry.fireball, entry.ring, entry.debris);
          root.add(entry.group); entries.set(v.id, entry);
        }
        const [width, height, length] = v.size;
        entry.group.position.copy(v.position); entry.group.rotation.y = v.yaw;
        if (width !== entry.width || height !== entry.height || length !== entry.length || v.damage.integrity !== entry.integrity) {
          entry.width = width; entry.height = height; entry.length = length; entry.integrity = v.damage.integrity;
          for (let i = 0; i < 3; i++) {
            position.set((i - 1) * width * .16, height + .02, (i - 1) * length * .16);
            scale.set(width * (.25 + .22 * (1 - v.damage.integrity)), .035, .07);
            rotation.setFromAxisAngle({ x: 0, y: 1, z: 0 }, i % 2 ? -.6 : .4);
            entry.scars.setMatrixAt(i, matrix.compose(position, rotation, scale));
          }
          scarUploads++;
          entry.scars.instanceMatrix.needsUpdate = true;
          entry.scars.computeBoundingSphere();
        }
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
        smokeUploads++;
        entry.smoke.instanceMatrix.needsUpdate = true;
        entry.smoke.computeBoundingSphere();
        // Explosion burst: fireball flash, ground shockwave ring and
        // ballistic debris for EXPLOSION_BURST_SECONDS, then the wreck
        // just burns until main despawns it.
        if (v.damage.exploded && entry.explodedSince === undefined)
          entry.explodedSince = seconds;
        const age = entry.explodedSince === undefined ? Infinity
          : seconds - entry.explodedSince;
        const bursting = age >= 0 && age < EXPLOSION_BURST_SECONDS;
        entry.fireball.visible = entry.ring.visible = entry.debris.visible = bursting;
        if (bursting) {
          const t = age / EXPLOSION_BURST_SECONDS;
          const flash = Math.min(1, age / .45);
          const fireScale = (0.6 + 2.6 * (1 - (1 - flash) ** 3)) * Math.max(width, length) / 4.5;
          entry.fireball.position.set(0, height * .75, 0);
          entry.fireball.scale.setScalar(fireScale);
          entry.burstMaterials[0]!.opacity = .9 * (1 - t) ** 1.5;
          const ringScale = .5 + 6.5 * (1 - (1 - t) ** 2);
          entry.ring.position.set(0, .18, 0);
          entry.ring.scale.set(ringScale, .12, ringScale);
          entry.burstMaterials[1]!.opacity = .55 * (1 - t);
          for (let i = 0; i < 18; i++) {
            const angle = i * 2.39996, speed = 2.2 + (i % 5) * .9;
            const vy = 4.5 + (i % 4) * 1.3;
            position.set(Math.cos(angle) * speed * age,
              Math.max(.08, height * .8 + vy * age - 4.9 * age * age),
              Math.sin(angle) * speed * age);
            rotation.setFromAxisAngle({ x: 1, y: .4, z: 0 }, age * (3 + i % 3));
            scale.setScalar(.16 + (i % 3) * .07);
            entry.debris.setMatrixAt(i, matrix.compose(position, rotation, scale));
          }
          entry.debris.instanceMatrix.needsUpdate = true;
          entry.debris.computeBoundingSphere();
        }
      }
    },
    diagnostics: () => ({ updates, payloads, scarUploads, smokeUploads }),
    snapshot(): VehicleDamageSnapshot {
      const bursting = [...entries].filter(([, e]) => e.fireball.visible).map(([id]) => id).sort();
      return { worn: [...entries.keys()].sort(), smoking: [...entries].filter(([,e]) => e.smoke.visible).map(([id]) => id).sort(),
        bursting, instances: entries.size * 9 + bursting.length * 20 };
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      for (const entry of entries.values()) remove(entry);
      entries.clear(); relevant.clear(); root.removeFromParent();
      scarGeometry.dispose(); smokeGeometry.dispose();
      scarMaterial.dispose(); smokeMaterial.dispose(); disabledMaterial.dispose(); fireMaterial.dispose();
    },
  };
}
