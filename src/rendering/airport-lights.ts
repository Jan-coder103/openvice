import {
  AdditiveBlending, BoxGeometry, Color, DataTexture, Group, InstancedMesh,
  LinearFilter, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion,
  RGBAFormat, SphereGeometry, Vector3,
} from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { QualityTier } from '../quality/index.ts';
import { AIRPORT, AIRPORT_EDGE_LIGHTS } from '../world/airport.ts';
import { runwayPosition } from '../world/runway.ts';
import type { Point } from '../world/island.ts';

/** F086 night airfield lighting inside the F078 budget: emissive heads and
 * additive glow only, never another real light or shadow pass. */
export function airportLightState(seconds: number, nightFactor: number,
  tier: QualityTier, focus: Point) {
  const night = Math.max(0, Math.min(1, nightFactor));
  const distance = Math.hypot(AIRPORT.tower.x - focus.x, AIRPORT.tower.z - focus.z);
  const fade = Math.max(0, Math.min(1, (170 - distance) / 40));
  const opacity = night * fade;
  // Tower beacon: one soft red pulse per second.
  const beacon = opacity * (.25 + .75 * Math.max(0, Math.sin(seconds * Math.PI * 2)) ** 3);
  return { opacity, beacon, glow: tier !== 'low', visible: opacity > .01,
    edgeLights: AIRPORT_EDGE_LIGHTS.length };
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

const THRESHOLD = [
  ...[-6, -3, 0, 3, 6].map(v => ({ ...runwayPosition(-62.5, v), color: '#37e08a' })),
  ...[-6, -3, 0, 3, 6].map(v => ({ ...runwayPosition(62.5, v), color: '#ff4438' })),
];

export function createAirportLights(parent: Object3D) {
  const root = new Group();
  root.visible = false;
  parent.add(root);
  const map = glowTexture();
  const disposables: { dispose(): void }[] = [map];

  const instanced = (geometry: BoxGeometry | PlaneGeometry | SphereGeometry,
    material: MeshBasicMaterial, points: readonly (Point & { y?: number })[],
    scale: readonly [number, number, number], flat = false) => {
    const mesh = new InstancedMesh(geometry, material, points.length);
    const matrix = new Matrix4(), quaternion = new Quaternion()
      .setFromAxisAngle(new Vector3(1, 0, 0), flat ? -Math.PI / 2 : 0);
    points.forEach((point, i) => {
      matrix.compose(new Vector3(point.x, point.y ?? 0, point.z), quaternion,
        new Vector3(...scale));
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.renderOrder = 2;
    root.add(mesh);
    disposables.push(geometry, material);
    return mesh;
  };

  // Edge-light posts stay visible by day; heads and glow wake at night.
  const postMaterial = new MeshBasicMaterial({ color: '#3a454c' });
  const posts = instanced(new BoxGeometry(.12, .55, .12), postMaterial,
    AIRPORT_EDGE_LIGHTS.map(p => ({ ...p, y: .28 })), [1, 1, 1]);
  posts.renderOrder = 0;
  const headMaterial = new MeshBasicMaterial({ color: '#ffe9b0', transparent: true,
    opacity: 0, toneMapped: false });
  instanced(new SphereGeometry(.17, 8, 6), headMaterial,
    AIRPORT_EDGE_LIGHTS.map(p => ({ ...p, y: .62 })), [1, 1, 1]);
  const thresholdMaterial = new MeshBasicMaterial({ transparent: true, opacity: 0,
    toneMapped: false });
  const threshold = instanced(new SphereGeometry(.2, 8, 6), thresholdMaterial,
    THRESHOLD.map(p => ({ ...p, y: .5 })), [1, 1, 1]);
  THRESHOLD.forEach((point, i) => threshold.setColorAt(i, new Color(point.color)));
  if (threshold.instanceColor) threshold.instanceColor.needsUpdate = true;

  const glowMaterial = new MeshBasicMaterial({ map, color: '#ffd98a', transparent: true,
    opacity: 0, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
  const edgeGlow = instanced(new PlaneGeometry(1, 1), glowMaterial,
    AIRPORT_EDGE_LIGHTS.map(p => ({ ...p, y: .06 })), [3.4, 3.4, 1], true);
  const floodMaterial = new MeshBasicMaterial({ map, color: '#ffe3ae', transparent: true,
    opacity: 0, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
  const floodGlow = instanced(new PlaneGeometry(1, 1), floodMaterial,
    AIRPORT.floodlights.map(p => ({ x: p.x, z: p.z, y: .07 })), [17, 17, 1], true);
  const floodHeadMaterial = new MeshBasicMaterial({ color: '#fff3cf', transparent: true,
    opacity: 0, toneMapped: false });
  instanced(new BoxGeometry(1.15, .3, .34), floodHeadMaterial,
    AIRPORT.floodlights.map(p => ({ x: p.x, z: p.z, y: p.y + .16 })), [1, 1, 1]);

  const beaconGeometry = new SphereGeometry(.34, 10, 8);
  const beaconMaterial = new MeshBasicMaterial({ color: '#ff352b', transparent: true,
    opacity: 0, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
  const beacon = new Mesh(beaconGeometry, beaconMaterial);
  beacon.position.set(AIRPORT.beacon.x, AIRPORT.beacon.y, AIRPORT.beacon.z);
  beacon.renderOrder = 3;
  root.add(beacon);
  disposables.push(beaconGeometry, beaconMaterial);

  let state = airportLightState(0, 0, 'high', AIRPORT.tower);
  return {
    update(seconds: number, night: number, tier: QualityTier, focus: Point) {
      state = airportLightState(seconds, night, tier, focus);
      // Posts are daytime scenery; only the lit layer follows the night.
      root.visible = true;
      headMaterial.opacity = state.opacity;
      thresholdMaterial.opacity = state.opacity;
      floodHeadMaterial.opacity = state.opacity;
      glowMaterial.opacity = state.glow ? .5 * state.opacity : 0;
      floodMaterial.opacity = state.glow ? .42 * state.opacity : 0;
      edgeGlow.visible = floodGlow.visible = state.glow && state.visible;
      beaconMaterial.opacity = state.beacon;
      beacon.visible = state.visible;
    },
    snapshot: () => state,
    dispose() {
      root.removeFromParent();
      for (const item of disposables) item.dispose();
    },
  };
}
