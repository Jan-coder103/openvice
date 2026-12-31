import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlayerHealth, MAX_PLAYER_HEALTH } from '../src/player/health.ts';

test('F053 exposes a read-only health snapshot and clamps actual damage at zero', () => {
  const health = createPlayerHealth();
  const initial = health.snapshot();
  assert.ok(Object.isFrozen(initial));
  assert.deepEqual(initial, { current: MAX_PLAYER_HEALTH, max: MAX_PLAYER_HEALTH });
  assert.equal(health.damage(12.5), 12.5);
  assert.equal(initial.current, MAX_PLAYER_HEALTH);
  assert.deepEqual(health.snapshot(), { current: 87.5, max: MAX_PLAYER_HEALTH });
  assert.equal(health.damage(1000), 87.5);
  assert.deepEqual(health.snapshot(), { current: 0, max: MAX_PLAYER_HEALTH });
  assert.equal(health.damage(1), 0);
});

test('F053 ignores invalid damage and a new scene starts at full health', () => {
  const health = createPlayerHealth();
  health.damage(20);
  const before = health.snapshot();
  for (const amount of [0, -5, NaN, Infinity, -Infinity]) assert.equal(health.damage(amount), 0);
  assert.equal(health.snapshot(), before);
  assert.equal(createPlayerHealth().snapshot().current, MAX_PLAYER_HEALTH);
});

test('F053 meaningful impacts are capped and minor contacts leave player health unchanged',async()=>{
  const {impactHealthCost}=await import('../src/player/health.ts');
  assert.equal(impactHealthCost(2,true),0);
  assert.equal(impactHealthCost(2,false),0);
  assert.ok(impactHealthCost(6,true)>0);
  assert.ok(impactHealthCost(6,true)<impactHealthCost(6,false));
  assert.equal(impactHealthCost(100,true),28);
  assert.equal(impactHealthCost(100,false),55);
});

test('F053 Rapier reports an approaching road body, not the player jogging against a stopped car',async()=>{
  const {initializePhysicsDependency,createPhysicsSimulation}=await import('../src/physics/index.ts');
  await initializePhysicsDependency();
  const run=moving=>{
    const sim=createPhysicsSimulation(1/60);
    sim.createCuboid({kind:'fixed',position:{x:0,y:-.5,z:0},halfExtents:{x:9,y:.5,z:9}});
    const actor=sim.createCharacter({x:0,y:.935,z:2},{x:.35,y:.9,z:.35});
    const car=sim.createDrivingBody({position:{x:0,y:.75,z:-3},halfExtents:{x:.85,y:.7,z:1.75},yaw:0,mass:1750});
    let measured={speed:0,away:{x:0,z:0}};
    for(let i=0;i<80;i++){
      sim.setDrivingVelocity(car,{vx:0,vz:moving?7:0,yawRate:0});
      sim.setCharacterVelocity(actor,{x:0,z:moving?0:-6});
      sim.step();
      const impact=sim.getWalkerRoadImpact(actor);
      if(impact.speed>measured.speed)measured=impact;
    }
    sim.dispose();return measured;
  };
  assert.deepEqual(run(false),{speed:0,away:{x:0,z:0}});
  const hit=run(true);
  assert.ok(hit.speed>3);
  assert.ok(hit.away.z>.9,'knocked away from the approaching car');
});

test('F147 kinematic traffic body reports road impact, aircraft and teleport do not',async()=>{
  const {initializePhysicsDependency,createPhysicsSimulation}=await import('../src/physics/index.ts');
  await initializePhysicsDependency();
  const dt=1/60, half={x:.85,y:.7,z:1.75};
  const run=(mode)=>{
    const sim=createPhysicsSimulation(dt);
    sim.createCuboid({kind:'fixed',position:{x:0,y:-.5,z:0},halfExtents:{x:30,y:.5,z:30}});
    const actor=sim.createCharacter({x:0,y:.935,z:2},{x:.35,y:.9,z:.35});
    const start={x:0,y:.72,z:mode==='teleport'?-25:-3};
    const body=mode==='aircraft'
      ? sim.createAircraftBody(start,half,0)
      : sim.createKinematicBody(start,half,0,{roadImpact:true});
    let measured={speed:0,away:{x:0,z:0}}, z=start.z;
    for(let i=0;i<80;i++){
      if(mode==='standing'){
        sim.moveKinematicBody(body,{x:0,y:.72,z:-3},0);
        sim.setCharacterVelocity(actor,{x:0,z:-6});
      }else if(mode==='teleport'){
        // One implausible jump onto the walker: respawn, not impact.
        if(i===0)sim.moveKinematicBody(body,{x:0,y:.72,z:0},0);
        sim.setCharacterVelocity(actor,{x:0,z:0});
      }else{
        z+=7*dt;
        if(mode==='aircraft')sim.moveAircraft(body,{x:0,y:.72,z},0);
        else sim.moveKinematicBody(body,{x:0,y:.72,z},0);
        sim.setCharacterVelocity(actor,{x:0,z:0});
      }
      sim.step();
      const impact=sim.getWalkerRoadImpact(actor);
      if(impact.speed>measured.speed)measured=impact;
    }
    sim.dispose();return measured;
  };
  const hit=run('traffic');
  assert.ok(hit.speed>3,'kinematic 7 m/s impact '+JSON.stringify(hit));
  assert.ok(hit.away.z>.9,'knocked away from the traffic car');
  assert.deepEqual(run('standing'),{speed:0,away:{x:0,z:0}},
    'jogging into a standing traffic car costs nothing');
  assert.deepEqual(run('teleport'),{speed:0,away:{x:0,z:0}},
    'teleport/respawn displacement is not an impact');
  assert.deepEqual(run('aircraft'),{speed:0,away:{x:0,z:0}},
    'aircraft body never road-knocks the walker');
});
