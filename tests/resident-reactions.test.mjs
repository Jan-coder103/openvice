import test from 'node:test';
import assert from 'node:assert/strict';
import {
  approachingVehicle, createResidents, getResidentReactionInspection, RESIDENT_HALF_HEIGHT, RESIDENT_RADIUS,
} from '../src/pedestrians/index.ts';
import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';

const dt=1/60;

test('F050 resident body really stops the player and reports Rapier contact', async () => {
  await initializePhysicsDependency();
  const physics = createPhysicsSimulation(dt);
  const ground = physics.createCuboid({kind:'fixed',position:{x:0,y:-.5,z:0},halfExtents:{x:8,y:.5,z:8}});
  const player = physics.createCharacter({x:-2,y:.935,z:0},{x:.35,y:.9,z:.35});
  const resident = physics.createResidentBody({x:0,y:RESIDENT_HALF_HEIGHT+.035,z:0},RESIDENT_RADIUS,RESIDENT_HALF_HEIGHT);
  for(let n=0;n<45;n++){physics.setCharacterVelocity(player,{x:6.5,z:0});physics.step();}
  assert.ok(physics.getPose(player).position.x < -.55);
  assert.equal(physics.residentTouchesPlayer(resident),true);
  assert.equal(physics.getSnapshot().characters,1);
  physics.removeBody(resident);physics.removeBody(player);physics.removeBody(ground);
  assert.equal(physics.getSnapshot().colliders,0);
  physics.dispose();
});

const fixture=getResidentReactionInspection();
const view={min:{x:-1000,z:-1000},max:{x:1000,z:1000}};
function controlled() {
  let touching=false, disposed=0;
  const r=createResidents(()=>({move(){},dispose(){disposed++;}}),{
    fixture, body:()=>({move(){}, clear:()=>true,touchesPlayer:()=>touching,dispose(){disposed++;}}),
  });
  r.update(fixture.player,view,[],()=>true);
  const read=()=>r.snapshot().live[0];
  const p=read();
  const dx=p.x-fixture.player.x,dz=p.z-fixture.player.z,n=Math.hypot(dx,dz);
  return {r,read,touch(value){touching=value;},disposed:()=>disposed,walker:{...fixture.player,dx:dx/n,dz:dz/n}};
}

test('F050 walking into a solid NPC makes it walk away, not fall',()=>{
  const {r,read,touch,disposed,walker}=controlled();
  const before=read();
  r.step(dt,[],()=>true,{walker:{...walker,sprint:false}});
  assert.equal(read().motion,'idle');
  touch(true);
  r.step(dt,[],()=>true,{walker:{...walker,sprint:false}});
  assert.equal(read().motion,'walk');
  assert.equal(read().reaction,undefined);
  assert.ok((read().x-before.x)*walker.dx+(read().z-before.z)*walker.dz>0);
  r.dispose();
  assert.equal(disposed(),2);
});

test('F050 sprint contact falls, pauses on the ground, rises and runs away',()=>{
  const {r,read,touch,walker}=controlled();
  touch(true);r.step(dt,[],()=>true,{walker:{...walker,sprint:true}});
  assert.deepEqual(read().reaction,{stage:'fall',progress:0});
  touch(false);
  for(let n=0;n<32;n++)r.step(dt,[],()=>true);
  assert.deepEqual(read().reaction,{stage:'fall',progress:1});
  for(let n=0;n<29;n++)r.step(dt,[],()=>true);
  assert.equal(read().reaction.stage,'get-up');
  assert.ok(read().reaction.progress>0 && read().reaction.progress<1);
  for(let n=0;n<30;n++)r.step(dt,[],()=>true);
  assert.equal(read().motion,'run');
  assert.equal(read().reaction,undefined);
  r.dispose();
});

test('F050 sidewalk car reaction requires an approaching path and runs without copying the sprint impact',()=>{
  const {r,read,walker}=controlled(), p=read();
  const hazard={x:p.x-4*walker.dx,z:p.z-4*walker.dz,vx:4*walker.dx,vz:4*walker.dz,halfWidth:.85,halfLength:2};
  assert.equal(approachingVehicle(p,hazard),true);
  assert.equal(approachingVehicle(p,{...hazard,vx:-hazard.vx,vz:-hazard.vz}),false);
  assert.equal(approachingVehicle(p,{...hazard,x:hazard.x+3*walker.dz,z:hazard.z-3*walker.dx}),false);
  assert.equal(approachingVehicle(p,{...hazard,vx:0,vz:0}),false);
  r.step(dt,[],()=>true,{vehicles:[hazard]});
  assert.equal(read().motion,'run');
  assert.equal(read().reaction,undefined);
  r.dispose();
});

test('F081 player vehicle triggers a brief hop and scold without changing solid body height',()=>{
  let pose;
  const r=createResidents(()=>({move(p){pose=p;},dispose(){}}),{fixture});
  r.update(fixture.player,view,[],()=>true);
  const p=r.snapshot().live[0];
  const dx=p.x-fixture.player.x,dz=p.z-fixture.player.z,n=Math.hypot(dx,dz);
  const hazard={x:p.x-4*dx/n,z:p.z-4*dz/n,vx:4*dx/n,vz:4*dz/n,halfWidth:.85,halfLength:2,player:true};
  r.step(dt,[],()=>true,{vehicles:[hazard]});
  for(let i=0;i<8;i++)r.step(dt,[],()=>true);
  r.render(1);
  assert.equal(pose.scold,true);
  assert.ok(pose.footY>.15);
  for(let i=0;i<110;i++)r.step(dt,[],()=>true);
  r.render(1);
  assert.equal(pose.scold,false);
  assert.ok(Math.abs(pose.footY-.172)<1e-9);
  r.dispose();
});

test('F081 nearby crash witness raises and lowers a phone without repeated reaction during cooldown',()=>{
  let pose;
  const r=createResidents(()=>({move(p){pose=p;},dispose(){}}),{fixture});
  r.update(fixture.player,view,[],()=>true);
  assert.equal(r.reportCrash({x:200,z:200}),false);
  assert.equal(r.reportCrash(fixture.player),true);
  assert.equal(r.reportCrash(fixture.player),false);
  for(let i=0;i<30;i++)r.step(dt,[],()=>true);
  r.render(1);
  assert.equal(pose.phoneRaise,1);
  for(let i=0;i<200;i++)r.step(dt,[],()=>true);
  r.render(1);
  assert.equal(pose.phoneRaise,undefined);
  assert.equal(r.reportCrash(fixture.player),false);
  r.dispose();
});
