import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { initialDrivingState, stepDriving } from '../src/vehicles/driving.ts';
import { stepBoating } from '../src/vehicles/boating.ts';
import { addDrivingBody, commandDrivingBody } from '../src/physics/vehicle.ts';
import { createFixedStepClock } from '../src/core/index.ts';
import { BOAT_BERTH, BOAT_BOARDING, BOAT_HALF, BOAT_PLACEMENT, FISHING_BOAT, WATER_LIMITS, canDockBoat } from '../src/world/boating.ts';
import { ISLAND_BOUNDS, buildIslandMesh, surfaceAt } from '../src/world/island.ts';

const idle = { throttle: 0, brake: 0, steer: 0 };
const stopped = { vx: 0, vz: 0, yawRate: 0 };

test('boat coasts longer than a car, drifts, turns under flow and reverses with thrust', () => {
  let boat = { ...initialDrivingState(0), vx: 3, vz: 6 }, car = { ...boat };
  for (let i=0;i<120;i++) { boat = stepBoating(boat,idle,1/60); car = stepDriving(car,idle,1/60); }
  assert(boat.vx > 1.2 && boat.vz > 4);
  assert(Math.hypot(boat.vx,boat.vz) > Math.hypot(car.vx,car.vz));
  let turning = { ...initialDrivingState(0), vz: 6 };
  for (let i=0;i<60;i++) turning = stepBoating(turning,{...idle,steer:1},1/60);
  assert(turning.yaw > .3 && turning.yawRate > .4);
  // Momentum lags the hull's heading instead of snapping to it.
  assert(Math.abs(Math.atan2(turning.vx,turning.vz) - turning.yaw) > .25);
  let reverse = initialDrivingState(0);
  for (let i=0;i<120;i++) reverse = stepBoating(reverse,{...idle,brake:1,steer:1},1/60);
  assert(reverse.vz < -1 && reverse.yawRate < 0);
  const atRest = stepBoating(initialDrivingState(0), {...idle,steer:1},1/60);
  assert.equal(atRest.yawRate,0);
  assert.equal(stepBoating(boat,idle,NaN),boat);
});

test('registered berth is water, boarding is supported deck, and docking rejects unsafe poses', () => {
  assert.equal(surfaceAt(BOAT_BERTH),'water');
  assert.equal(surfaceAt(BOAT_BOARDING),'wood');
  assert.equal(canDockBoat(BOAT_BERTH,Math.PI,stopped),true);
  assert.equal(canDockBoat(BOAT_BERTH,0,stopped),true);
  assert.equal(canDockBoat(BOAT_BERTH,Math.PI/2,stopped),false);
  assert.equal(canDockBoat({...BOAT_BERTH,z:BOAT_BERTH.z-2},Math.PI,stopped),false);
  assert.equal(canDockBoat(BOAT_BERTH,Math.PI,{...stopped,vz:1}),false);
  assert.equal(canDockBoat(BOAT_BERTH,Math.PI,{...stopped,yawRate:.3}),false);
  assert.equal(canDockBoat({...BOAT_BERTH,x:NaN},Math.PI,stopped),false);
});

test('boat Rapier hull floats, collides with real dock and shoreline, and bounds the water', async () => {
  await RAPIER.init();
  const world = new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=1/60;
  try {
    const mesh = buildIslandMesh({min:{x:280,z:-268},max:{x:340,z:-205}});
    world.createCollider(RAPIER.ColliderDesc.trimesh(mesh.collider.vertices,mesh.collider.indices));
    const body = addDrivingBody(world, {position:{...BOAT_BERTH,y:BOAT_BERTH.y+BOAT_HALF.y},
      halfExtents:BOAT_HALF,yaw:Math.PI,mass:1100});
    for(let i=0;i<90;i++) { commandDrivingBody(body,{vx:5,vz:0,yawRate:0}); world.step(); }
    assert(body.translation().x < 306.4, 'dock rail blocks boat');
    assert(Math.abs(body.translation().y - (BOAT_BERTH.y+BOAT_HALF.y)) < 1e-6);
    body.setTranslation({...BOAT_BERTH,x:302,y:BOAT_BERTH.y+BOAT_HALF.y,z:-232},true);
    for(let i=0;i<180;i++) { commandDrivingBody(body,{vx:0,vz:8,yawRate:0}); world.step(); }
    assert(body.translation().z < -220,'quay blocks land entry');
    for(const limit of WATER_LIMITS) {
      const p=limit.position, h=limit.halfExtents;
      const wall=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x,p.y,p.z));
      world.createCollider(RAPIER.ColliderDesc.cuboid(h.x,h.y,h.z),wall);
    }
    // Exercise the new northwest and northeast corners, not the retired
    // old-island bounds. The east wall and north wall must meet without gaps.
    for(const x of [ISLAND_BOUNDS.min.x+4,ISLAND_BOUNDS.max.x-4]) {
      body.setTranslation({x,y:BOAT_BERTH.y+BOAT_HALF.y,z:ISLAND_BOUNDS.min.z+17},true);
      for(let i=0;i<160;i++) { commandDrivingBody(body,{vx:0,vz:-10,yawRate:0}); world.step(); }
      assert(body.translation().z > ISLAND_BOUNDS.min.z+2.2,'expanded water boundary blocks escape');
      assert(body.translation().z < ISLAND_BOUNDS.min.z+5,'hull reached the expanded boundary');
    }
  } finally { world.free(); }
});

