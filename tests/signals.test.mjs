import test from 'node:test';
import assert from 'node:assert/strict';
import { createSignalControl, createSignalHeads, signalMovement, signalIsRelevant, SIGNAL_JUNCTIONS } from '../src/traffic/signals.ts';
import { createJunctionControl, createJunctionPlans } from '../src/traffic/junctions.ts';
import { createLaneGraph, sampleLane } from '../src/traffic/lanes.ts';
import { surfaceAt, isVegetationFootprintClear } from '../src/world/island.ts';
import { createLocalTraffic, getSignalInspection } from '../src/traffic/residency.ts';
import { initializePhysicsDependency, createPhysicsSimulation } from '../src/physics/index.ts';
const dt=1/60,id=SIGNAL_JUNCTIONS[1];
const tick=(c,seconds,occupied=new Set())=>{for(let i=0;i<seconds*60;i++)c.step(dt,occupied);};

test('F068 phases never permit conflicting greens, include amber/all-red, and repeat deterministically',()=>{
 const c=createSignalControl([id]);
 assert.equal(c.color(id,'main'),'red');assert.equal(c.color(id,'side'),'green');
 const seen=new Set();
 for(let i=0;i<60*78;i++){
  const main=c.color(id,'main'),side=c.color(id,'side');seen.add(`${main}/${side}`);
  assert(!(main==='green'&&side==='green'));
  if(main!=='red')assert.equal(side,'red');if(side!=='red')assert.equal(main,'red');
  c.step(dt,new Set());
 }
 assert.deepEqual(seen,new Set(['red/green','red/amber','red/red','green/red','amber/red']));
 assert.equal(c.snapshot()[0].phase,0);assert(c.snapshot()[0].elapsed<1e-8);
 assert.equal(c.allows('uncontrolled','main'),true);
 assert.throws(()=>c.step(NaN,new Set()));
});

test('F068 all-red cannot release a conflicting phase until a committed reservation clears',()=>{
 const c=createSignalControl([id]);tick(c,10);assert.equal(c.snapshot()[0].phase,2);
 tick(c,30,new Set([id]));
 assert.equal(c.color(id,'main'),'red');assert.equal(c.color(id,'side'),'red');
 c.step(dt,new Set());assert.equal(c.color(id,'main'),'green');
});

test('F068 red revokes an unentered grant, committed cars keep it, and blocked green exits wait',()=>{
 let green=true;
 const c=createJunctionControl(a=>a.gate.id!=='lit'||green);
 const gate={id:'lit',enter:20,exit:38,priority:2};
 const a={actor:'car',serial:1,gate,progress:15,exitOpen:true,commitDistance:3.4};
 const active=new Map([['car',15]]);
 c.step([a],active,dt);assert(c.owns('car','lit'));
 green=false;c.step([],active,dt);assert(!c.owns('car','lit'));
 c.step([a],active,dt);assert(!c.owns('car','lit'));
 green=true;c.step([{...a,exitOpen:false}],active,dt);assert(!c.owns('car','lit'));
 c.step([a],active,dt);active.set('car',16.7);green=false;
 c.step([],active,dt);assert(c.owns('car','lit'));
 active.set('car',41.1);c.step([],active,dt);assert(!c.owns('car','lit'));
 const other={...a,gate:{...gate,id:'unlit'}};c.step([other],active,dt);assert(c.owns('car','unlit'));
});

test('F068 eight heads stand off roads, cover all approaches and match real AI stop lines',()=>{
 const graph=createLaneGraph(),plans=createJunctionPlans(graph),heads=createSignalHeads(graph,plans).filter(h=>h.junction.startsWith('crossing:'));
 assert.equal(heads.length,8);assert.equal(new Set(heads.map(h=>h.id)).size,8);
 for(const h of heads){
  assert.equal(surfaceAt(h),'grass');
  assert(isVegetationFootprintClear({min:{x:h.x-.35,z:h.z-.35},max:{x:h.x+.35,z:h.z+.35}}));
  for(const stop of h.stops)assert.equal(surfaceAt(stop),'asphalt');
 }
 for(const p of plans.values())for(const gate of p.gates)if(heads.some(h=>h.junction===gate.id)){
  const point=sampleLane(p.lane,gate.enter-.5);
  const matches=heads.filter(h=>h.junction===gate.id&&h.movement===signalMovement(point.dx,point.dz));
  assert(matches.some(h=>h.stops.some(s=>Math.hypot(s.x-point.x,s.z-point.z)<.2)),p.lane.id);
 }
 const h=heads[0],far={x:10000,z:10000},view={min:{x:9999,z:9999},max:{x:10001,z:10001}};
 assert.equal(signalIsRelevant(h,far,view),false);assert.equal(signalIsRelevant(h,h,view),true);
});

await initializePhysicsDependency();
function simulate(fps){
 const physics=createPhysicsSimulation(dt),art=new Set(),fixture=getSignalInspection();
 const traffic=createLocalTraffic(physics,{addVehicle(p){art.add(p.id);return{dispose(){art.delete(p.id);}}},moveVehicle(){}, setVehicleNightState(){}},
  true,'off',false,true,true);
 const view={min:{x:260,z:-165},max:{x:340,z:-75}};
 const checkpoints=[];
 try{
  traffic.update(fixture.player,view,0,0,[],()=>true);
  assert.equal(traffic.snapshot().spawned,3);
  for(let f=0;f<fps*22;f++){
   for(let i=0;i<60/fps;i++){traffic.beforeStep([],dt);physics.step();traffic.afterStep();}
   if(f==fps*5-1||f==fps*22-1)checkpoints.push(traffic.snapshot());
  }
  const before=checkpoints[0],after=checkpoints[1];
  const through=before.live.find(a=>!a.turn);
  assert.equal(through.signal,'red');assert(Math.hypot(through.vx,through.vz)<.1);
  const later=after.live.find(a=>a.id===through.id);
  assert(later.progress>through.progress+12);
  assert(after.junctions.cleared>=2);
  return checkpoints;
 }finally{traffic.dispose();assert.equal(art.size,0);assert.equal(physics.getSnapshot().bodies,0);physics.dispose();}
}
test('F068 actual Rapier cars wait at red and retain identity through green at 30/60 FPS',()=>{
 assert.deepEqual(simulate(30),simulate(60));
});
