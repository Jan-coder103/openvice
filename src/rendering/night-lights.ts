import {
  AdditiveBlending, BoxGeometry, Color, DataTexture, Group, Mesh, MeshBasicMaterial,
  PlaneGeometry, RGBAFormat,
} from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { QualityTier } from '../quality/index.ts';

/** F078: night vehicle/street lighting. Terrain and buildings use unlit
 * vertex-color materials, so real lights only affect standard-material
 * actors/objects; additive ground glow fakes the pool on asphalt. */

export type VehicleLightKind = 'car' | 'bike' | 'none';
const CAR_MODELS = new Set([
  'family-minivan-924de0', 'suburban-pickup-truck-d15ea2', 'boxy-delivery-van-a3ceae',
]);
export function vehicleLightKind(model: string): VehicleLightKind {
  if (model === 'codex-sport-motorbike') return 'bike';
  if (CAR_MODELS.has(model) || model.includes('police') || model.includes('taxi')) return 'car';
  return 'none';
}

/** Brake lamps: dim running light, clearly brighter while braking. */
export function brakeLampIntensity(braking: boolean): number {
  return braking ? 1 : .38;
}

/** Traffic braking derived from deceleration (m/s^2) above walking pace. */
export function derivedBraking(previousSpeed: number, speed: number, dt: number): boolean {
  return dt > 0 && previousSpeed > 1 && (previousSpeed - speed) / dt > 1.1;
}

export interface NightVehicleState {
  readonly on: boolean;
  readonly braking?: boolean;
  readonly player?: boolean;
}

interface VehicleEntry {
  readonly group: Group;
  readonly size: readonly [number, number, number];
  readonly tail: MeshBasicMaterial;
  readonly rearGlow: MeshBasicMaterial;
  on: boolean;
  braking: boolean;
  derivedBrakeUntil: number;
  player: boolean;
  x: number; y: number; z: number; yaw: number;
  speed: number;
  lastMove: number;
}

function glowTexture(): DataTexture {
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + .5) / size * 2 - 1, dy = (y + .5) / size * 2 - 1;
    const falloff = Math.max(0, 1 - Math.hypot(dx, dy));
    const i = (y * size + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 255;
    data[i + 3] = Math.round(255 * falloff * falloff);
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}

const TAIL_DIM = new Color('#7a0d12');
const TAIL_BRIGHT = new Color('#ff2a22');