test('Rapier boat motion and turning match at 30 and 60 render FPS', async () => {
  await RAPIER.init();
  const snapshots=[];
  for(const fps of [30,60]) {
    const world=new RAPIER.World({x:0,y:-9.81,z:0}); world.timestep=1/60;
    try {
      const body=addDrivingBody(world,{position:{x:0,y:.14,z:0},halfExtents:BOAT_HALF,yaw:0,mass:1100});
      let motor=initialDrivingState(0),steps=0;
      const clock=createFixedStepClock(()=> {
        const v=body.linvel(),r=body.rotation();
        motor=stepBoating({...motor,vx:v.x,vz:v.z,yawRate:body.angvel().y,yaw:2*Math.atan2(r.y,r.w)},
          {...idle,throttle:steps<120?1:0,steer:steps>60?.6:0},1/60);
        commandDrivingBody(body,motor); world.step(); steps++; return true;
      });
      for(let f=0;f<=fps*4;f++) clock.advance(f*1000/fps);
      assert.equal(steps,240);
      snapshots.push([body.translation(),body.rotation(),body.linvel()]);
    } finally {world.free();}
  }
  assert(snapshots[0][0].x>.2);
  assert.deepEqual(snapshots[0],snapshots[1]);
});

test('boat model retains reviewed bytes and matches authored dimensions', async () => {
  const { readFile } = await import('node:fs/promises');
  const { createAssetRegistry } = await import('../src/assets/index.ts');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { Box3, Vector3 } = await import('three');
  const registry=createAssetRegistry(JSON.parse(await readFile('public/models/manifest.json')));
  const record=registry.getModel(FISHING_BOAT.model);
  assert.equal(record.category,'vehicles/water');
  assert.equal(record.redistribution.status,'approved');
  const bytes=await readFile(`public/${record.path}`);
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const dimensions=new Box3().setFromObject(scene).getSize(new Vector3()).toArray();
  dimensions.forEach((value,i)=>assert(Math.abs(value-FISHING_BOAT.size[i])<.00002));
  scene.traverse(mesh=>{if(mesh.isMesh){mesh.geometry.dispose();mesh.material.dispose();}});
  assert.equal(BOAT_PLACEMENT.model,FISHING_BOAT.model);
});

test('F115 jet ski profile is faster and keener than the fishing boat', async () => {
  const { JET_SKI_TUNING } = await import('../src/vehicles/boating.ts');
  const run = tuning => {
    let craft = initialDrivingState(0);
    for (let i = 0; i < 600; i++) craft = stepBoating(craft, { throttle: 1, brake: 0, steer: 0 }, 1 / 60, tuning);
    return craft.vz;
  };
  const boatSpeed = run(undefined), jetSpeed = run(JET_SKI_TUNING);
  assert(jetSpeed > boatSpeed * 1.5, `jet ${jetSpeed} vs boat ${boatSpeed}`);
  assert(jetSpeed < JET_SKI_TUNING.topSpeed);
  let turning = { ...initialDrivingState(0), vz: 8 };
  for (let i = 0; i < 60; i++) turning = stepBoating(turning, { throttle: 1, brake: 0, steer: 1 }, 1 / 60, JET_SKI_TUNING);
  assert(turning.yawRate > .8, `yawRate ${turning.yawRate}`);
  let reverse = initialDrivingState(0);
  for (let i = 0; i < 300; i++) reverse = stepBoating(reverse, { throttle: 0, brake: 1, steer: 0 }, 1 / 60, JET_SKI_TUNING);
  assert(reverse.vz > -JET_SKI_TUNING.reverseSpeed && reverse.vz < -1);
});

test('F115 jet ski berth is water beside the charter finger, boarding on deck', async () => {
  const { JET_SKI_SITE, CHARTER_BOAT } = await import('../src/world/boating.ts');
  assert.equal(surfaceAt(JET_SKI_SITE.berth), 'water');
  assert.equal(surfaceAt(JET_SKI_SITE.boarding), 'wood');
  assert.equal(canDockBoat(JET_SKI_SITE.berth, Math.PI, stopped, JET_SKI_SITE.berth), true);
  // Hulls must not overlap the charter boat at rest.
  const gap = (CHARTER_BOAT.berth.z - CHARTER_BOAT.half.z) - (JET_SKI_SITE.berth.z + JET_SKI_SITE.half.z);
  assert(gap > 0, `gap ${gap}`);
  assert.equal(JET_SKI_SITE.definition.model, 'codex-jet-ski');
});
