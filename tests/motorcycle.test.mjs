import test from 'node:test';
import assert from 'node:assert/strict';
import { initialDrivingState, stepDriving } from '../src/vehicles/driving.ts';
import { stepMotorcycle, motorcycleLean } from '../src/vehicles/motorcycle.ts';
import { createParkingPlan, SPORT_BIKE } from '../src/world/parking.ts';
import { createFixedStepClock } from '../src/core/index.ts';
import { addDrivingBody, commandDrivingBody } from '../src/physics/vehicle.ts';
import RAPIER from '@dimforge/rapier3d-compat';
const dt=1/60;
const input=(throttle=0,brake=0,steer=0)=>({throttle,brake,steer});
function run(state,controls,steps,traction,power=1){
  for(let i=0;i<steps;i++)state=stepMotorcycle(state,controls,dt,traction,undefined,power);
  return state;
}

test('F043 bike accelerates distinctly, coasts, brakes before reverse and retains disabled braking',()=>{
  const start=initialDrivingState(0), fast=run(start,input(1),120);
  let car=start;
  for(let i=0;i<120;i++)car=stepDriving(car,input(1),dt);
  assert(fast.vz>car.vz+2);
  const coast=run(fast,input(),60);
  assert(coast.vz>fast.vz*.65 && coast.vz<fast.vz);
  assert(run(fast,input(0,1),30).vz>0);
  const reverse=run(fast,input(0,1),300);
  assert(reverse.vz< -1 && reverse.vz>=-3);
  assert(run(reverse,input(1),120).vz>0);
  assert.equal(run(start,input(1),120,undefined,0).vz,0);
  assert(Math.abs(run(fast,input(0,1),120,undefined,0).vz)<.01);
  const dirt=run(start,input(1),120,{longitudinal:.5,lateral:.5});
  assert(dirt.vz<fast.vz*.7);
});

test('F043 steering is speed limited, banks both ways and stays upright at rest',()=>{
  const at=speed=>run({...initialDrivingState(0),vz:speed},input(0,0,1),20);
  const slow=at(8), fast=at(28);
  assert(slow.yawRate>fast.yawRate*1.5);
  assert(slow.yawRate>0);
  assert(Math.abs(fast.yawRate)<.4);
  assert.equal(motorcycleLean({vx:0,vz:0,yawRate:2},0),0);
  assert(motorcycleLean({vx:0,vz:8,yawRate:1},0)<-.3);
  assert(motorcycleLean({vx:0,vz:8,yawRate:-1},0)>.3);
  assert.equal(stepMotorcycle(slow,input(1),NaN),slow);
  assert.equal(stepMotorcycle(slow,input(1),0),slow);
  assert(Math.hypot(...Object.values(run(initialDrivingState(0),input(1),1)).slice(0,2))<.2);
});

test('F043 bike appends a single-seat bay without changing the existing car sites',async()=>{
  const {createHash}=await import('node:crypto');
  const plan=createParkingPlan('island-v1'), bike=plan.sites.find(s=>s.id==='parked:11');
  assert(bike);
  // Fingerprint of all nine pre-F043 sites, including their tile and clearance data.
  // F117: the hospital forecourt took the parked:7/parked:8 verges, so both
  // bays moved to the next clear verges and the fingerprint changed with them.
  assert.equal(createHash('sha256').update(JSON.stringify(plan.sites.filter(s=>s.id!=='parked:11'))).digest('hex'),
    '9a9d819206c5c1b6add50b6510c2e8f5e0417a22f952776dd80fe95111fa87d3');
  assert.equal(bike.definition,SPORT_BIKE);
  assert.equal(bike.scale,1);
  assert.deepEqual(SPORT_BIKE.seats,[{id:'driver',role:'driver'}]);
});

test('F043 Rapier bike steering matches at 30/60 FPS and a thin wall stops the narrow chassis',async()=>{
  await RAPIER.init();
  const snapshots=[];
  for(const fps of [30,60]){
    const world=new RAPIER.World({x:0,y:-9.81,z:0});world.timestep=dt;
    try {
      const body=addDrivingBody(world,{position:{x:0,y:.72,z:0},halfExtents:{x:.485,y:.69,z:1.05},yaw:0,mass:260});
      let motor=initialDrivingState(0),steps=0;
      const clock=createFixedStepClock(()=>{
        const v=body.linvel(),q=body.rotation();
        motor=stepMotorcycle({...motor,vx:v.x,vz:v.z,yaw:2*Math.atan2(q.y,q.w),yawRate:body.angvel().y},input(1,0,steps>40?.5:0),dt);
        commandDrivingBody(body,motor);world.step();steps++;return true;
      });
      for(let f=0;f<=fps*2;f++)clock.advance(f*1000/fps);
      assert.equal(steps,120);assert(body.translation().x>1);
      snapshots.push([body.translation(),body.rotation()]);
      assert(Math.abs(body.mass()-260)<.01);
      const wall=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1,6));
      world.createCollider(RAPIER.ColliderDesc.cuboid(5,1,.04),wall);
      body.setTranslation({x:0,y:.72,z:0},true);body.setRotation({x:0,y:0,z:0,w:1},true);
      for(let i=0;i<60;i++){commandDrivingBody(body,{vx:0,vz:32,yawRate:0});world.step();}
      assert(body.translation().z<4.96 && body.translation().z>4.7);
      assert.equal(body.rotation().x,0);assert.equal(body.rotation().z,0);
    } finally {world.free();}
  }
  assert.deepEqual(snapshots[0],snapshots[1]);
});

test('F043 real rider bends knees, banks without overlay drift, and restores walking',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {setTimeout}=await import('node:timers/promises');
  const {Group}=await import('three/webgpu');
  const {createResidentLayer}=await import('../src/rendering/residents.ts');
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async id=>new Response(await readFile(new URL(`../public/models/characters/${id}.glb`,import.meta.url)));
  const scene=new Group(),layer=createResidentLayer(scene,{getModelUrl: id=>id});
  try {
    const rider=layer.add('player',true),npc=layer.add('npc');
    for(let i=0;i<200 && (rider.state()==='loading' || npc.state()==='loading');i++)await setTimeout(5);
    assert.equal(rider.state(),'ready');
    assert.equal(npc.state(),'ready');
    const pose={x:0,z:0,yaw:.5,motion:'idle',seconds:0};
    rider.move(pose);npc.move(pose);
    const [root,other]=scene.children,knee=root.getObjectByName('LeftLeg');
    const rest=knee.quaternion.clone(),npcRest=other.getObjectByName('LeftLeg').quaternion.clone();
    const riding={...pose,footY:-.2,riding:{lean:-.3}};
    rider.move(riding);const bent=knee.quaternion.clone();
    assert(rest.angleTo(bent)>1);assert.equal(root.rotation.z,-.3);
    for(let i=0;i<10;i++)rider.move(riding);
    assert(bent.angleTo(knee.quaternion)<1e-6);
    assert(npcRest.angleTo(other.getObjectByName('LeftLeg').quaternion)<1e-6);
    rider.move(pose);assert(rest.angleTo(knee.quaternion)<1e-6);assert.equal(root.rotation.z,0);
  } finally {layer.dispose();globalThis.fetch=originalFetch;}
  assert.equal(scene.children.length,0);
});
