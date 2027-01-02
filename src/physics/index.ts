import RAPIER from '@dimforge/rapier3d-compat';
import type { SegmentHit } from '../combat/index.ts';
import type { PropDefinition } from '../props/index';
import type { FixedCylinder, PhysicsPose, StaticTriangleMesh } from '../core/index';
import { addDrivingBody, commandDrivingBody } from './vehicle.ts';
import type { DrivingBodyOptions, DrivingVelocity } from './vehicle.ts';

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
  readonly yaw?: number;
}

export interface PhysicsSimulation {
  createImpactProp(definition: PropDefinition, position: PhysicsPose['position'], yaw: number): PhysicsBody;
  isPropActive(body: PhysicsBody): boolean;
  createCuboid(options: CuboidBodyOptions): PhysicsBody;
  /**
   * Explicit kinematic body. Only `roadImpact` bodies (traffic cars)
   * count as approaching road bodies for walker impacts; aircraft
   * wrappers pass false, so a helicopter never road-knocks the player.
   */
  createKinematicBody(position: PhysicsPose['position'], half: PhysicsPose['position'], yaw: number,
    options?: { readonly groups?: number; readonly roadImpact?: boolean }): PhysicsBody;
  moveKinematicBody(body: PhysicsBody, position: PhysicsPose['position'], yaw: number): void;
  /** Immediate discontinuous move, with no swept velocity or interpolation. */
  teleportKinematicBody(body: PhysicsBody, position: PhysicsPose['position'], yaw: number): void;
  createAircraftBody(position: PhysicsPose['position'], half: PhysicsPose['position'], yaw: number, groups?: number): PhysicsBody;
  moveAircraft(body: PhysicsBody, position: PhysicsPose['position'], yaw: number): void;
  isAircraftClear(body: PhysicsBody, position: PhysicsPose['position'], half: PhysicsPose['position'], yaw: number, groups?: number): boolean;
  createStaticTriangleMesh(mesh: StaticTriangleMesh, vehiclesOnly?: boolean, cylinders?: readonly FixedCylinder[], groups?: number): PhysicsBody;
  createCharacter(position: PhysicsPose['position'], halfExtents: PhysicsPose['position']): PhysicsBody;
  createResidentBody(position: PhysicsPose['position'], radius: number, halfHeight: number): PhysicsBody;
  moveResidentBody(body: PhysicsBody, position: PhysicsPose['position'], prone: boolean): void;
  residentTouchesPlayer(body: PhysicsBody): boolean;
  setCharacterVelocity(body: PhysicsBody, velocity: { readonly x: number; readonly z: number }): void;
  shiftCharacter(body: PhysicsBody, dy: number): void;
  /** Switch the character capsule low/high; false when standing is blocked.
   * Standing may shift a short step along `away` to clear a stopped vehicle. */
  setCharacterProne(body: PhysicsBody, prone: boolean,
    away?: { readonly x: number; readonly z: number }): boolean;
  canCharacterStand(body: PhysicsBody,
    away?: { readonly x: number; readonly z: number }): boolean;
  setCharacterSwimming(body: PhysicsBody, swimming: boolean, surfaceY: number): void;
  isCharacterClear(position: PhysicsPose['position'], half: PhysicsPose['position'], exclude?: PhysicsBody): boolean;
  removeBody(body: PhysicsBody): void;
  canReachBody(from: PhysicsPose['position'], to: PhysicsPose['position'], target: PhysicsBody): boolean;
  groundHeightAt(position: { readonly x: number; readonly z: number }): number | null;
  findCharacterStand(position: { readonly x: number; readonly z: number }, half: PhysicsPose['position'], exclude?: PhysicsBody, sweep?: boolean, elevatedSupport?: number): PhysicsPose['position'] | null;
  createDrivingBody(options: DrivingBodyOptions): PhysicsBody;
  /** F149 takeover: convert a kinematic traffic body in place into
   * the dynamic driving chassis (same body/collider identity, mass
   * and driving constraints applied), never a duplicate body. */
  convertToDrivingBody(body: PhysicsBody, mass: number): void;
  setDrivingVelocity(body: PhysicsBody, velocity: DrivingVelocity): void;
  getDrivingVelocity(body: PhysicsBody): DrivingVelocity;
  getDrivingImpact(body: PhysicsBody): { readonly speed: number; readonly bodies: readonly PhysicsBody[] };
  setDrivingActive(body: PhysicsBody, active: boolean): void;
  setDrivingHeight(body: PhysicsBody, height: number): void;
  /** F146 map teleport: relocate a chassis, stationary, no interpolation streak. */
  teleportDriving(body: PhysicsBody, position: PhysicsPose['position'], yaw: number): void;
  step(): void;
  /** Make newly installed/moved colliders visible to scene queries
   * (ray/shape casts) without advancing simulation time or bodies:
   * Rapier only rebuilds its query BVH inside a step, so a zero-length
   * step refreshes it. Step count and gameplay clock are untouched. */
  refreshSceneQueries(): void;
  getStepCount(): number;
  getPose(body: PhysicsBody, alpha?: number): PhysicsPose;
  getWalkerRoadImpact(body: PhysicsBody): { readonly speed: number;
    readonly away: { readonly x: number; readonly z: number } };
  traceSight(from: PhysicsPose['position'], to: PhysicsPose['position'], ignore: readonly PhysicsBody[]): PhysicsPose['position'] | null;
  isRoadSpawnClear(position: PhysicsPose['position'], half: PhysicsPose['position'], yaw: number, exclude?: PhysicsBody): boolean;
  traceCombat(from: PhysicsPose['position'], to: PhysicsPose['position'], exclude: PhysicsBody | undefined, knock: boolean): SegmentHit | null;
  getSnapshot(): { readonly bodies: number; readonly colliders: number; readonly characters: number; readonly steps: number; readonly disposed: boolean };
  dispose(): void;
}

