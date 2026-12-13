import RAPIER from '@dimforge/rapier3d-compat';

type Vector = { readonly x: number; readonly y: number; readonly z: number };
export interface DrivingBodyOptions {
  readonly position: Vector;
  readonly halfExtents: Vector;
  readonly yaw: number;
  readonly mass: number;
  readonly collisionGroups?: number;
}
export interface DrivingVelocity {
  readonly vx: number;
  readonly vz: number;
  readonly yawRate: number;
}

/** Rapier owns contacts and CCD. Vehicle policies own propulsion and medium resistance. */
export function addDrivingBody(world: RAPIER.World, { position, halfExtents, yaw, mass, collisionGroups }: DrivingBodyOptions): RAPIER.RigidBody {
  if (![position.x, position.y, position.z, yaw].every(Number.isFinite)
    || ![halfExtents.x, halfExtents.y, halfExtents.z, mass].every(n => Number.isFinite(n) && n > 0)) {
    throw new Error('Invalid driving body.');
  }
  // Ground-plane travel and yaw; collision shape is independent of visual wear.
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
    .enabledTranslations(true, false, true).enabledRotations(false, true, false)
    .setCcdEnabled(true).setCanSleep(false).setTranslation(position.x, position.y, position.z)
    .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }));
  try {
    const collider = RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z)
      .setMass(mass).setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitution(0);
    if (collisionGroups !== undefined) collider.setCollisionGroups(collisionGroups);
    world.createCollider(collider, body);
    return body;
  } catch (error) {
    world.removeRigidBody(body);
    throw error;
  }
}

export function commandDrivingBody(body: RAPIER.RigidBody, velocity: DrivingVelocity): void {
  if (![velocity.vx, velocity.vz, velocity.yawRate].every(Number.isFinite)) throw new Error('Invalid driving velocity.');
  body.setLinvel({ x: velocity.vx, y: 0, z: velocity.vz }, true);
  body.setAngvel({ x: 0, y: velocity.yawRate, z: 0 }, true);
}
