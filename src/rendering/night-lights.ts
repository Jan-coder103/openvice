import {
  AdditiveBlending, BoxGeometry, Color, DataTexture, Group, Mesh, MeshBasicMaterial,
  PlaneGeometry, PointLight, RGBAFormat, SpotLight,
} from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import { createLighthouseBeam } from './lighthouse-beam.ts';
import { createAirportLights } from './airport-lights.ts';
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

/** Hard caps for real dynamic lights; Low keeps lamp/glow art only. */
export function lightBudget(tier: QualityTier): { spots: number; brakePoints: number; lampPoints: number } {
  return tier === 'high' ? { spots: 5, brakePoints: 4, lampPoints: 4 }
    : tier === 'balanced' ? { spots: 3, brakePoints: 2, lampPoints: 2 }
    : { spots: 0, brakePoints: 0, lampPoints: 0 };
}

/** Lamp glow geometry from a placement base plus head-socket offset.
 * The original street light (base at grade, head 5.75 m up) keeps its
 * exact disc/head/light heights; a short path light pools smaller and
 * lower instead of floating at street-light height. */
export function lampSitePose(base: readonly [number, number, number],
    headOffset: readonly [number, number, number] = [0, 5.75, 0]) {
  const head: [number, number, number] = [
    base[0] + headOffset[0], base[1] + headOffset[1], base[2] + headOffset[2]];
  return {
    disc: [base[0], base[1] + .07, base[2]] as const,
    discRadius: Math.max(4, Math.min(11, headOffset[1] * 1.9)),
    head,
    light: [head[0], head[1] - .15, head[2]] as const,
  };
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
  const spots: SpotLight[] = [];
  const brakePoints: PointLight[] = [];
  const lampPoints: PointLight[] = [];
  for (let i = 0; i < 5; i++) {
    const spot = new SpotLight('#ffe2a8', 0, 34, .62, .55, 1.6);
    spot.visible = false;
    root.add(spot, spot.target);
    spots.push(spot);
  }
  for (let i = 0; i < 4; i++) {
    const point = new PointLight('#ff2d20', 0, 10, 1.8);
    point.visible = false;
    root.add(point);
    brakePoints.push(point);
  }
  for (let i = 0; i < 4; i++) {
    const point = new PointLight('#ffb45e', 0, 17, 1.7);
    point.visible = false;
    root.add(point);
    lampPoints.push(point);
  }
  const lampSites = new Map<string, { x: number; y: number; z: number; on: boolean; group: Group; head: Mesh; disc: Mesh; light: readonly [number, number, number] }>();
  const lampGlowMaterial = new MeshBasicMaterial({
    map: texture, color: '#ffb45e', transparent: true, opacity: 0,
    blending: AdditiveBlending, depthWrite: false,
  });
  const lampHeadMaterial = new MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0 });
  let lighthouse: ReturnType<typeof createLighthouseBeam> | undefined;
  let airport: ReturnType<typeof createAirportLights> | undefined;
  let airportResidents = 0;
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
    lampGlowMaterial.opacity = night * .5;
    lampHeadMaterial.opacity = night;
    for (const lamp of lampSites.values()) lamp.group.visible = lamp.on && night > .01;
    for (const entry of vehicles.values()) refresh(entry);
  };

  return {
    setLighthouseResident(resident: boolean): void {
      if (resident && !disposed) lighthouse ??= createLighthouseBeam(root);
      else { lighthouse?.dispose(); lighthouse=undefined; }
    },
    lighthouseSnapshot:()=>lighthouse?.snapshot(),
    setAirportResident(resident: boolean): void {
      airportResidents = Math.max(0, airportResidents + (resident ? 1 : -1));
      if (airportResidents && !disposed) airport ??= createAirportLights(root);
      else { airport?.dispose(); airport=undefined; }
    },
    airportSnapshot:()=>airport?.snapshot(),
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
    /** Street-light sites feed the pooled lamp point lights. `position`
     * is the placement base on its support; `headOffset` reaches the
     * model head socket (default: original street-light head). */
    setLampSite(id: string, position: readonly [number, number, number], on = true,
        headOffset?: readonly [number, number, number]): void {
      let lamp = lampSites.get(id);
      if (!lamp) {
        const group = new Group();
        const disc = new Mesh(glowGeometry, lampGlowMaterial);
        disc.rotation.x = -Math.PI / 2;
        disc.renderOrder = 2;
        const head = new Mesh(lampGeometry, lampHeadMaterial);
        head.scale.set(1.6, 1, 2.4);
        group.add(disc, head);
        group.visible = false;
        root.add(group);
        lamp = { x: position[0], y: position[1], z: position[2], on, group,
          head, disc, light: position };
        lampSites.set(id, lamp);
      }
      const pose = lampSitePose(position, headOffset);
      lamp.x = position[0]; lamp.y = position[1]; lamp.z = position[2]; lamp.on = on;
      lamp.light = pose.light;
      lamp.group.position.set(0, 0, 0);
      lamp.disc.position.set(...pose.disc);
      lamp.disc.scale.set(pose.discRadius, pose.discRadius, 1);
      lamp.head.position.set(...pose.head);
      lamp.group.visible = on && night > .01;
    },
    removeLampSite(id: string): void {
      const lamp = lampSites.get(id);
      if (!lamp) return;
      lampSites.delete(id);
      lamp.group.removeFromParent();
    },
    /** Assign the capped real-light pool to the nearest lit vehicles/lamps. */
    update(focus: { readonly x: number; readonly z: number },seconds=0): void {
      lighthouse?.update(seconds,night,tier,focus);
      airport?.update(seconds,night,tier,focus);
      const budget = lightBudget(tier);
      const active = night > .01 && !disposed;
      const lit = active ? [...vehicles.values()].filter(entry => entry.on)
        .sort((a, b) => Number(b.player) - Number(a.player)
          || Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z)) : [];
      spots.forEach((spot, i) => {
        const entry = i < budget.spots ? lit[i] : undefined;
        spot.visible = Boolean(entry);
        if (!entry) { spot.intensity = 0; spot.castShadow = false; return; }
        const fx = Math.sin(entry.yaw), fz = Math.cos(entry.yaw);
        const front = entry.size[2] / 2;
        spot.position.set(entry.x + fx * front, entry.y + .8, entry.z + fz * front);
        spot.target.position.set(entry.x + fx * (front + 16), entry.y, entry.z + fz * (front + 16));
        spot.intensity = 260 * night;
        // Only the player headlight casts shadows: one extra shadow pass.
        spot.castShadow = entry.player && tier === 'high';
        if (spot.castShadow) {
          spot.shadow.mapSize.set(512, 512);
          spot.shadow.camera.near = 1;
          spot.shadow.camera.far = 34;
          spot.shadow.bias = -.0004;
        }
      });
      const now = performance.now();
      brakePoints.forEach((point, i) => {
        const entry = i < budget.brakePoints ? lit[i] : undefined;
        point.visible = Boolean(entry);
        if (!entry) { point.intensity = 0; return; }
        const fx = Math.sin(entry.yaw), fz = Math.cos(entry.yaw);
        const rear = entry.size[2] / 2 + .4;
        point.position.set(entry.x - fx * rear, entry.y + .8, entry.z - fz * rear);
        const braking = entry.braking || now < entry.derivedBrakeUntil;
        point.intensity = (braking ? 26 : 7) * night;
      });
      const lamps = active ? [...lampSites.values()].filter(lamp => lamp.on)
        .sort((a, b) => Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z)) : [];
      lampPoints.forEach((point, i) => {
        const lamp = i < budget.lampPoints ? lamps[i] : undefined;
        point.visible = Boolean(lamp);
        if (!lamp) { point.intensity = 0; return; }
        point.position.set(...lamp.light);
        point.intensity = 90 * night;
      });
    },
    snapshot: () => ({
      night, tier, vehicles: vehicles.size,
      lit: [...vehicles.values()].filter(entry => entry.group.visible).length,
      spots: spots.filter(spot => spot.visible).length,
      brakePoints: brakePoints.filter(point => point.visible).length,
      lampPoints: lampPoints.filter(point => point.visible).length,
      lampSites: lampSites.size,
      lampHeads: [...lampSites.values()].map(lamp => lamp.head.position.y),
    }),
    dispose(): void {
      disposed = true;
      this.setLighthouseResident(false);
      airportResidents = 0; this.setAirportResident(false);
      for (const id of [...vehicles.keys()]) this.unregisterVehicle(id);
      root.removeFromParent();
      texture.dispose();
      lampGeometry.dispose();
      glowGeometry.dispose();
      headMaterial.dispose();
      frontGlowMaterial.dispose();
      lampGlowMaterial.dispose();
      lampHeadMaterial.dispose();
      for (const id of [...lampSites.keys()]) this.removeLampSite(id);
    },
  };
}
export type NightLights = ReturnType<typeof createNightLights>;