/** R056: owns all bodies and attached colliders, including failure and teardown paths. */
export function createPhysicsSimulation(stepSeconds: number): PhysicsSimulation {
  if (!Number.isFinite(stepSeconds) || stepSeconds <= 0) throw new Error('Invalid physics timestep.');
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = stepSeconds;
  type Entry = { body: RAPIER.RigidBody; previous: PhysicsPose; permanentlyFixed?: boolean;
    character?: { radius: number; halfHeight: number; prone: boolean }; driving?: boolean;
    resident?: { radius: number; halfHeight: number; prone: boolean };
    kinematic?: { roadImpact: boolean; next: PhysicsPose['position'] | null };
    beforeVelocity?: { x: number; z: number }; impactSpeed?: number; impactBodies?: PhysicsBody[] };
  const events = new RAPIER.EventQueue(true);
  const props = new Map<PhysicsBody, { definition: PropDefinition; active: boolean }>();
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
  const drivingFor = (id: PhysicsBody): Entry => {
    const entry = entryFor(id);
    if (!entry.driving) throw new Error('Body is not a driving chassis.');
    return entry;
  };
  const yawRotation = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
  const groundHeightAt = (position: { readonly x: number; readonly z: number }): number | null => {
    assertActive();
    // Only the island's at-grade support; water, elevated obstacles and
    // vehicle-only shore rails cannot provide a landing surface.
    const support = world.castRay(new RAPIER.Ray({ ...position, y: .22 }, { x: 0, y: -1, z: 0 }), .3, true,
      RAPIER.QueryFilterFlags.ONLY_FIXED, 0x0002ffff);
    return support && support.timeOfImpact >= .12 ? .22 - support.timeOfImpact : null;
  };
  const characterStandPose = (entry: Entry,
      away?: { readonly x: number; readonly z: number }): PhysicsPose['position'] | null => {
    const shape = entry.character;
    if (!shape) throw new Error('Body is not a character.');
    const position = entry.body.translation();
    if (!shape.prone) return { ...position };
    // A vehicle stopped against the prone capsule must not trap the player:
    // try the spot itself, then short steps away from it, like residents do.
    const length = away ? Math.hypot(away.x, away.z) : 0;
    const base = length > .001 ? { x: away!.x / length, z: away!.z / length } : { x: 0, z: 1 };
    const directions = [0, .6, -.6, 1.2, -1.2].map(angle => ({
      x: base.x * Math.cos(angle) - base.z * Math.sin(angle),
      z: base.z * Math.cos(angle) + base.x * Math.sin(angle),
    }));
    for (const offset of [0, .18, .36, .54, .72]) {
      for (const direction of offset === 0 ? directions.slice(0, 1) : directions) {
        const point = { x: position.x + direction.x * offset, z: position.z + direction.z * offset };
        // Curbs and other raised support fall back to the prone bottom.
        const support = groundHeightAt(point) ?? position.y - (shape.radius + .08);
        // A small lift keeps ordinary ground contact from reading as a blocker.
        const candidate = { ...point, y: support + shape.halfHeight + .04 };
        if (!world.intersectionWithShape(candidate, { x: 0, y: 0, z: 0, w: 1 },
          new RAPIER.Capsule(shape.halfHeight - shape.radius, shape.radius),
          undefined, 0x0002ffff, undefined, entry.body)) return candidate;
      }
    }
    return null;
  };
  const createKinematicBody = (position: PhysicsPose['position'],
      half: PhysicsPose['position'], yaw: number,
      options?: { readonly groups?: number; readonly roadImpact?: boolean }): PhysicsBody => {
    assertActive();
    if (![position.x, position.y, position.z, half.x, half.y, half.z, yaw]
      .every(Number.isFinite)
      || ![half.x, half.y, half.z].every(value => value > 0))
      throw new Error('Invalid kinematic body.');
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(position.x, position.y, position.z).setRotation(yawRotation(yaw)));
    try {
      const collider = RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z);
      if (options?.groups !== undefined) collider.setCollisionGroups(options.groups);
      world.createCollider(collider, body);
      const id = Object.freeze({ id: ++nextId });
      entries.set(id, { body, previous: readPose(body),
        kinematic: { roadImpact: options?.roadImpact === true, next: null } });
      return id;
    } catch (error) { world.removeRigidBody(body); throw error; }
  };
  const moveKinematicBody = (id: PhysicsBody,
      position: PhysicsPose['position'], yaw: number): void => {
    const entry = entryFor(id);
    if (!entry.kinematic) throw new Error('Body is not kinematic.');
    if (![position.x, position.y, position.z, yaw].every(Number.isFinite))
      throw new Error('Invalid kinematic move.');
    entry.kinematic.next = { ...position };
    entry.body.setNextKinematicTranslation(position);
    entry.body.setNextKinematicRotation(yawRotation(yaw));
  };
  return {
    groundHeightAt,
    createImpactProp(definition, position, yaw) {
      assertActive();
      if (![position.x,position.y,position.z,yaw].every(Number.isFinite)) throw new Error('Invalid prop pose.');
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(position.x,position.y,position.z)
        .setRotation({x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)}).setCcdEnabled(true));
      try {
        const h=definition.collider.halfExtents, c=definition.collider.center;
        world.createCollider(RAPIER.ColliderDesc.cuboid(...h).setTranslation(...c).setMass(definition.massKg)
          .setFriction(definition.friction).setRestitution(definition.restitution)
          .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(0),body);
        const id=Object.freeze({id:++nextId});
        entries.set(id,{body,previous:readPose(body)});
        props.set(id,{definition,active:false});
        return id;
      } catch(error) { world.removeRigidBody(body); throw error; }
    },
    isPropActive(id) { entryFor(id); return props.get(id)?.active ?? false; },
    createDrivingBody(options) {
      assertActive();
      const body = addDrivingBody(world, options);
      const id = Object.freeze({ id: ++nextId });
      entries.set(id, { body, previous: readPose(body), driving: true });
      return id;
    },
    convertToDrivingBody(id, mass) {
      const entry = entryFor(id);
      if (!entry.kinematic) throw new Error('Body is not kinematic.');
      if (!Number.isFinite(mass) || mass <= 0) throw new Error('Invalid driving mass.');
      const { body } = entry;
      body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      body.setEnabledTranslations(true, false, true, true);
      body.setEnabledRotations(false, true, false, true);
      body.enableCcd(true);
      for (let i = 0; i < body.numColliders(); i++) {
        const collider = body.collider(i);
        collider.setMass(mass);
        collider.setFriction(0);
        collider.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
        collider.setRestitution(0);
      }
      commandDrivingBody(body, { vx: 0, vz: 0, yawRate: 0 });
      delete entry.kinematic;
      entry.driving = true;
      entry.previous = readPose(body);
    },
    setDrivingVelocity(id, velocity) { commandDrivingBody(drivingFor(id).body, velocity); },
    getDrivingVelocity(id) {
      const body = drivingFor(id).body;
      const v = body.linvel(), yaw = body.angvel().y;
      return { vx: v.x, vz: v.z, yawRate: yaw };
    },
    getDrivingImpact(id) {
      const entry = drivingFor(id);
      return { speed: entry.impactSpeed ?? 0, bodies: [...(entry.impactBodies ?? [])] };
    },
    setDrivingActive(id, active) {
      const entry = drivingFor(id);
      // Freeze the same collision shape wherever the driver left it.
      commandDrivingBody(entry.body, { vx: 0, vz: 0, yawRate: 0 });
      entry.body.setBodyType(active ? RAPIER.RigidBodyType.Dynamic : RAPIER.RigidBodyType.Fixed, true);
      entry.previous = readPose(entry.body);
    },
    setDrivingHeight(id, height) {
      if (!Number.isFinite(height)) throw new Error('Invalid driving support height.');
      const { body } = drivingFor(id), position = body.translation();
      if (Math.abs(position.y - height) > 1e-5) body.setTranslation({ x: position.x, y: height, z: position.z }, true);
    },
    teleportDriving(id, position, yaw) {
      if (![position.x, position.y, position.z, yaw].every(Number.isFinite))
        throw new Error('Invalid driving teleport.');
      const entry = drivingFor(id);
      entry.body.setTranslation(position, true);
      entry.body.setRotation(yawRotation(yaw), true);
      commandDrivingBody(entry.body, { vx: 0, vz: 0, yawRate: 0 });
      entry.impactSpeed = 0;
      entry.impactBodies = [];
      entry.beforeVelocity = { x: 0, z: 0 };
      entry.previous = readPose(entry.body);
    },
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
      if (options.yaw !== undefined) {
        if (!Number.isFinite(options.yaw)) throw new Error('Invalid body yaw.');
        descriptor.setRotation({ x: 0, y: Math.sin(options.yaw / 2), z: 0, w: Math.cos(options.yaw / 2) });
      }
      if (options.velocity) descriptor.setLinvel(options.velocity.x, options.velocity.y, options.velocity.z);
      const body = world.createRigidBody(descriptor);
      try {
        const half = options.halfExtents;
        world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z), body);
        const id = Object.freeze({ id: ++nextId });
        entries.set(id, { body, previous: readPose(body), permanentlyFixed: options.kind === 'fixed' });
        return id;
      } catch (error: unknown) { world.removeRigidBody(body); throw error; }
    },
    createKinematicBody,
    moveKinematicBody,
    teleportKinematicBody(id, position, yaw) {
      const entry = entryFor(id);
      if (!entry.kinematic) throw new Error('Body is not kinematic.');
      if (![position.x, position.y, position.z, yaw].every(Number.isFinite))
        throw new Error('Invalid kinematic teleport.');
      const rotation = yawRotation(yaw);
      entry.body.setTranslation(position, true);
      entry.body.setRotation(rotation, true);
      entry.body.setNextKinematicTranslation(position);
      entry.body.setNextKinematicRotation(rotation);
      entry.kinematic.next = null;
      entry.beforeVelocity = { x: 0, z: 0 };
      entry.previous = readPose(entry.body);
    },
    createAircraftBody(position, half, yaw, groups) {
      return createKinematicBody(position, half, yaw,
        { ...(groups !== undefined ? { groups } : {}), roadImpact: false });
    },
    moveAircraft(id, position, yaw) {
      moveKinematicBody(id, position, yaw);
    },
    isAircraftClear(id, position, half, yaw, groups) {
      return !world.intersectionWithShape(position, yawRotation(yaw), new RAPIER.Cuboid(half.x, half.y, half.z),
        undefined, groups, undefined, entryFor(id).body);
    },
    createStaticTriangleMesh({ vertices, indices }, vehiclesOnly = false, cylinders = [], groups) {
      assertActive();
      if (vertices.length < 9 || vertices.length % 3 || indices.length < 3 || indices.length % 3
        || !vertices.every(Number.isFinite) || !indices.every(index => index < vertices.length / 3)) {
        throw new Error('Invalid static triangle mesh.');
      }
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      try {
        world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES_TWO_SIDED)
          .setCollisionGroups(groups ?? (vehiclesOnly ? 0x0004fffd : 0xffffffff)), body);
        // The terrain owner releases its fixed primitives in the same removal;
        // it does not allocate a separately tracked rigid body per tree.
        for (const { position: { x, y, z }, radius, halfHeight } of cylinders) {
          world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight, radius).setTranslation(x, y, z), body);
        }
        const id = Object.freeze({ id: ++nextId });
        entries.set(id, { body, previous: readPose(body), permanentlyFixed: true });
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
          .setCollisionGroups(0x0002ffff).setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitution(0), body);
        const id = Object.freeze({ id: ++nextId });
        entries.set(id, { body, previous: readPose(body),
          character: { radius: halfExtents.x, halfHeight: halfExtents.y, prone: false } });
        return id;
      } catch (error: unknown) { world.removeRigidBody(body); throw error; }
    },
    createResidentBody(position, radius, halfHeight) {
      assertActive();
      if (![position.x, position.y, position.z, radius, halfHeight].every(Number.isFinite)
        || radius <= 0 || halfHeight <= radius) throw new Error('Invalid resident capsule.');
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(position.x, position.y, position.z));
      try {
        world.createCollider(RAPIER.ColliderDesc.capsule(halfHeight - radius, radius)
          .setCollisionGroups(0x0002ffff).setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
          .setRestitution(0), body);
        const id = Object.freeze({ id: ++nextId });
        entries.set(id, { body, previous: readPose(body), resident: { radius, halfHeight, prone: false } });
        return id;
      } catch (error: unknown) { world.removeRigidBody(body); throw error; }
    },
    moveResidentBody(id, position, prone) {
      const entry = entryFor(id), shape = entry.resident;
      if (!shape) throw new Error('Body is not a resident.');
      if (prone !== shape.prone) {
        const halfHeight = prone ? shape.radius + .08 : shape.halfHeight;
        entry.body.collider(0).setShape(new RAPIER.Capsule(halfHeight - shape.radius, shape.radius));
        // Change shape and height together so recovery never sweeps a tall capsule out of the ground.
        entry.body.setTranslation(position, true);
        shape.prone = prone;
      }
      entry.body.setNextKinematicTranslation(position);
    },
    residentTouchesPlayer(id) {
      const entry = entryFor(id);
      if (!entry.resident) throw new Error('Body is not a resident.');
      for (const other of entries.values()) if (other.character) {
        let touching = false;
        world.contactPair(entry.body.collider(0), other.body.collider(0),
          manifold => { touching ||= manifold.numSolverContacts() > 0; });
        if (touching) return true;
      }
      return false;
    },
    setCharacterVelocity(id, velocity) {
      const entry = entryFor(id);
      if (!entry.character) throw new Error('Body is not a character.');
      if (![velocity.x, velocity.z].every(Number.isFinite)) throw new Error('Invalid character velocity.');
      const current = entry.body.linvel();
      entry.body.setLinvel({ x: velocity.x, y: current.y, z: velocity.z }, true);
    },
    shiftCharacter(id, dy) {
      const entry = entryFor(id);
      if (!entry.character) throw new Error('Body is not a character.');
      if (!Number.isFinite(dy)) throw new Error('Invalid character shift.');
      if (dy === 0) return;
      const { x, y, z } = entry.body.translation();
      entry.body.setTranslation({ x, y: y + dy, z }, true);
      // A curb step up must not keep the fall speed gravity built up
      // while the capsule was unsupported above the sidewalk.
      const velocity = entry.body.linvel();
      if (dy > 0 && velocity.y < 0) entry.body.setLinvel({ ...velocity, y: 0 }, true);
    },
    canCharacterStand(id, away) { return characterStandPose(entryFor(id), away) !== null; },
    setCharacterProne(id, prone, away) {
      const entry = entryFor(id), shape = entry.character;
      if (!shape) throw new Error('Body is not a character.');
      if (prone === shape.prone) return true;
      // Never grow the capsule into a vehicle or obstacle above the player.
      const stand = prone ? null : characterStandPose(entry, away);
      if (!prone && !stand) return false;
      const proneHalfHeight = shape.radius + .08;
      const delta = shape.halfHeight - proneHalfHeight;
      const position = entry.body.translation();
      const next = prone ? { ...position, y: position.y - delta } : stand!;
      // Change shape and height together, keeping the capsule bottom fixed,
      // so going prone never sinks and standing never sweeps from underground.
      entry.body.collider(0).setShape(new RAPIER.Capsule(
        (prone ? proneHalfHeight : shape.halfHeight) - shape.radius, shape.radius));
      entry.body.setTranslation(next, true);
      entry.previous = { ...entry.previous, position: { ...next } };
      shape.prone = prone;
      return true;
    },
    setCharacterSwimming(id, swimming, surfaceY) {
      const entry = entryFor(id);
      if (!entry.character) throw new Error('Body is not a character.');
      if (!Number.isFinite(surfaceY)) throw new Error('Invalid swimming height.');
      entry.body.setGravityScale(swimming ? 0 : 1, true);
      if (swimming) {
        const velocity = entry.body.linvel();
        entry.body.setLinvel({ ...velocity, y: Math.max(-2, Math.min(2,
          (surfaceY - entry.body.translation().y) * 12)) }, true);
      }
    },
    isCharacterClear(position, half, exclude) {
      assertActive();
      if (![position.x,position.y,position.z,half.x,half.y,half.z].every(Number.isFinite)
        || half.x <= 0 || half.y <= half.x || half.x !== half.z) throw new Error('Invalid character clearance.');
      const body = exclude ? entryFor(exclude).body : undefined;
      return !world.intersectionWithShape(position, {x:0,y:0,z:0,w:1},
        new RAPIER.Capsule(half.y - half.x, half.x), undefined, 0x0002ffff, undefined, body);
    },
    removeBody(id) {
      const entry = entryFor(id);
      world.removeRigidBody(entry.body); // Rapier also removes its attached colliders.
      entries.delete(id);
      props.delete(id);
    },
    canReachBody(from, to, target) {
      const expected = entryFor(target).body;
      const direction = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
      const hit = world.castRay(new RAPIER.Ray(from, direction), 1.01, true,
        undefined, undefined, undefined, undefined, collider =>
          ![...entries.values()].some(entry => entry.character && entry.body.handle === collider.parent()?.handle));
      return hit?.collider.parent()?.handle === expected.handle;
    },
    findCharacterStand(position, half, exclude, sweep = true, elevatedSupport) {
      assertActive();
      // The playable island's walkable collision datum is y=0. Do not
      // choose an elevated obstacle, a gap in support, or water instead.
      let support = groundHeightAt(position);
      if (elevatedSupport !== undefined) {
        const ray = new RAPIER.Ray({...position,y:elevatedSupport+.25},{x:0,y:-1,z:0});
        const hit = world.castRay(ray,.43,true,RAPIER.QueryFilterFlags.ONLY_FIXED,0x0002ffff,
          undefined,exclude ? entryFor(exclude).body : undefined);
        support = hit ? elevatedSupport+.25-hit.timeOfImpact : null;
      }
      if (support === null) return null;
      const center = { ...position, y: support + half.y + .035 };
      const capsule = new RAPIER.Capsule(half.y - half.x, half.x);
      if (exclude && sweep) {
        const body = entryFor(exclude).body, from = { ...body.translation(), y: center.y };
        if (world.castShape(from, {x:0,y:0,z:0,w:1},
          {x:center.x-from.x,y:0,z:center.z-from.z}, capsule, .01, 1, true,
          undefined, 0x0002ffff, undefined, body)) return null;
      }
      return world.intersectionWithShape(center, { x: 0, y: 0, z: 0, w: 1 }, capsule,
        undefined, 0x0002ffff, undefined, exclude ? entryFor(exclude).body : undefined) ? null : center;
    },
    getWalkerRoadImpact(id){
      const walker=entryFor(id);
      if(!walker.character)throw new Error('Body is not a character.');
      let speed=0,away={x:0,z:0};
      world.contactPairsWith(walker.body.collider(0),other=>{
        const handle=other.parent()?.handle;
        const driver=[...entries.values()].find(e=>e.body.handle===handle
          && ((e.driving&&e.body.isDynamic())||e.kinematic?.roadImpact));
        if(!driver?.beforeVelocity)return;
        let touching=false;
        world.contactPair(walker.body.collider(0),other,manifold=>{touching ||= manifold.numSolverContacts()>0;});
        if(!touching)return;
        const {x,z}=walker.previous.position,p=driver.previous.position;
        const dx=x-p.x,dz=z-p.z,length=Math.hypot(dx,dz);
        if(length<=.01)return;
        const approach=(driver.beforeVelocity.x*dx+driver.beforeVelocity.z*dz)/length;
        if(approach>speed){speed=approach;away={x:dx/length,z:dz/length};}
      });
      return {speed,away};
    },
    isRoadSpawnClear(position,half,yaw,exclude){
      assertActive();
      return !world.intersectionWithShape(position,yawRotation(yaw),new RAPIER.Cuboid(half.x,half.y,half.z),
        undefined,undefined,undefined,exclude ? entryFor(exclude).body : undefined);
    },
    traceSight(from,to,ignore){
      assertActive();
      const direction={x:to.x-from.x,y:to.y-from.y,z:to.z-from.z};
      if(Math.hypot(direction.x,direction.y,direction.z)<1e-5)return null;
      const ignored=ignore.map(id=>entryFor(id).body.handle);
      const hit=world.castRay(new RAPIER.Ray(from,direction),1,true,undefined,undefined,undefined,undefined,
        collider=>!ignored.includes(collider.parent()?.handle ?? -1));
      if(!hit)return null;
      const t=hit.timeOfImpact;
      return {x:from.x+t*direction.x,y:from.y+t*direction.y,z:from.z+t*direction.z};
    },
    traceCombat(from,to,exclude,knock){
      assertActive();
      const direction={x:to.x-from.x,y:to.y-from.y,z:to.z-from.z};
      if(![from.x,from.y,from.z,direction.x,direction.y,direction.z].every(Number.isFinite)
        || Math.hypot(direction.x,direction.y,direction.z)<1e-5)return null;
      const hit=world.castRay(new RAPIER.Ray(from,direction),1,true,undefined,undefined,undefined,
        exclude ? entryFor(exclude).body : undefined);
      if(!hit)return null;
      const t=hit.timeOfImpact, point={x:from.x+t*direction.x,y:from.y+t*direction.y,z:from.z+t*direction.z};
      let moved=false;
      if(knock){
        const handle=hit.collider.parent()?.handle;
        for(const [id,prop] of props){
          const body=entryFor(id).body;
          if(body.handle!==handle)continue;
          if(!prop.active){prop.active=true;body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);}
          const length=Math.hypot(direction.x,direction.z);
          if(length>0){
            const strength=prop.definition.massKg*.95, center=body.worldCom();
            body.applyImpulseAtPoint({x:direction.x/length*strength,y:0,z:direction.z/length*strength},
              {...center,y:center.y+prop.definition.collider.halfExtents[1]*.5},true);
          }
          moved=true;break;
        }
      }
      const resident = knock ? [...entries].find(([,candidate]) => candidate.resident &&
        candidate.body.handle === hit.collider.parent()?.handle)?.[0] : undefined;
      return {point,prop:moved,...(resident ? { resident } : {})};
    },
    step() {
      assertActive();
      for (const entry of entries.values()) {
        // Terrain and fixed cuboids never change pose. Parkable chassis and
        // impact props can change type, so retain their interpolation history.
        if (entry.permanentlyFixed) continue;
        entry.previous = readPose(entry.body);
        if (entry.driving) entry.beforeVelocity = entry.body.linvel();
        else if (entry.kinematic?.roadImpact) {
          // Kinematic traffic has no linvel: derive the approach
          // velocity from the commanded next position. A displacement
          // beyond plausible cruise speed (city traffic caps at
          // 9 m/s) is a respawn/teleport, never an impact.
          const current = entry.body.translation();
          const next = entry.kinematic.next ?? current;
          const dx = next.x - current.x, dz = next.z - current.z;
          const speed = Math.hypot(dx, dz) / stepSeconds;
          entry.beforeVelocity = speed <= 10
            ? { x: dx / stepSeconds, z: dz / stepSeconds } : { x: 0, z: 0 };
          entry.kinematic.next = null;
        }
      }
      world.step(events);
      events.drainContactForceEvents(event => {
        for (const [id, prop] of props) {
          if (prop.active) continue;
          const body=entryFor(id).body, handle=body.collider(0).handle;
          const other=event.collider1()===handle?event.collider2():event.collider2()===handle?event.collider1():null;
          if (other===null) continue;
          const driver=[...entries.values()].find(e=>e.driving && e.body.isDynamic() && e.body.collider(0).handle===other);
          const impulse=event.totalForceMagnitude()*stepSeconds;
          if (!driver || impulse<prop.definition.activationImpulse) continue;
          prop.active=true;
          body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
          const v=driver.beforeVelocity ?? driver.body.linvel(), length=Math.hypot(v.x,v.z);
          if (length>0) {
            // Bounded arcade transfer prevents very light props launching across the island.
            const strength=Math.min(impulse,prop.definition.massKg*6), p=body.worldCom();
            body.applyImpulseAtPoint({x:v.x/length*strength,y:0,z:v.z/length*strength},
              {...p,y:p.y+prop.definition.collider.halfExtents[1]*.6},true);
          }
        }
      });
      for (const entry of entries.values()) {
        if (!entry.driving || !entry.beforeVelocity) continue;
        const after = entry.body.linvel();
        // All motor/brake commands precede this step. With zero chassis friction,
        // damping and horizontal gravity, only contact response changes planar
        // velocity here. Measure net impulse/mass once, independent of tile faces.
        entry.impactSpeed = Math.hypot(after.x - entry.beforeVelocity.x, after.z - entry.beforeVelocity.z);
        entry.impactBodies = [];
        if (entry.impactSpeed > 1e-4) world.contactPairsWith(entry.body.collider(0), other => {
          let touching = false;
          // Trimesh manifolds can retain contacts without cached solver contacts.
          world.contactPair(entry.body.collider(0), other, manifold => { touching ||= manifold.numContacts() > 0; });
          if (!touching) return;
          const handle = other.parent()?.handle;
          for (const [id, candidate] of entries) if (candidate.body.handle === handle) entry.impactBodies!.push(id);
        });
      }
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
    refreshSceneQueries() {
      assertActive();
      world.propagateModifiedBodyPositionsToColliders();
      const timestep = world.timestep;
      world.timestep = 0;
      // Two zero steps: with dynamic bodies present the first only
      // propagates modified positions, the second rebuilds the BVH
      // (verified against Rapier 0.21; bodies do not move at dt=0).
      try { world.step(events); world.step(events); }
      finally { world.timestep = timestep; }
    },
    getStepCount: () => steps,
    getSnapshot: () => ({ bodies: disposed ? 0 : world.bodies.len(), colliders: disposed ? 0 : world.colliders.len(), characters: disposed ? 0 : [...entries.values()].filter(entry => entry.character).length, steps, disposed }),
    dispose() {
      if (disposed) return;
      disposed = true;
      entries.clear();
      props.clear();
      events.free();
      world.free();
    },
  };
}
