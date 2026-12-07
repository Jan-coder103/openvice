import RAPIER from '@dimforge/rapier3d-compat';
import type { PhysicsPose, StaticTriangleMesh } from '../core/index';

let initialization: Promise<void> | undefined;

/** Shared WASM stays initialized; every simulation owns and frees its own world. */
export async function initializePhysicsDependency(): Promise<string> {
  initialization ??= RAPIER.init().catch((error: unknown) => { initialization = undefined; throw error; });
  await initialization;
  return RAPIER.version();
}

/** Identity is local to one adapter; engine handles are never exposed. */
export interface PhysicsBody { readonly id: number }
export interface CuboidBodyOptions {
  readonly kind: 'fixed' | 'dynamic';
  readonly position: PhysicsPose['position'];
  readonly halfExtents: PhysicsPose['position'];
  readonly velocity?: PhysicsPose['position'];
}

export interface PhysicsSimulation {
  createCuboid(options: CuboidBodyOptions): PhysicsBody;
  createStaticTriangleMesh(mesh: StaticTriangleMesh): PhysicsBody;
  createCharacter(position: PhysicsPose['position'], halfExtents: PhysicsPose['position']): PhysicsBody;
  setCharacterVelocity(body: PhysicsBody, velocity: { readonly x: number; readonly z: number }): void;
  removeBody(body: PhysicsBody): void;
  step(): void;
  getPose(body: PhysicsBody, alpha?: number): PhysicsPose;
  getSnapshot(): { readonly bodies: number; readonly colliders: number; readonly characters: number; readonly steps: number; readonly disposed: boolean };
  dispose(): void;
}

/** R056: owns all bodies and attached colliders, including failure and teardown paths. */
export function createPhysicsSimulation(stepSeconds: number): PhysicsSimulation {
  if (!Number.isFinite(stepSeconds) || stepSeconds <= 0) throw new Error('Invalid physics timestep.');
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = stepSeconds;
  type Entry = { body: RAPIER.RigidBody; previous: PhysicsPose; character?: boolean };
  const entries = new Map<PhysicsBody, Entry>();
  let nextId = 0;
  let steps = 0;
  let disposed = false;
  const assertActive = (): void => { if (disposed) throw new Error('Physics simulation disposed.'); };
  const readPose = (body: RAPIER.RigidBody): PhysicsPose => ({ position: { ...body.translation() }, rotation: { ...body.rotation() } });
  const entryFor = (id: PhysicsBody): Entry => {
    assertActive();
    const entry = entries.get(id);
    if (!entry) throw new Error('Unknown physics body.');
    return entry;
  };
  return {
    createCuboid(options) {
      assertActive();
      if (options.kind !== 'fixed' && options.kind !== 'dynamic') throw new Error('Invalid body kind.');
      for (const vector of [options.position, options.halfExtents, options.velocity ?? { x: 0, y: 0, z: 0 }]) {
        if (![vector.x, vector.y, vector.z].every(Number.isFinite)) throw new Error('Invalid body vector.');
      }
      if (![options.halfExtents.x, options.halfExtents.y, options.halfExtents.z].every(value => value > 0)) {
        throw new Error('Cuboid extents must be positive.');
      }
      const { x, y, z } = options.position;
      const descriptor = options.kind === 'fixed' ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic();
      descriptor.setTranslation(x, y, z);
      if (options.velocity) descriptor.setLinvel(options.velocity.x, options.velocity.y, options.velocity.z);
      const body = world.createRigidBody(descriptor);
      try {
        const half = options.halfExtents;
        world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z), body);
        const id = Object.freeze({ id: ++nextId });
        entries.set(id, { body, previous: readPose(body) });
        return id;
      } catch (error: unknown) { world.removeRigidBody(body); throw error; }
    },
    createStaticTriangleMesh({ vertices, indices }) {
      assertActive();
      if (vertices.length < 9 || vertices.length % 3 || indices.length < 3 || indices.length % 3
        || !vertices.every(Number.isFinite) || !indices.every(index => index < vertices.length / 3)) {
        throw new Error('Invalid static triangle mesh.');
      }
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      try {
        world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES_TWO_SIDED), body);
        const id = Object.freeze({ id: ++nextId });
        entries.set(id, { body, previous: readPose(body) });
        return id;
      } catch (error: unknown) { world.removeRigidBody(body); throw error; }
    },
    createCharacter(position, halfExtents) {
      assertActive();
      if (![position.x, position.y, position.z, halfExtents.x, halfExtents.y, halfExtents.z].every(Number.isFinite)
        || ![halfExtents.x, halfExtents.y, halfExtents.z].every(value => value > 0)) throw new Error('Invalid character dimensions or position.');
      if (halfExtents.x !== halfExtents.z || halfExtents.y <= halfExtents.x) throw new Error('Invalid capsule dimensions.');
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations().setCcdEnabled(true)
        .setTranslation(position.x, position.y, position.z));
      try {
        world.createCollider(RAPIER.ColliderDesc.capsule(halfExtents.y - halfExtents.x, halfExtents.x)
          .setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitution(0), body);
        const id = Object.freeze({ id: ++nextId });
        entries.set(id, { body, previous: readPose(body), character: true });
        return id;
      } catch (error: unknown) { world.removeRigidBody(body); throw error; }
    },
    setCharacterVelocity(id, velocity) {
      const entry = entryFor(id);
      if (!entry.character) throw new Error('Body is not a character.');
      if (![velocity.x, velocity.z].every(Number.isFinite)) throw new Error('Invalid character velocity.');
      const current = entry.body.linvel();
      entry.body.setLinvel({ x: velocity.x, y: current.y, z: velocity.z }, true);
    },
    removeBody(id) {
      const entry = entryFor(id);
      world.removeRigidBody(entry.body); // Rapier also removes its attached colliders.
      entries.delete(id);
    },
    step() {
      assertActive();
      for (const entry of entries.values()) entry.previous = readPose(entry.body);
      world.step();
      steps += 1;
    },
    getPose(id, alpha = 1) {
      if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) throw new Error('Invalid interpolation fraction.');
      const entry = entryFor(id);
      const current = readPose(entry.body);
      const previous = entry.previous;
      const blend = (a: number, b: number): number => a + (b - a) * alpha;
      // Normalized shortest-path quaternion interpolation keeps rotations valid across sign flips.
      const a = previous.rotation;
      const b = current.rotation;
      const sign = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1;
      const rotation = { x: blend(a.x, b.x * sign), y: blend(a.y, b.y * sign),
        z: blend(a.z, b.z * sign), w: blend(a.w, b.w * sign) };
      const norm = Math.hypot(rotation.x, rotation.y, rotation.z, rotation.w);
      return { position: { x: blend(previous.position.x, current.position.x),
        y: blend(previous.position.y, current.position.y), z: blend(previous.position.z, current.position.z) },
      rotation: { x: rotation.x / norm, y: rotation.y / norm, z: rotation.z / norm, w: rotation.w / norm } };
    },
    getSnapshot: () => ({ bodies: disposed ? 0 : world.bodies.len(), colliders: disposed ? 0 : world.colliders.len(), characters: disposed ? 0 : [...entries.values()].filter(entry => entry.character).length, steps, disposed }),
    dispose() {
      if (disposed) return;
      disposed = true;
      entries.clear();
      world.free();
    },
  };
}
