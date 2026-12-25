import {
  AdditiveBlending, BoxGeometry, CylinderGeometry, DataTexture, Group,
  InstancedMesh, LinearFilter, Matrix4, MeshBasicMaterial,
  MeshStandardMaterial, Quaternion, RGBAFormat, SphereGeometry, Sprite,
  SpriteMaterial, Vector3,
} from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { QualityTier } from '../quality/index.ts';
import { ROTOR_RADIUS, WIND_FARM } from '../world/wind-farm.ts';
import type { Point } from '../world/island.ts';

/**
 * F122: the six North Ridge turbines as one small procedural layer.
 * Towers, nacelles and spinners are static instanced standard
 * material (sun/fill grading and cast shadow like the market art);
 * the eighteen blades are one dynamic instanced mesh whose matrices
 * are a pure function of the world clock, so the landmark keeps
 * turning beyond tile residency with no simulation state. Night
 * beacons are emissive heads plus additive sprite glow only, never
 * another real light. Rotors face south, toward the country road.
 */
const ROTOR_SPEEDS = [.50, .545, .475, .53, .49, .56] as const;

export function windFarmState(seconds: number, nightFactor: number,
  tier: QualityTier, focus: Point) {
  const night = Math.max(0, Math.min(1, nightFactor));
  const distance = Math.hypot(WIND_FARM.center.x - focus.x,
    WIND_FARM.center.z - focus.z);
  const fade = Math.max(0, Math.min(1, (340 - distance) / 60));
  // Aviation beacons pulse in sync: one soft red pulse per 1.6 s.
  const pulse = .25 + .75 * Math.max(0,
    Math.sin(seconds * Math.PI * 2 / 1.6)) ** 3;
  const beacon = night * fade * pulse;
  return {
    angles: WIND_FARM.turbines.map((turbine, i) =>
      turbine.phase + seconds * ROTOR_SPEEDS[i % ROTOR_SPEEDS.length]!),
    beacon,
    glow: tier !== 'low',
    visible: fade > 0,
    turbines: WIND_FARM.turbines.length,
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

export function createWindFarmArt(parent: Object3D) {
  const root = new Group();
  parent.add(root);
  const turbines = WIND_FARM.turbines;
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(resource: T): T => {
    disposables.push(resource);
    return resource;
  };

  const shell = track(new MeshStandardMaterial({
    color: '#eef1ee', roughness: .55, metalness: .05 }));
  const accent = track(new MeshStandardMaterial({
    color: '#c8543c', roughness: .6, metalness: .05 }));
  const dark = track(new MeshStandardMaterial({
    color: '#5f6b70', roughness: .7, metalness: .1 }));

  const matrix = new Matrix4(), quaternion = new Quaternion(),
    position = new Vector3(), scale = new Vector3(1, 1, 1);
  const staticInstanced = (geometry: BoxGeometry | CylinderGeometry | SphereGeometry,
    material: MeshStandardMaterial,
    place: (turbine: typeof turbines[number]) => void) => {
    track(geometry);
    const mesh = new InstancedMesh(geometry, material, turbines.length);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    turbines.forEach((turbine, i) => {
      place(turbine);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    root.add(mesh);
    return mesh;
  };

  // Tapered tower, unit height scaled to each hub.
  staticInstanced(new CylinderGeometry(.55, 1.05, 1, 10), shell, turbine => {
    quaternion.identity();
    position.set(turbine.x, turbine.hub / 2, turbine.z);
    scale.set(1, turbine.hub, 1);
  });
  // Nacelle behind the rotor plane, spinner cone in front of it.
  staticInstanced(new BoxGeometry(1.5, 1.5, 4.4), shell, turbine => {
    quaternion.identity();
    position.set(turbine.x, turbine.hub, turbine.z - .6);
    scale.set(1, 1, 1);
  });
  staticInstanced(new SphereGeometry(.62, 10, 8), accent, turbine => {
    quaternion.identity();
    position.set(turbine.x, turbine.hub, turbine.z + 1.75);
    scale.set(1, 1, 1.5);
  });
  // Maintenance platform ring under the nacelle.
  staticInstanced(new CylinderGeometry(1.05, 1.05, .14, 10), dark, turbine => {
    quaternion.identity();
    position.set(turbine.x, turbine.hub - 1.15, turbine.z);
    scale.set(1, 1, 1);
  });

  // Blades: flattened tapered cones pivoting at the hub, one dynamic
  // instanced mesh for all eighteen, plus red tip bands sharing the
  // same matrices.
  const bladeGeometry = track(new CylinderGeometry(
    .03, .34, ROTOR_RADIUS - .4, 4));
  bladeGeometry.scale(1, 1, .22);
  bladeGeometry.translate(0, (ROTOR_RADIUS - .4) / 2 + .4, 0);
  const tipGeometry = track(new CylinderGeometry(.055, .11, 1.3, 4));
  tipGeometry.scale(1, 1, .3);
  tipGeometry.translate(0, ROTOR_RADIUS - .75, 0);
  const bladeCount = turbines.length * 3;
  const blades = new InstancedMesh(bladeGeometry, shell, bladeCount);
  const tips = new InstancedMesh(tipGeometry, accent, bladeCount);
  for (const mesh of [blades, tips]) {
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.instanceMatrix.setUsage(35048); // DynamicDrawUsage
    root.add(mesh);
  }

  // Night beacons: small emissive heads on the nacelles plus sprite
  // glow (sprites stay out of the wireframe pass on their own).
  const beaconMaterial = track(new MeshBasicMaterial({
    color: '#ff4438', transparent: true, opacity: 0, toneMapped: false }));
  const beaconGeometry = track(new SphereGeometry(.24, 8, 6));
  const beacons = new InstancedMesh(beaconGeometry, beaconMaterial, turbines.length);
  beacons.frustumCulled = false;
  turbines.forEach((turbine, i) => {
    quaternion.identity();
    position.set(turbine.x, turbine.hub + .95, turbine.z - 1.4);
    scale.set(1, 1, 1);
    matrix.compose(position, quaternion, scale);
    beacons.setMatrixAt(i, matrix);
  });
  beacons.instanceMatrix.needsUpdate = true;
  root.add(beacons);

  const glowMap = track(glowTexture());
  const glowMaterial = track(new SpriteMaterial({
    map: glowMap, color: '#ff5545', transparent: true, opacity: 0,
    blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  for (const turbine of turbines) {
    const glow = new Sprite(glowMaterial);
    glow.position.set(turbine.x, turbine.hub + .95, turbine.z - 1.4);
    glow.scale.set(3.4, 3.4, 1);
    glow.renderOrder = 3;
    root.add(glow);
  }

  const axis = new Vector3(0, 0, 1);
  let state = windFarmState(0, 0, 'high', WIND_FARM.center);
  return {
    update(seconds: number, nightFactor: number, tier: QualityTier, focus: Point) {
      state = windFarmState(seconds, nightFactor, tier, focus);
      root.visible = state.visible;
      if (!state.visible) return;
      turbines.forEach((turbine, i) => {
        for (let blade = 0; blade < 3; blade++) {
          const angle = state.angles[i]! + blade * Math.PI * 2 / 3;
          quaternion.setFromAxisAngle(axis, angle);
          position.set(turbine.x, turbine.hub, turbine.z + 1.75);
          scale.set(1, 1, 1);
          matrix.compose(position, quaternion, scale);
          blades.setMatrixAt(i * 3 + blade, matrix);
          tips.setMatrixAt(i * 3 + blade, matrix);
        }
      });
      blades.instanceMatrix.needsUpdate = true;
      tips.instanceMatrix.needsUpdate = true;
      beaconMaterial.opacity = state.beacon;
      glowMaterial.opacity = state.glow ? state.beacon * .55 : 0;
    },
    snapshot: () => state,
    dispose() {
      root.removeFromParent();
      for (const mesh of [blades, tips, beacons]) mesh.dispose();
      for (const resource of disposables) resource.dispose();
    },
  };
}
