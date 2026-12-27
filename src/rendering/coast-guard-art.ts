import {
  AdditiveBlending, DataTexture, Group, InstancedMesh, LinearFilter,
  Matrix4, MeshBasicMaterial, Quaternion, RGBAFormat, SphereGeometry,
  Sprite, SpriteMaterial, Vector3,
} from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { QualityTier } from '../quality/index.ts';
import { COAST_GUARD } from '../world/coast-guard.ts';
import type { Point } from '../world/island.ts';

/**
 * F124: night layer for the coast guard station — a pulsing red
 * beacon on the watchtower mast and steady amber pad edge lights.
 * Emissive heads plus additive sprite glow only, never another
 * real light; the station itself is baked tile art.
 */
const padLights = Array.from({ length: 8 }, (_, i) => {
  const angle = i * Math.PI / 4;
  return { x: COAST_GUARD.pad.x + Math.cos(angle) * 6.6,
    z: COAST_GUARD.pad.z + Math.sin(angle) * 6.6 };
});
const beaconAt = { x: COAST_GUARD.tower.x, y: COAST_GUARD.tower.cab + 3.6,
  z: COAST_GUARD.tower.z };

export function coastGuardState(seconds: number, nightFactor: number,
  tier: QualityTier, focus: Point) {
  const night = Math.max(0, Math.min(1, nightFactor));
  const distance = Math.hypot(COAST_GUARD.center.x - focus.x,
    COAST_GUARD.center.z - focus.z);
  const fade = Math.max(0, Math.min(1, (320 - distance) / 60));
  // One soft red pulse per 1.6 s, like the wind farm beacons.
  const pulse = .25 + .75 * Math.max(0,
    Math.sin(seconds * Math.PI * 2 / 1.6)) ** 3;
  return {
    beacon: night * fade * pulse,
    padLights: night * fade,
    glow: tier !== 'low',
    visible: fade > 0,
  };
}

function glowTexture(): DataTexture {
  const size = 48, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + .5) / size * 2 - 1, dy = (y + .5) / size * 2 - 1;
    const falloff = Math.max(0, 1 - Math.hypot(dx, dy));
    const i = (y * size + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 255;
    data[i + 3] = Math.round(255 * falloff * falloff);
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createCoastGuardArt(parent: Object3D) {
  const root = new Group();
  parent.add(root);
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(resource: T): T => {
    disposables.push(resource);
    return resource;
  };
  const beaconMaterial = track(new MeshBasicMaterial({
    color: '#ff4438', transparent: true, opacity: 0, toneMapped: false }));
  const padMaterial = track(new MeshBasicMaterial({
    color: '#ffb84d', transparent: true, opacity: 0, toneMapped: false }));
  const headGeometry = track(new SphereGeometry(.22, 8, 6));
  const beacon = new InstancedMesh(headGeometry, beaconMaterial, 1);
  const pads = new InstancedMesh(headGeometry, padMaterial, padLights.length);
  const matrix = new Matrix4(), quaternion = new Quaternion(),
    position = new Vector3(), scale = new Vector3(1, 1, 1);
  position.set(beaconAt.x, beaconAt.y, beaconAt.z);
  matrix.compose(position, quaternion, scale);
  beacon.setMatrixAt(0, matrix);
  beacon.instanceMatrix.needsUpdate = true;
  padLights.forEach((light, i) => {
    position.set(light.x, .35, light.z);
    matrix.compose(position, quaternion, scale);
    pads.setMatrixAt(i, matrix);
  });
  pads.instanceMatrix.needsUpdate = true;
  for (const mesh of [beacon, pads]) {
    mesh.frustumCulled = false;
    root.add(mesh);
  }
  const glowMap = track(glowTexture());
  const beaconGlow = track(new SpriteMaterial({
    map: glowMap, color: '#ff5545', transparent: true, opacity: 0,
    blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  const glow = new Sprite(beaconGlow);
  glow.position.set(beaconAt.x, beaconAt.y, beaconAt.z);
  glow.scale.set(3.6, 3.6, 1);
  glow.renderOrder = 3;
  root.add(glow);

  let state = coastGuardState(0, 0, 'high', COAST_GUARD.center);
  return {
    update(seconds: number, nightFactor: number, tier: QualityTier, focus: Point) {
      state = coastGuardState(seconds, nightFactor, tier, focus);
      root.visible = state.visible;
      if (!state.visible) return;
      beaconMaterial.opacity = state.beacon;
      padMaterial.opacity = state.padLights * .9;
      beaconGlow.opacity = state.glow ? state.beacon * .55 : 0;
    },
    snapshot: () => state,
    dispose() {
      root.removeFromParent();
      for (const mesh of [beacon, pads]) mesh.dispose();
      for (const resource of disposables) resource.dispose();
    },
  };
}
