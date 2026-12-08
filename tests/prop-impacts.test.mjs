import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createAssetRegistry} from '../src/assets/index.ts';
import {createPropRegistry} from '../src/props/index.ts';
import {createPhysicsSimulation,initializePhysicsDependency} from '../src/physics/index.ts';
import {canEvictProp,createPropSites,isPropInView,wantsProp} from '../src/world/props.ts';
const registry=createPropRegistry(createAssetRegistry(JSON.parse(await readFile('public/models/manifest.json'))));
await initializePhysicsDependency();
function impact(id,speed,fps=60) {
 const sim=createPhysicsSimulation(1/60);
 try {
  sim.createCuboid({kind:'fixed',position:{x:0,y:-.5,z:0},halfExtents:{x:50,y:.5,z:50}});
  const prop=sim.createImpactProp(registry.get(id),{x:0,y:.03,z:0},0);
  const car=sim.createDrivingBody({position:{x:0,y:.7,z:-5},halfExtents:{x:.8,y:.7,z:1.6},yaw:0,mass:1700});
  for(let f=0;f<fps*3;f++) for(let i=0;i<60/fps;i++) {sim.setDrivingVelocity(car,{vx:0,vz:speed,yawRate:0});sim.step();}
  return {active:sim.isPropActive(prop),pose:sim.getPose(prop)};
 } finally {sim.dispose(); assert.equal(sim.getSnapshot().bodies,0);}
}
test('vehicle contacts activate and topple lights and fences and push bins',()=>{
 for(const id of ['street-light','rail-fence','wheelie-bin']) {
  const result=impact(id,8);assert(result.active,id);
  assert(Math.abs(result.pose.position.z)>.1 || Math.abs(result.pose.rotation.x)>.05,id);
  if(id!=='wheelie-bin') assert(Math.abs(result.pose.rotation.x)+Math.abs(result.pose.rotation.z)>.1,id);
 }
});
test('subthreshold pressure stays fixed and 30/60 render batching agrees',()=>{
 assert.equal(impact('street-light',.05).active,false);
 assert.deepEqual(impact('wheelie-bin',8,30),impact('wheelie-bin',8,60));
});
test('prop sites have stable identities and valid island clearances',()=>{
 const a=createPropSites('island-v1',registry.get);assert.equal(a.length,3);
 assert.deepEqual(a,createPropSites('island-v1',registry.get));
});

test('prop residency has distance and view hysteresis and protects displaced art', () => {
 const p=x=>({x,z:0});
 const bounds=x=>({min:{x,z:-10},max:{x:x+10,z:10}});
 assert(wantsProp(p(60),p(0),bounds(90)));
 assert(!wantsProp(p(61),p(0),bounds(90)));
 assert(wantsProp(p(100),p(0),bounds(20)));
 assert(isPropInView(p(0),bounds(12)));
 assert(!isPropInView(p(0),bounds(13)));
 assert(!canEvictProp(p(76),p(0),p(0),p(0),bounds(90)));
 assert(!canEvictProp(p(100),p(0),p(0),p(0),bounds(26)));
 assert(!canEvictProp(p(100),p(0),p(80),p(0),bounds(100)));
 assert(!canEvictProp(p(100),p(0),p(0),p(75),bounds(100)));
 assert(canEvictProp(p(100),p(0),p(-10),p(-8),bounds(100)));
});

test('removed prop releases its collider and a new body starts at the same fixed pose',()=>{
 const sim=createPhysicsSimulation(1/60);
 try {
  const definition=registry.get('wheelie-bin'), position={x:1,y:.03,z:4};
  const first=sim.createImpactProp(definition,position,.25), original=sim.getPose(first);
  sim.removeBody(first);
  assert.equal(sim.getSnapshot().bodies,0);
  assert.equal(sim.getSnapshot().colliders,0);
  const next=sim.createImpactProp(definition,position,.25);
  assert.notEqual(first,next);
  assert.equal(sim.isPropActive(next),false);
  assert.deepEqual(sim.getPose(next),original);
 } finally {sim.dispose();}
});
