import {
  BoxGeometry, Group, InstancedMesh, Matrix4, MeshStandardMaterial,
  Quaternion, Vector3,
} from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { QualityTier } from '../quality/index.ts';
import { CONVEYOR, QUARRY } from '../world/quarry.ts';
import type { Point } from '../world/island.ts';

/**
 * F123: the moving load on the Heron Pit conveyor. The truss,
 * belt and legs are static tile mesh; only the rock chunks riding
 * the belt are dynamic, as one instanced mesh whose matrices are
 * a pure function of the world clock. The belt runs by day and
 * stops at night with the crew gone.
 */
const ROCKS = 26;
const BELT_SPEED = .045; // fraction of belt length per second

export function quarryState(seconds: number, nightFactor: number,
  tier: QualityTier, focus: Point) {
  const night = Math.max(0, Math.min(1, nightFactor));
  const distance = Math.hypot(QUARRY.center.x - focus.x,
    QUARRY.center.z - focus.z);
  const visible = distance < 260;
  // Belt phase freezes at night: integrate the day fraction of
  // the clock coarsely by scaling, no simulation state kept.
  const phase = (seconds * BELT_SPEED * (1 - night * .92)) % 1;
  return {
    phase,
    running: night < .6,
    visible,
    rocks: tier === 'low' ? 0 : ROCKS,
  };
}

export function createQuarryArt(parent: Object3D) {
  const root = new Group();
  parent.add(root);
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(resource: T): T => {
    disposables.push(resource);
    return resource;
  };
  const rockMaterial = track(new MeshStandardMaterial({
    color: '#8d7d68', roughness: .95, metalness: 0 }));
  const geometry = track(new BoxGeometry(.42, .3, .38));
  const mesh = new InstancedMesh(geometry, rockMaterial, ROCKS);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  root.add(mesh);

  const matrix = new Matrix4(), quaternion = new Quaternion(),
    position = new Vector3(), scale = new Vector3(1, 1, 1);
  const { from, to } = CONVEYOR;
  let last = quarryState(0, 0, 'high', QUARRY.center);

  return {
    update(seconds: number, nightFactor: number, tier: QualityTier,
      focus: Point): void {
      last = quarryState(seconds, nightFactor, tier, focus);
      root.visible = last.visible && last.rocks > 0;
      if (!root.visible) return;
      for (let i = 0; i < ROCKS; i++) {
        const t = (i / ROCKS + last.phase) % 1;
        // Slight deterministic jitter so the load reads as rubble,
        // not a bead chain; chunks drop off at the discharge end.
        const jitter = Math.sin(i * 37.7) * .22;
        const dirX = to.x - from.x, dirZ = to.z - from.z;
        const length = Math.hypot(dirX, dirZ);
        position.set(
          from.x + dirX * t - dirZ / length * jitter,
          from.y + (to.y - from.y) * t + .22,
          from.z + dirZ * t + dirX / length * jitter);
        quaternion.setFromAxisAngle(new Vector3(0, 1, 0), i * 1.37);
        const size = .75 + (Math.sin(i * 12.3) * .5 + .5) * .7;
        scale.set(size, size, size);
        matrix.compose(position, quaternion, scale);
        mesh.setMatrixAt(i, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    snapshot() {
      return { phase: last.phase, running: last.running,
        visible: root.visible, rocks: last.rocks };
    },
    dispose(): void {
      parent.remove(root);
      for (const resource of disposables) resource.dispose();
    },
  };
}
