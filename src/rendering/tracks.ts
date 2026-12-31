import {
  BufferAttribute, BufferGeometry, Mesh, MeshBasicNodeMaterial,
} from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import {
  attribute, float, renderGroup, smoothstep, uniform, uv, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { surfaceInfoAt } from '../world/island.ts';
import type { QualityTier } from '../quality/index.ts';

/**
 * Ground tracks (owner scope 2026-12-22): footprints on dirt/sand/grass, tyre
 * tracks on dirt/sand, hard-braking marks and clear-oversteer drift marks.
 *
 * One preallocated dynamic BufferGeometry ring buffer, one draw call for
 * everything. Spawning writes four vertices; fading is a birth-time term in
 * the shader, so a frame with no new track costs one uniform write. Short
 * life (30 s, rain washes faster), dark pressed-in look, off on low tier.
 */

export const TRACK_LIFE_SECONDS = 30;
export const TRACK_BUDGET = {
  high: { feet: 768, tyres: 4096 },
  balanced: { feet: 576, tyres: 3072 },
  low: { feet: 0, tyres: 0 },
} as const;
/** NPC footprints only inside this radius around the player. */
export const NPC_FOOT_RADIUS = 30;
/** Drift marks need clear oversteer, not ordinary cornering. */
export const DRIFT_SLIP_ANGLE = .22;
export const DRIFT_MIN_SPEED = 6;
/** Hard braking: deceleration (m/s²) and speed gates, NPCs included. */
export const BRAKE_DECEL = 3.6;
export const BRAKE_MIN_SPEED = 7;

export type TrackWalker = Readonly<{
  id: string; x: number; z: number; yaw: number;
  /** Support height under the feet; selects the level on decks. */
  y?: number;
  motion: 'idle' | 'walk' | 'run';
}>;
/** Surface/support answer at a contact point. The original island is
 * the default; a custom map injects its document support index so
 * footprints and tyre marks follow city terrain, lot dressing and
 * road/bridge decks instead of original coordinates. Null = no mark
 * surface (open water). */
export type TrackSurfaceQuery = (
  point: Readonly<{ x: number; z: number }>, preferredY?: number,
) => Readonly<{ kind: string; y: number }> | null;
export type TrackVehicle = Readonly<{
  id: string; x: number; z: number; yaw: number;
  /** Support height under the wheels; selects the level on decks. */
  y?: number;
  /** Signed forward speed, m/s. */
  speed: number;
  halfWidth: number; halfLength: number;
  /** Player wheel physics only: largest |slip angle| this step, radians. */
  slipAngle?: number;
  /** Player brake input 0..1 when known. */
  brake?: number;
  /** Explicit wheel contact offsets (a ahead, b left); default: rear pair. */
  wheels?: readonly Readonly<{ a: number; b: number }>[];
}>;
export type TrackFeed = Readonly<{
  focus: Readonly<{ x: number; z: number }>;
  player: TrackWalker | null;
  npcs: readonly TrackWalker[];
  vehicles: readonly TrackVehicle[];
}>;

/** Rain shortens life: full rain keeps a third of the dry lifetime. */
export function trackLife(precipitation: number): number {
  const rain = Math.max(0, Math.min(1, precipitation || 0));
  return TRACK_LIFE_SECONDS / (1 + rain * 2);
}

/** 0 = no mark. Dirt/sand always mark; asphalt needs brake or drift. */
export function tyreIntensity(input: {
  surface: string; speed: number; decel: number;
  slipAngle?: number | undefined; brake?: number | undefined;
}): number {
  const speed = Math.abs(input.speed);
  if (speed < 1) return 0;
  if (input.surface === 'dirt' || input.surface === 'sand') {
    return Math.min(.55, .28 + speed * .012);
  }
  if (input.surface !== 'asphalt' && input.surface !== 'concrete') return 0;
  let intensity = 0;
  const hardBrake = speed > BRAKE_MIN_SPEED
    && (input.decel > BRAKE_DECEL || ((input.brake ?? 0) > .75 && input.decel > 2.5));
  if (hardBrake) intensity = Math.max(intensity, Math.min(.8, .35 + input.decel * .07));
  const slip = Math.abs(input.slipAngle ?? 0);
  if (speed > DRIFT_MIN_SPEED && slip > DRIFT_SLIP_ANGLE) {
    intensity = Math.max(intensity, Math.min(.85, .3 + (slip - DRIFT_SLIP_ANGLE) * 1.6));
  }
  return intensity;
}

type Quad = readonly [number, number, number, number, number, number, number, number];

/** Ring writer over preallocated vertex arrays; pure and unit-testable. */
export class TrackRing {
  readonly positions: Float32Array;
  readonly uvs: Float32Array;
  readonly data: Float32Array;
  cursor = 0;
  spawned = 0;
  readonly capacity: number;
  constructor(capacity: number) {
    this.capacity = capacity;
    this.positions = new Float32Array(capacity * 4 * 3);
    this.uvs = new Float32Array(capacity * 4 * 2);
    this.data = new Float32Array(capacity * 4 * 4);
    for (let i = 0; i < capacity; i++) {
      const uvBase = i * 8;
      this.uvs.set([0, 0, 1, 0, 1, 1, 0, 1], uvBase);
      // Birth far in the past: never-spawned slots fade to alpha 0.
      for (let v = 0; v < 4; v++) this.data[(i * 4 + v) * 4] = -1e6;
    }
  }
  /** corners: x,z pairs (4). Returns the slot written, or -1 when disabled. */
  write(corners: Quad, y: number | readonly [number, number, number, number],
    birth: number, life: number,
    intensity: number, type: number): number {
    if (this.capacity === 0 || intensity <= 0) return -1;
    const slot = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    this.spawned++;
    for (let v = 0; v < 4; v++) {
      const p = (slot * 4 + v) * 3;
      this.positions[p] = corners[v * 2]!;
      this.positions[p + 1] = typeof y === 'number' ? y : y[v]!;
      this.positions[p + 2] = corners[v * 2 + 1]!;
      const d = (slot * 4 + v) * 4;
      this.data[d] = birth;
      this.data[d + 1] = life;
      this.data[d + 2] = intensity;
      this.data[d + 3] = type;
    }
    return slot;
  }
  /** Slots whose fade has not finished at the given track-clock second. */
  alive(at: number): number {
    let count = 0;
    for (let i = 0; i < this.capacity; i++) {
      const d = i * 16;
      if (this.data[d]! + this.data[d + 1]! > at) count++;
    }
    return count;
  }
}

const TYPE_FOOT = 0;
const TYPE_TYRE = 1;
const TYPE_GRASS_FOOT = 2;
// A single readable sole, not a detailed tread at this camera distance.
export const FOOTPRINT_HALF_WIDTH = .105;
export const FOOTPRINT_HALF_LENGTH = .20;

type WalkerState = { x: number; z: number; acc: number; side: number };
type WheelState = {
  x: number; z: number; y: number; active: boolean; heading: number;
};
type VehicleState = { speed: number; wheels: Map<string, WheelState> };

export function createTracks(parent: Object3D,
    surfaceAt: TrackSurfaceQuery = point => surfaceInfoAt(point)) {
  let tier: QualityTier = 'high';
  let feet = new TrackRing(TRACK_BUDGET.high.feet);
  let tyres = new TrackRing(TRACK_BUDGET.high.tyres);
  let geometry: BufferGeometry | undefined;
  let mesh: Mesh | undefined;
  let positionAttr: BufferAttribute | undefined;
  let dataAttr: BufferAttribute | undefined;
  let dirtyFrom = Infinity;
  let dirtyTo = -Infinity;
  const now = uniform(0).setGroup(renderGroup);
  const grade = uniform(1).setGroup(renderGroup);
  const material = new MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, fog: false,
  });
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.polygonOffsetUnits = -2;
  {
    const data = varying(attribute('trackData', 'vec4'));
    const age = now.sub(data.x).div(data.y.max(.001)).clamp(0, 1);
    const fade = age.oneMinus();
    const p = uv();
    // One broad, softly edged oval for walking prints; tyre tread unchanged.
    // Keep smoothstep edges ascending on both GLSL and WGSL.
    const sole = p.sub(vec2(.5, .5)).mul(2).length();
    const foot = smoothstep(float(.82), float(1), sole).oneMinus();
    const edge = smoothstep(float(0), float(.18), p.x)
      .mul(smoothstep(float(.82), float(1), p.x).oneMinus());
    const tread = p.y.mul(14).fract().mul(.35).add(.65);
    const tyre = edge.mul(tread);
    const shape = data.w.equal(TYPE_TYRE).select(tyre, foot);
    const alpha = shape.mul(data.z).mul(fade).mul(fade);
    // Dark pressed-in tone, graded with the day/night cycle so tracks
    // never glow at night.
    const colour = data.w.equal(TYPE_GRASS_FOOT)
      .select(vec3(.035, .052, .025), vec3(.16, .12, .09)).mul(grade);
    material.outputNode = vec4(colour, alpha);
  }

  function rebuild() {
    mesh?.removeFromParent();
    geometry?.dispose();
    const budget = TRACK_BUDGET[tier];
    feet = new TrackRing(budget.feet);
    tyres = new TrackRing(budget.tyres);
    const capacity = budget.feet + budget.tyres;
    geometry = new BufferGeometry();
    const positions = new Float32Array(capacity * 4 * 3);
    const uvs = new Float32Array(capacity * 4 * 2);
    const data = new Float32Array(capacity * 4 * 4);
    positions.set(feet.positions); positions.set(tyres.positions, feet.positions.length);
    uvs.set(feet.uvs); uvs.set(tyres.uvs, feet.uvs.length);
    data.set(feet.data); data.set(tyres.data, feet.data.length);
    positionAttr = new BufferAttribute(positions, 3);
    dataAttr = new BufferAttribute(data, 4);
    positionAttr.setUsage(35048); // DynamicDrawUsage
    dataAttr.setUsage(35048);
    geometry.setAttribute('position', positionAttr);
    geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
    geometry.setAttribute('trackData', dataAttr);
    const index = new Uint32Array(capacity * 6);
    for (let i = 0; i < capacity; i++) {
      const v = i * 4;
      // Foot corners are ordered opposite to wheel ribbons in XZ.
      // Preserve their UV orientation; both front faces must point up.
      index.set(i < budget.feet ? [v, v + 2, v + 1, v, v + 3, v + 2]
        : [v, v + 1, v + 2, v, v + 2, v + 3], i * 6);
    }
    geometry.setIndex(new BufferAttribute(index, 1));
    mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    mesh.visible = capacity > 0;
    parent.add(mesh);
    dirtyFrom = Infinity; dirtyTo = -Infinity;
  }
  rebuild();

  function flush(ring: TrackRing, slot: number, offset: number) {
    if (slot < 0 || !positionAttr || !dataAttr) return;
    const vertex = offset + slot * 4;
    positionAttr.array.set(
      ring.positions.subarray(slot * 12, slot * 12 + 12), vertex * 3);
    dataAttr.array.set(ring.data.subarray(slot * 16, slot * 16 + 16), vertex * 4);
    dirtyFrom = Math.min(dirtyFrom, vertex);
    dirtyTo = Math.max(dirtyTo, vertex + 4);
  }

  const walkers = new Map<string, WalkerState>();
  const vehicles = new Map<string, VehicleState>();
  let seconds = 0;
  let precipitation = 0;

  function stepWalker(walker: TrackWalker, isPlayer: boolean) {
    let state = walkers.get(walker.id);
    if (!state) {
      state = { x: walker.x, z: walker.z, acc: 0, side: 1 };
      walkers.set(walker.id, state);
      return;
    }
    const dx = walker.x - state.x, dz = walker.z - state.z;
    const moved = Math.hypot(dx, dz);
    state.x = walker.x; state.z = walker.z;
    if (walker.motion === 'idle' || moved > 2) { state.acc = 0; return; }
    state.acc += moved;
    const stride = walker.motion === 'run' ? 1.05 : .68;
    if (state.acc < stride) return;
    state.acc = 0;
    state.side = -state.side;
    const sin = Math.sin(walker.yaw), cos = Math.cos(walker.yaw);
    const cx = walker.x + cos * .11 * state.side;
    const cz = walker.z - sin * .11 * state.side;
    // Sample at the shifted foot centre, not the walker root. One query as
    // before, but the imprint follows the actual surface/height at a seam.
    const info = surfaceAt({ x: cx, z: cz }, walker.y);
    if (!info) return;
    if (info.kind !== 'dirt' && info.kind !== 'sand' && info.kind !== 'grass') return;
    const grass = info.kind === 'grass';
    const hw = FOOTPRINT_HALF_WIDTH, hl = FOOTPRINT_HALF_LENGTH;
    const corner = (side: number, along: number): [number, number] => [
      cx + cos * side * hw + sin * along * hl,
      cz - sin * side * hw + cos * along * hl,
    ];
    const [a, b, c, d] = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    // Corner heights follow a slope instead of one flat quad at the
    // centre height; flat ground keeps the exact original height.
    const cornerY = [a, b, c, d].map(([x, z]) =>
      (surfaceAt({ x, z }, walker.y)?.y ?? info.y) + .012) as
      [number, number, number, number];
    const slot = feet.write(
      [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]],
      cornerY, seconds, trackLife(precipitation),
      grass ? (isPlayer ? .65 : .54) : (isPlayer ? .62 : .52),
      grass ? TYPE_GRASS_FOOT : TYPE_FOOT);
    flush(feet, slot, 0);
  }

  function stepVehicle(vehicle: TrackVehicle, dt: number) {
    let state = vehicles.get(vehicle.id);
    if (!state) {
      state = { speed: vehicle.speed, wheels: new Map() };
      vehicles.set(vehicle.id, state);
    }
    const decel = dt > 0
      ? Math.max(0, (Math.abs(state.speed) - Math.abs(vehicle.speed)) / dt)
        * (Math.sign(vehicle.speed) === Math.sign(state.speed) || vehicle.speed === 0 ? 1 : 0)
      : 0;
    state.speed = vehicle.speed;
    const sin = Math.sin(vehicle.yaw), cos = Math.cos(vehicle.yaw);
    const offsets = vehicle.wheels ?? [
      { a: -vehicle.halfLength * .62, b: vehicle.halfWidth * .82 },
      { a: -vehicle.halfLength * .62, b: -vehicle.halfWidth * .82 },
    ];
    offsets.forEach((offset, index) => {
      const key = String(index);
      const x = vehicle.x + sin * offset.a + cos * offset.b;
      const z = vehicle.z + cos * offset.a - sin * offset.b;
      let wheel = state!.wheels.get(key);
      if (!wheel) {
        wheel = { x, z, y: 0, active: false, heading: vehicle.yaw };
        state!.wheels.set(key, wheel);
        return;
      }
      const moved = Math.hypot(x - wheel.x, z - wheel.z);
      const info = surfaceAt({ x, z }, vehicle.y) ?? { kind: 'water', y: wheel.y };
      const intensity = tyreIntensity({
        surface: info.kind, speed: vehicle.speed, decel,
        slipAngle: vehicle.slipAngle, brake: vehicle.brake,
      });
      const headingChange = Math.abs(Math.atan2(
        Math.sin(vehicle.yaw - wheel.heading), Math.cos(vehicle.yaw - wheel.heading)));
      if (intensity <= 0 || moved > 3) {
        wheel.x = x; wheel.z = z; wheel.y = info.y;
        wheel.active = false; wheel.heading = vehicle.yaw;
        return;
      }
      if (!wheel.active) {
        wheel.x = x; wheel.z = z; wheel.y = info.y;
        wheel.active = true; wheel.heading = vehicle.yaw;
        return;
      }
      if (moved < .4 && headingChange < .05) return;
      // Ribbon segment from the previous contact to this one.
      const dx = x - wheel.x, dz = z - wheel.z;
      const length = Math.max(moved, .001);
      const px = -dz / length * .13, pz = dx / length * .13;
      const slot = tyres.write([
        wheel.x - px, wheel.z - pz, wheel.x + px, wheel.z + pz,
        x + px, z + pz, x - px, z - pz,
      ], [wheel.y + .012, wheel.y + .012, info.y + .012, info.y + .012], seconds,
        trackLife(precipitation), intensity, TYPE_TYRE);
      flush(tyres, slot, feet.capacity * 4);
      wheel.x = x; wheel.z = z; wheel.y = info.y; wheel.heading = vehicle.yaw;
    });
  }

  return {
    setQualityTier(next: QualityTier) {
      if (next === tier) return;
      tier = next;
      walkers.clear(); vehicles.clear();
      rebuild();
    },
    setWeather(nextPrecipitation: number, nightFactor: number) {
      precipitation = nextPrecipitation;
      grade.value = 1 - Math.max(0, Math.min(1, nightFactor)) * .72;
    },
    update(feed: TrackFeed, dt: number) {
      const step = Number.isFinite(dt) ? Math.max(0, Math.min(.1, dt)) : 0;
      seconds += step;
      now.value = seconds;
      if (tier === 'low') return;
      if (feed.player) stepWalker(feed.player, true);
      const seen = new Set<string>();
      for (const npc of feed.npcs) {
        if (Math.hypot(npc.x - feed.focus.x, npc.z - feed.focus.z) > NPC_FOOT_RADIUS) continue;
        seen.add(npc.id);
        stepWalker(npc, false);
      }
      for (const id of walkers.keys()) {
        if (id !== feed.player?.id && !seen.has(id)) walkers.delete(id);
      }
      const liveVehicles = new Set<string>();
      for (const vehicle of feed.vehicles) {
        liveVehicles.add(vehicle.id);
        stepVehicle(vehicle, step);
      }
      for (const id of vehicles.keys()) {
        if (!liveVehicles.has(id)) vehicles.delete(id);
      }
      if (dirtyTo > dirtyFrom && positionAttr && dataAttr) {
        for (const attr of [positionAttr, dataAttr]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(dirtyFrom * attr.itemSize,
            (dirtyTo - dirtyFrom) * attr.itemSize);
          attr.needsUpdate = true;
        }
        dirtyFrom = Infinity; dirtyTo = -Infinity;
      }
    },
    counters: () => ({tier, feetSpawned: feet.spawned, tyresSpawned: tyres.spawned}),
    snapshot: () => ({
      tier, feetSpawned: feet.spawned, tyresSpawned: tyres.spawned,
      capacity: feet.capacity + tyres.capacity,
      active: feet.alive(seconds) + tyres.alive(seconds),
    }),
    dispose() {
      mesh?.removeFromParent();
      geometry?.dispose();
      material.dispose();
    },
  };
}
