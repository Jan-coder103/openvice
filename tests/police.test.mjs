import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWanted, coneFootprint, sees } from '../src/police/wanted.ts';
import { createPoliceRoutes, policeOffscreen } from '../src/police/routes.ts';
import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';
import { ISLAND_SPAWN, surfaceAt } from '../src/world/island.ts';

const place={x:0,y:1.2,z:5};
const seen={x:8,y:1.2,z:12};
const tick=(wanted,s,sight=null,area=false)=>{
  for(let i=0;i<Math.round(s*60);i++)wanted.step(1/60,sight,area);
};
test('F054 one-star offenses keep the incident point and dispatch after 20 simulated seconds',()=>{
  const wanted=createWanted();
  for(const offense of ['run-over','aircraft-theft','witnessed-theft']){
    wanted.report(offense, place);
    assert.equal(wanted.snapshot().stars,1);
  }
  tick(wanted,19.9);
  assert.ok(wanted.snapshot().dispatchSeconds>0);
  assert.equal(wanted.snapshot().searching,false);
  tick(wanted,.12);
  assert.equal(wanted.snapshot().dispatchSeconds,0);
  wanted.report('shot-npc',seen);
  assert.equal(wanted.snapshot().stars,2);
  assert.deepEqual(wanted.snapshot().incident,place);
  assert.equal(wanted.snapshot().lastSeen,null);
});

test('F054 a rolling ten-second window counts real pistol shots including exact boundary',()=>{
  const wanted=createWanted();
  for(let i=0;i<9;i++) wanted.pistol(place,false);
  assert.equal(wanted.snapshot().stars,0);
  tick(wanted,10);
  wanted.pistol(place,false);
  assert.equal(wanted.snapshot().reason,'gunfire');
  const late=createWanted();
  for(let i=0;i<9;i++)late.pistol(place,false);
  tick(late,10.05);
  late.pistol(place,false);
  assert.equal(late.snapshot().stars,0);
});

test('F054 reacquisition resets the timer; two stars take two separate 30-second periods',()=>{
  const wanted=createWanted();
  wanted.pistol(place,true);
  tick(wanted,21);
  tick(wanted,1,seen);
  assert.deepEqual(wanted.snapshot().lastSeen,seen);
  tick(wanted,26);
  assert.equal(wanted.snapshot().searching,true);
  assert.ok(Math.abs(wanted.snapshot().nextStarSeconds-4)<.05);
  tick(wanted,.1,place);
  assert.deepEqual(wanted.snapshot().lastSeen,place);
  assert.equal(wanted.snapshot().searching,false);
  tick(wanted,29.9);
  assert.equal(wanted.snapshot().stars,2);
  tick(wanted,.1);
  assert.equal(wanted.snapshot().stars,1);
  tick(wanted,30);
  assert.deepEqual(wanted.snapshot(),{stars:0,incident:null,lastSeen:null,visible:false,searching:false,nextStarSeconds:null,dispatchSeconds:null,reason:null});
});

test('F054 even an unreachable dispatch eventually expires without seeing a hidden player',()=>{
  const wanted=createWanted();
  wanted.report('aircraft-theft',place);
  tick(wanted,47);
  assert.equal(wanted.snapshot().searching,false);
  tick(wanted,31.1);
  assert.equal(wanted.snapshot().stars,0);
});

test('F054 real wall clips both the cone footprint and first-hit NPC recognition',async()=>{
  await initializePhysicsDependency();
  const physics=createPhysicsSimulation(1/60);
  try{
    const wall=physics.createCuboid({kind:'fixed',position:{x:0,y:1,z:3},halfExtents:{x:.8,y:2,z:.2}});
    const actor=physics.createResidentBody({x:0,y:.82,z:5},.29,.78);
    physics.step();
    const observer={point:{x:0,y:1.2,z:0},yaw:0,range:10,angle:.6};
    const clip=(a,b)=>physics.traceSight(a,b,[actor]);
    assert.equal(sees(observer,place,clip),false);
    assert.equal(sees(observer,{x:0,y:1,z:-5},clip),false);
    assert.equal(sees(observer,{x:0,y:9,z:5},clip),false);
    assert.ok(coneFootprint(observer,clip)[8].z<3);
    assert.equal(physics.traceCombat(observer.point,place,undefined,true).resident,undefined);
    physics.removeBody(wall);
    physics.step();
    assert.equal(sees(observer,place,clip),true);
    assert.equal(physics.traceCombat(observer.point,place,undefined,true).resident,actor);
    assert.equal(physics.traceCombat(observer.point,place,undefined,false).resident,undefined);
  }finally{physics.dispose();}
});

test('F054 response routes start offscreen on real island asphalt and approach a local incident',()=>{
  const roads=createPoliceRoutes(),p=ISLAND_SPAWN;
  const view={min:{x:p.x-30,z:p.z-20},max:{x:p.x+30,z:p.z+24}};
  const slots=roads.spawn(p,p,view);
  assert.ok(slots.length>0&&slots.length<=3);
  assert.ok(slots.every(s=>policeOffscreen(s.position,view)&&s.gap<s.d/2));
  for(const s of slots)
    for(const id of s.route)assert.equal(surfaceAt(roads.point(id)),'asphalt');
});

test('F054 a solid NPC struck by a dynamic car enters the existing fall and recovery',async()=>{
  const {createResidents, getResidentReactionInspection, sampleResident}=await import('../src/pedestrians/index.ts');
  await initializePhysicsDependency();
  const physics=createPhysicsSimulation(1/60);
  const fixture=getResidentReactionInspection(), p=sampleResident(fixture.path,fixture.progress,1);
  const locals=createResidents(()=>({move(){},dispose(){}}),{fixture,body(q){
    const token=physics.createResidentBody({...q,y:.81},.29,.78);
    return {token,move(){},clear:()=>true,touchesPlayer:()=>false,dispose:()=>physics.removeBody(token)};
  }});
  try{
    locals.update({...p,y:0},{min:{x:p.x-12,z:p.z-12},max:{x:p.x+12,z:p.z+12}},[],()=>true);
    const car=physics.createDrivingBody({position:{x:p.x-3,y:.75,z:p.z},
      halfExtents:{x:.8,y:.7,z:1.75},yaw:Math.PI/2,mass:1500});
    const wanted=createWanted();
    for(let i=0;i<45;i++){
      physics.setDrivingVelocity(car,{vx:5,vz:0,yawRate:0});
      physics.step();
      const hit=physics.getDrivingImpact(car);
      if(hit.speed>1.15 && locals.roadKnockdown(hit.bodies,physics.getPose(car).position)){
        wanted.report('run-over',physics.getPose(car).position);
        break;
      }
    }
    assert.equal(wanted.snapshot().reason,'run-over');
    assert.equal(wanted.snapshot().stars,1);
    assert.equal(locals.snapshot().live[0].reaction.stage,'fall');
    assert.equal(locals.roadKnockdown(physics.getDrivingImpact(car).bodies,physics.getPose(car).position),false);
  }finally{locals.dispose();physics.dispose();}
});
