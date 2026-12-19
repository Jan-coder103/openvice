import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHYSICS_STEP_SECONDS } from '../src/core/index.ts';
import { surfaceAt, DISTRICT_BUILDINGS } from '../src/world/island.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';
import { WILDLIFE, WILDLIFE_START, createWildlife, sampleWildlife } from '../src/wildlife/index.ts';

const near = {min:{x:264,z:0},max:{x:307,z:45}};
const far = {min:{x:30,z:30},max:{x:66,z:65}};
const farPlayer = {x:52,z:52};
const overlap = (a,b) => a.min.x<b.max.x && a.max.x>b.min.x && a.min.z<b.max.z && a.max.z>b.min.z;

test('F047 both bounded patrols stay on dry authored ground away from planting and buildings',()=>{
  const plants = createVegetationPlanner('island-v1')({min:{x:260,z:-5},max:{x:315,z:50}});
  for (const site of WILDLIFE.filter(site=>!('path' in site))) for(let t=0;t<45;t+=.1) {
    const p = sampleWildlife(site,t);
    const r = site.radius;
    const bounds = {min:{x:p.x-r,z:p.z-r},max:{x:p.x+r,z:p.z+r}};
    assert.equal(surfaceAt(p),site.id==='crocodile'?'grass':'sand');
    for (const dx of [-r,0,r]) for (const dz of [-r,0,r])
      assert.ok(['sand','grass'].includes(surfaceAt({x:p.x+dx,z:p.z+dz})));
    assert.ok(!DISTRICT_BUILDINGS.some(b=>overlap(b.bounds,bounds)));
    assert.ok(!plants.some(plant=>overlap(plant.clearance,bounds)));
  }
});

test('F047 crab translates sideways and crocodile rests before changing course',()=>{
  const [crab,crocodile] = WILDLIFE;
  const a=sampleWildlife(crab,1),b=sampleWildlife(crab,2);
  const delta = Math.atan2(b.x-a.x,b.z-a.z);
  assert.ok(Math.abs(Math.cos(delta-a.yaw)) < .01);
  const states = Array.from({length:300},(_,i)=>sampleWildlife(crocodile,i*.1));
  assert.ok(states.some(p=>!p.moving));
  assert.equal(sampleWildlife(crocodile,0).x,crocodile.a);
  assert.ok(states.some((b,i)=>i>0 && b.moving && b.x<states[i-1].x));
});

test('F047 residency gates motion, never exceeds two animals and cleans up after eviction or stop',()=>{
  let released=0; const visuals = new Map();
  const fleet = createWildlife(site=>({move:p=>visuals.set(site.id,p),dispose(){visuals.delete(site.id);released++;}}));
  fleet.update(WILDLIFE_START,near,()=>false);
  assert.equal(fleet.snapshot().live.length,0);
  fleet.update(WILDLIFE_START,near,()=>true);
  fleet.update(WILDLIFE_START,near,()=>true);
  assert.equal(fleet.snapshot().live.length,4);
  const homes = fleet.snapshot().live;
  fleet.step(PHYSICS_STEP_SECONDS,()=>false);
  assert.equal(fleet.snapshot().live[0].x,homes[0].x);
  assert.equal(fleet.snapshot().live[0].moving,false);
  for(let i=0;i<60;i++) fleet.step(PHYSICS_STEP_SECONDS,()=>true);
  fleet.render(.5);
  assert.ok(visuals.get('shore-crab').x>homes[0].x);
  fleet.update(farPlayer,near,()=>true);
  assert.equal(released,0);
  fleet.update(farPlayer,far,()=>true);
  assert.equal(released,4);
  assert.equal(visuals.size,0);
  fleet.update(WILDLIFE_START,near,()=>true);
  assert.equal(fleet.snapshot().live[0].x,homes[0].x);
  fleet.dispose();
  fleet.dispose();
  assert.equal(released,8);
  assert.equal(fleet.snapshot().live.length,0);
});

test('D-138 cats roam, rats stay downtown, stingray is rare, crow perches on lamps',()=>{
  const byId = id => WILDLIFE.find(site=>site.id===id);
  for (const id of ['cat-arch','cat-harbor']) {
    const site = byId(id);
    const states = Array.from({length:600},(_,i)=>sampleWildlife(site,i*.1));
    assert.ok(states.some(p=>p.moving) && states.some(p=>!p.moving), id);
    assert.ok(states.every(p=>['asphalt','concrete','grass'].includes(surfaceAt(p))), id);
  }
  for (const id of ['rat-square','rat-park']) {
    const site = byId(id);
    for (let t=0;t<60;t+=.25) {
      const p = sampleWildlife(site,t);
      assert.ok(p.x>1056 && p.x<1312 && p.z>-329 && p.z<-39, `${id} downtown`);
    }
  }
  const ray = byId('stingray');
  assert.ok(sampleWildlife(ray,5).y<0 && sampleWildlife(ray,5).moving);
  assert.equal(surfaceAt(sampleWildlife(ray,5)),'water');
  assert.equal(sampleWildlife(ray,100).y,-4);
  const crow = byId('crow');
  const states = Array.from({length:400},(_,i)=>sampleWildlife(crow,i*.1));
  assert.ok(states.some(p=>p.moving && p.y>8));
  assert.ok(states.some(p=>!p.moving && Math.abs(p.y-6.1)<.01));
});

test('D-138 workshop mechanic walks the forecourt and pauses',()=>{
  const mechanic = WILDLIFE.find(site=>site.id==='workshop-mechanic');
  const states = Array.from({length:400},(_,i)=>sampleWildlife(mechanic,i*.1));
  assert.ok(states.some(p=>p.moving) && states.some(p=>!p.moving));
  assert.ok(states.every(p=>Math.hypot(p.x-227,p.z-12)<6));
});

test('rat preparation starts once before any wildlife admission and does not request terrain', async () => {
  const calls = [], attached = [];
  const prepared = Promise.resolve();
  const fleet = createWildlife(site=>{
    attached.push(site.id);
    return {move(){},dispose(){}};
  }, site => { calls.push(site.model); return prepared; });
  assert.equal(fleet.prepareNearby(WILDLIFE_START),undefined);
  assert.deepEqual(calls,[]);
  // Within 90 m of a Downtown rat but beyond the 50 m admission radius.
  const approach = {x:1105,z:-132};
  const bounds = {min:{x:1090,z:-148},max:{x:1120,z:-116}};
  fleet.update(approach,bounds,()=>false);
  assert.deepEqual(calls,['rat-base']);
  assert.equal(fleet.prepareNearby({x:1184,z:-90}),prepared);
  assert.deepEqual(attached,[]);
  await prepared;
  fleet.dispose();
});
