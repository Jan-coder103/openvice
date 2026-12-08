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

test('fixed-step Rapier car follows the same steering trajectory at 30 and 60 render FPS', async () => {
  const { createFixedStepClock } = await import('../src/core/index.ts');
  const { initialDrivingState, stepDriving } = await import('../src/vehicles/driving.ts');
  await RAPIER.init();
  const snapshots = [];
  for (const fps of [30,60]) {
    const world = new RAPIER.World({x:0,y:-9.81,z:0});
    world.timestep = 1/60;
    try {
      const body = addDrivingBody(world, { position:{x:0,y:1,z:0}, halfExtents:{x:.8,y:.9,z:1.9}, yaw:0, mass:1700 });
      let motor = initialDrivingState(0), steps = 0;
      const clock = createFixedStepClock(() => {
        const v = body.linvel(), rotation = body.rotation(), angular = body.angvel();
        motor = stepDriving({ ...motor, vx:v.x, vz:v.z, yaw:2*Math.atan2(rotation.y,rotation.w), yawRate:angular.y },
          { throttle:1, brake:0, steer: steps > 38 ? .6 : 0 }, 1/60);
        commandDrivingBody(body,motor);
        world.step();
        steps++;
        return true;
      });
      for (let frame=0;frame<=fps*2;frame++) clock.advance(frame*1000/fps);
      assert.equal(steps,120);
      snapshots.push([body.translation(), body.rotation()]);
    } finally { world.free(); }
  }
  assert(snapshots[0][0].x > 1);
  assert.deepEqual(snapshots[0], snapshots[1]);
});