export function createNightLights(parent: Object3D) {
  const root = new Group();
  parent.add(root);
  const texture = glowTexture();
  const lampGeometry = new BoxGeometry(.3, .14, .08);
  const headMaterial = new MeshBasicMaterial({ color: '#fff0bd', transparent: true, opacity: 0 });
  const frontGlowMaterial = new MeshBasicMaterial({
    map: texture, color: '#ffd98a', transparent: true, opacity: 0,
    blending: AdditiveBlending, depthWrite: false,
  });
  const glowGeometry = new PlaneGeometry(1, 1);
  const vehicles = new Map<string, VehicleEntry>();
  let night = 0;
  let tier: QualityTier = 'high';
  let disposed = false;

  const refresh = (entry: VehicleEntry): void => {
    const active = entry.on && night > .01 && !disposed;
    entry.group.visible = active;
    if (!active) return;
    const braking = entry.braking || performance.now() < entry.derivedBrakeUntil;
    entry.tail.color.copy(TAIL_DIM).lerp(TAIL_BRIGHT, brakeLampIntensity(braking));
    entry.tail.opacity = night;
    entry.rearGlow.opacity = night * (braking ? .5 : .2);
  };
  const refreshShared = (): void => {
    headMaterial.opacity = night;
    frontGlowMaterial.opacity = night * .42;
    for (const entry of vehicles.values()) refresh(entry);
  };

  return {
    setNightFactor(value: number): void {
      night = Math.max(0, Math.min(1, value));
      refreshShared();
    },
    setQualityTier(next: QualityTier): void { tier = next; },
    qualityTier: () => tier,
    registerVehicle(id: string, model: string, size: readonly [number, number, number],
      position: readonly [number, number, number], yaw: number): void {
      const kind = vehicleLightKind(model);
      if (kind === 'none' || vehicles.has(id) || disposed) return;
      const group = new Group();
      const [width, height, length] = size;
      const lampY = Math.min(height * .42, .85);
      const tail = new MeshBasicMaterial({ color: TAIL_DIM.clone(), transparent: true, opacity: 0 });
      const sides = kind === 'bike' ? [0] : [-1, 1];
      for (const side of sides) {
        const head = new Mesh(lampGeometry, headMaterial);
        head.position.set(side * width * .34, lampY, length / 2 + .02);
        const rear = new Mesh(lampGeometry, tail);
        rear.position.set(side * width * .34, lampY + .06, -length / 2 - .02);
        group.add(head, rear);
      }
      const frontGlow = new Mesh(glowGeometry, frontGlowMaterial);
      frontGlow.rotation.x = -Math.PI / 2;
      frontGlow.scale.set(width * 2.1, kind === 'bike' ? 6 : 8.5, 1);
      frontGlow.position.set(0, .06, length / 2 + (kind === 'bike' ? 2.6 : 3.6));
      frontGlow.renderOrder = 2;
      const rearGlowMaterial = new MeshBasicMaterial({
        map: texture, color: '#ff352b', transparent: true, opacity: 0,
        blending: AdditiveBlending, depthWrite: false,
      });
      const rearGlow = new Mesh(glowGeometry, rearGlowMaterial);
      rearGlow.rotation.x = -Math.PI / 2;
      rearGlow.scale.set(width * 1.7, 3.2, 1);
      rearGlow.position.set(0, .06, -length / 2 - 1.2);
      rearGlow.renderOrder = 2;
      group.add(frontGlow, rearGlow);
      group.position.set(...position);
      group.rotation.y = yaw;
      group.visible = false;
      root.add(group);
      vehicles.set(id, {
        group, size, tail, rearGlow: rearGlowMaterial, on: false, braking: false,
        derivedBrakeUntil: 0, player: false,
        x: position[0], y: position[1], z: position[2], yaw, speed: 0, lastMove: performance.now(),
      });
    },
    moveVehicle(id: string, position: readonly [number, number, number], yaw: number): void {
      const entry = vehicles.get(id);
      if (!entry) return;
      const now = performance.now();
      const dt = (now - entry.lastMove) / 1000;
      if (dt > .01 && dt < .5) {
        const speed = Math.hypot(position[0] - entry.x, position[2] - entry.z) / dt;
        if (derivedBraking(entry.speed, speed, dt)) entry.derivedBrakeUntil = now + 450;
        entry.speed = speed;
      }
      entry.lastMove = now;
      entry.x = position[0]; entry.y = position[1]; entry.z = position[2]; entry.yaw = yaw;
      entry.group.position.set(...position);
      entry.group.rotation.y = yaw;
      refresh(entry);
    },
    setVehicleState(id: string, state: NightVehicleState): void {
      const entry = vehicles.get(id);
      if (!entry) return;
      entry.on = state.on;
      if (state.braking !== undefined) entry.braking = state.braking;
      if (state.player !== undefined) entry.player = state.player;
      refresh(entry);
    },
    unregisterVehicle(id: string): void {
      const entry = vehicles.get(id);
      if (!entry) return;
      vehicles.delete(id);
      entry.group.removeFromParent();
      entry.tail.dispose();
      entry.rearGlow.dispose();
    },
    snapshot: () => ({
      night, tier, vehicles: vehicles.size,
      lit: [...vehicles.values()].filter(entry => entry.group.visible).length,
    }),
    dispose(): void {
      disposed = true;
      for (const id of [...vehicles.keys()]) this.unregisterVehicle(id);
      root.removeFromParent();
      texture.dispose();
      lampGeometry.dispose();
      glowGeometry.dispose();
      headMaterial.dispose();
      frontGlowMaterial.dispose();
    },
  };
}
export type NightLights = ReturnType<typeof createNightLights>;
