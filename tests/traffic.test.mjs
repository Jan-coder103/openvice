import test from 'node:test';
import assert from 'node:assert/strict';
import {createLaneGraph,sampleLane} from '../src/traffic/lanes.ts';
import {createLocalTraffic} from '../src/traffic/residency.ts';
import {createPhysicsSimulation,initializePhysicsDependency} from '../src/physics/index.ts';
import {createTrafficCandidates,trafficCommand,isTrafficDistant,TRAFFIC_CAP} from '../src/traffic/traffic.ts';

const graph=createLaneGraph();
const dt=1/60;
const player={x:0,z:0};
const view={min:{x:-22,z:-24},max:{x:22,z:24}};
const far={x:380,z:160};
const farView={min:{x:355,z:120},max:{x:405,z:200}};

test('F036 candidate warmup is offscreen and follows useful incoming lanes',()=>{
 const select=createTrafficCandidates(graph.lanes);
 const points=select(player,view,4,()=>true);
 assert.equal(points.length,4);
 for(const p of points){
  assert(p.x<view.min.x-10||p.x>view.max.x+10||p.z<view.min.z-10||p.z>view.max.z+10);
  assert.notEqual(p.lane.kind,'connector');
  assert((player.x-p.x)*p.dx+(player.z-p.z)*p.dz>=8);
 }
 assert.deepEqual(select(player,view,4,()=>false),[]);
 assert(!isTrafficDistant({x:125,z:0},{x:22,z:0},player,view,false));
 assert(!isTrafficDistant({x:35,z:0},{x:35,z:0},player,view,false));
 assert(isTrafficDistant({x:125,z:0},{x:125,z:0},player,view,false));
});

test('F036 lane following brakes for a close obstacle but not adjacent lanes',()=>{
 const lane=graph.lanes.find(l=>l.id==='boulevard:east:0');
 const s=55, pose=sampleLane(lane,s);
 const yaw=Math.atan2(pose.dx,pose.dz);
 const stopped={vx:0,vz:0};
 const blocker={x:pose.x+3*pose.dx,z:pose.z+3*pose.dz,halfWidth:.45,halfLength:.5};
 const adjacent={...blocker,x:blocker.x+3*pose.dz,z:blocker.z-3*pose.dx};
 const nominal=trafficCommand(lane,s,pose,yaw,stopped,[],dt);
 assert(Math.hypot(nominal.vx,nominal.vz)>0);
 assert.deepEqual(trafficCommand(lane,s,pose,yaw,stopped,[adjacent],dt),nominal);
 const brake=trafficCommand(lane,s,pose,yaw,{vx:5,vz:0},[blocker],dt);
 assert.equal(Math.hypot(brake.vx,brake.vz),0);
});

await initializePhysicsDependency();
function run(fps){
 const sim=createPhysicsSimulation(dt);
 const art=new Set();
 const traffic=createLocalTraffic(sim,{
  addVehicle({id}){art.add(id);return {dispose(){assert(art.delete(id));}}},
  moveVehicle(id){assert(art.has(id));}, setVehicleNightState(){},
 });
 let earlier;
 try{
  traffic.update(player,view,0,0,[],()=>false);
  assert.equal(traffic.snapshot().spawned,0);
  assert(traffic.warming().length>0);
  traffic.update(player,view,0,0,[],()=>true);
  assert.equal(traffic.snapshot().spawned,1);
  earlier=traffic.snapshot().live[0];
  let step=0;
  for(let f=0;f<fps*5;f++){
   for(let i=0;i<60/fps;i++){
    traffic.beforeStep([],dt);
    sim.step();
    traffic.afterStep();
    traffic.update(player,view,0,++step*dt,[],()=>true);
   }
   traffic.render(.5);
   assert(art.size<=TRAFFIC_CAP);
  }
  const now=traffic.snapshot();
  assert.equal(now.live.length,TRAFFIC_CAP);
  assert(now.live.find(a=>a.id===earlier.id).progress-earlier.progress>20);
  traffic.update(far,farView,.5,6,[],()=>false);
  assert.equal(traffic.snapshot().live.length,0);
  assert.equal(traffic.snapshot().despawned,TRAFFIC_CAP);
  assert.equal(sim.getSnapshot().bodies,0);
  assert.equal(sim.getSnapshot().colliders,0);
  return now;
 } finally {
  traffic.dispose();
  sim.dispose();
  assert.equal(art.size,0);
 }
}

test('F036 real Rapier traffic keeps fixed-step parity, bounded residency and cleanup',()=>{
 assert(TRAFFIC_CAP>4, 'F069 must allow more traffic than the original cap');
 assert.deepEqual(run(30),run(60));
});
