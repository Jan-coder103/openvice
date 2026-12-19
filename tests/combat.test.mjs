import test from 'node:test';
import assert from 'node:assert/strict';
import { createCombatSession, pointerHeading, CROSSHAIR_SPREAD, AIM_PACE } from '../src/combat/index.ts';
import { initializePhysicsDependency, createPhysicsSimulation } from '../src/physics/index.ts';

const from={x:2,y:.9,z:3}, ahead={x:2,z:9}, miss=()=>null;

test('F052 selects original loadout slots and aims the whole action at the pointer',()=>{
  const combat=createCombatSession();
  assert.equal(combat.slot(),'hands');
  assert.equal(combat.fire(from,ahead,false,miss),false);
  assert.equal(pointerHeading(from,ahead),0);
  assert.equal(pointerHeading(from,{x:7,z:3}),Math.PI/2);
  assert.equal(pointerHeading(from,{x:2,z:3}),null);
  combat.select('pistol');
  assert.equal(combat.fire(from,ahead,false,miss),true);
  assert.equal(combat.fire(from,ahead,false,miss),false);
  assert.equal(combat.snapshot().last.heading,0);
  assert.ok(Math.abs(combat.snapshot().last.offset)<=CROSSHAIR_SPREAD.hip);
  for(let n=0;n<16;n++)combat.step(1/60,miss);
  assert.equal(combat.fire(from,{x:7,z:3},true,miss),true);
  assert.ok(Math.abs(combat.snapshot().last.offset)<=CROSSHAIR_SPREAD.aim);
  assert.ok(CROSSHAIR_SPREAD.aim<CROSSHAIR_SPREAD.hip);
  assert.ok(AIM_PACE<1);
});

test('F052 snowballs are visible in flight, rise and burst on a bounded game segment',()=>{
  const combat=createCombatSession();
  combat.select('snowball');
  combat.fire(from,ahead,false,miss);
  combat.step(.18,miss);
  assert.equal(combat.snapshot().liveSnowballs,1);
  assert.ok(combat.visuals().balls[0].y>from.y+.48);
  for(let n=0;n<35;n++)combat.step(1/60,miss);
  assert.equal(combat.snapshot().snowImpacts,1);
  assert.equal(combat.snapshot().liveSnowballs,0);
  assert.equal(combat.visuals().puffs[0].snow,true);
  combat.dispose();
  assert.equal(combat.visuals().puffs.length,0);
});

test('F052 Rapier shot stops at the first blocker; only the exposed scenery prop reacts',async()=>{
  await initializePhysicsDependency();
  const physics=createPhysicsSimulation(1/60);
  const player=physics.createCharacter({x:0,y:.9,z:0},{x:.35,y:.9,z:.35});
  const definition={massKg:20,activationImpulse:40,collider:{halfExtents:[.4,.8,.4],center:[0,.8,0]},
    friction:.4,restitution:0,interaction:'push'};
  const prop=physics.createImpactProp(definition,{x:0,y:0,z:6},0);
  const wall=physics.createCuboid({kind:'fixed',position:{x:0,y:1,z:4},halfExtents:{x:1,y:1,z:.2}});
  physics.step();
  const segment={x:0,y:1.13,z:.32}, end={x:0,y:1.13,z:10};
  const covered=physics.traceCombat(segment,end,player,true);
  assert.equal(covered.prop,false);assert.ok(covered.point.z<4);
  assert.equal(physics.isPropActive(prop),false);
  physics.removeBody(wall);physics.step();
  const snow=physics.traceCombat(segment,end,player,false);
  assert.equal(snow.prop,false);assert.equal(physics.isPropActive(prop),false);
  const active=physics.traceCombat(segment,end,player,true);
  assert.equal(active.prop,true);assert.equal(physics.isPropActive(prop),true);
  physics.dispose();
});

test('F114 pistol magazine auto-reloads after the last round and blocks fire',()=>{
  const combat=createCombatSession(); combat.select('pistol');
  for(let shot=0;shot<12;shot++){
    assert.equal(combat.fire(from,ahead,false,miss),true);
    for(let n=0;n<12;n++)combat.step(1/60,miss);
  }
  assert.equal(combat.snapshot().ammo,0);
  assert.equal(combat.snapshot().reloading,true);
  assert.deepEqual(combat.drainEvents(),['reload-started']);
  assert.equal(combat.fire(from,ahead,false,miss),false);
  for(let n=0;n<120;n++)combat.step(1/60,miss);
  assert.equal(combat.snapshot().ammo,12);
  assert.equal(combat.snapshot().reloading,false);
  assert.deepEqual(combat.drainEvents(),['reload-finished']);
});

test('F114 manual reload tops up, full magazine and slot switch cancel it',()=>{
  const combat=createCombatSession(); combat.select('pistol');
  assert.equal(combat.reload(),false);
  combat.fire(from,ahead,false,miss);
  assert.equal(combat.reload(),true);
  assert.equal(combat.reload(),false);
  combat.select('hands');
  assert.equal(combat.snapshot().reloading,false);
  combat.select('pistol');
  for(let n=0;n<180;n++)combat.step(1/60,miss);
  assert.equal(combat.snapshot().ammo,11);
  assert.equal(combat.reload(),true);
  for(let n=0;n<120;n++)combat.step(1/60,miss);
  assert.equal(combat.snapshot().ammo,12);
});
