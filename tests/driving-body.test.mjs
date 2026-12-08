import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { addDrivingBody, commandDrivingBody } from '../src/physics/vehicle.ts';

test('driving chassis uses Rapier contacts, stays upright and preserves mass', async () => {
  await RAPIER.init();
  const world = new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep = 1/60;
  try {
    const wall = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1.3,5));
    world.createCollider(RAPIER.ColliderDesc.cuboid(5,1.3,.12),wall);
    const chassis = addDrivingBody(world, { position:{x:0,y:1,z:0},
      halfExtents:{x:.8,y:.9,z:1.9}, yaw:0, mass:1700 });
    for (let i=0;i<60;i++) {
      commandDrivingBody(chassis,{vx:0,vz:32,yawRate:0});
      world.step();
    }
    const position = chassis.translation();
    assert(position.z > 2.4 && position.z < 3.04);
    assert.equal(position.y,1);
    assert(Math.abs(chassis.linvel().z) < 1);
    assert(Math.abs(chassis.mass()-1700)<.01);
  } finally { world.free(); }
});
