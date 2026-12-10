import test from 'node:test';
import assert from 'node:assert/strict';
import { createFixedStepClock } from '../src/core/index.ts';
import { DISTRICT_BUILDINGS, ISLAND_BOUNDS, surfaceAt } from '../src/world/island.ts';
import { PLANE_RUNWAY, intersectsRunway, runwayAt, runwayCoordinates, runwayPosition } from '../src/world/runway.ts';
import { PLANE_TUNING, initialPlaneState, stepPlane } from '../src/vehicles/plane.ts';

const dt = 1/60, neutral = { throttle: 0, turn: 0, lift: 0 };
const env = { runwayAt, runwayYaw: PLANE_RUNWAY.yaw, canMoveTo: () => true };
const at = (along, across, y = 0, yaw = PLANE_RUNWAY.yaw) => {
  const { x, z } = runwayPosition(along, across);
  return initialPlaneState(x,y,z,yaw);
};
const run = (state, input, seconds, environment = env) => {
  for (let i=0;i<Math.round(seconds/dt);i++) state=stepPlane(state,input,dt,environment);
  return state;
};

test('authored strip fits clear grass across tile seams without affecting existing roads or lots', () => {
  const r = PLANE_RUNWAY;
  for(let f=-r.halfLength;f<=r.halfLength;f+=.5) for(let t=-r.halfWidth;t<=r.halfWidth;t+=.5) {
    const p=runwayPosition(f,t);
    assert.equal(surfaceAt(p),'grass',JSON.stringify(p));
    assert(p.x>ISLAND_BOUNDS.min.x && p.x<ISLAND_BOUNDS.max.x && p.z>ISLAND_BOUNDS.min.z && p.z<ISLAND_BOUNDS.max.z);
    const local=runwayCoordinates(p.x,p.z);
    assert(Math.abs(local.along-f)<1e-8 && Math.abs(local.across-t)<1e-8);
  }
  assert.equal(DISTRICT_BUILDINGS.some(plot=>intersectsRunway(plot.bounds,2)),false);
  assert.notEqual(Math.floor(r.bounds.min.x/20),Math.floor(r.bounds.max.x/20));
  assert.notEqual(Math.floor(r.bounds.min.z/20),Math.floor(r.bounds.max.z/20));
  assert.equal(runwayAt(r.spawn.x,r.spawn.z),r.elevation);
  const edge=runwayPosition(0,r.halfWidth);
  assert.equal(runwayAt(edge.x,edge.z),null,'usable wheel area keeps its width margin');
  assert.equal(intersectsRunway({min:{x:r.bounds.min.x,z:r.bounds.min.z},max:{x:r.bounds.min.x+.1,z:r.bounds.min.z+.1}}),false);
});

test('plane needs an aligned, streamed ground roll before climbing clear of the strip', () => {
  const start = at(-51,0);
  assert.deepEqual(run(start,{...neutral,lift:1},2),start,'no stationary takeoff');
  const short = run(start,{...neutral,throttle:1,lift:1},1);
  assert(short.speed>0 && short.speed<PLANE_TUNING.takeoffSpeed && short.grounded);
  const flying = run(short,{...neutral,throttle:1,lift:1},3);
  assert(!flying.grounded && flying.y>5 && flying.speed>=PLANE_TUNING.takeoffSpeed);
  const blocked = run(start,{...neutral,throttle:1,lift:1},4,{...env,canMoveTo:()=>false});
  assert.deepEqual(blocked,start);
  const sideways=at(0,0,0,start.yaw+Math.PI/2);
  assert(run(sideways,{...neutral,throttle:1,lift:1},4).grounded);
});

test('pilot can steer away from a rejected rollout instead of driving off the strip', () => {
  const start=at(57,0);
  const stop=run(start,{...neutral,throttle:1},2);
  assert(stop.grounded && runwayAt(stop.x,stop.z)===0);
  assert(stop.speed<1);
  const turned=run(stop,{...neutral,turn:1},Math.PI/.9);
  assert(Math.abs(turned.yaw-start.yaw-Math.PI)<.02);
  const back=run(turned,{...neutral,throttle:1},.6);
  assert(runwayCoordinates(back.x,back.z).along<runwayCoordinates(stop.x,stop.z).along);
});

test('airplane turns under power and loses altitude below stall speed', () => {
  const air = {...at(0,0,15), speed:21, grounded:false};
  const turn = run(air,{...neutral,throttle:.4,turn:1},1);
  assert(turn.yaw>air.yaw+.4 && turn.speed>air.speed);
  assert(Math.abs(runwayCoordinates(turn.x,turn.z).across)>4);
  const stall=run({...air,speed:10},{...neutral,lift:1},1);
  assert(stall.y<air.y-2 && stall.verticalSpeed<0 && !stall.grounded);
  const ceiling = run({...air,y:PLANE_TUNING.ceiling-.3},{...neutral,throttle:1,lift:1},1);
  assert.equal(ceiling.y,PLANE_TUNING.ceiling);
});

test('touchdown requires a clear aligned strip and tolerates either landing direction', () => {
  for(const direction of [1,-1]) {
    const air={...at(direction*-47,0,4,PLANE_RUNWAY.yaw+(direction<0?Math.PI:0)),speed:20,grounded:false};
    const touchdown=run(air,{...neutral,lift:-1},2);
    assert(touchdown.grounded && touchdown.y===0 && touchdown.speed>0);
    const stopped=run(touchdown,{...neutral,throttle:-1},3);
    assert(stopped.grounded && stopped.speed===0 && runwayAt(stopped.x,stopped.z)===0);
    const obstructed=run(air,{...neutral,lift:-1},3,{...env,canMoveTo:(_x,y)=>y>=1});
    assert(!obstructed.grounded && obstructed.y>=1);
  }
  const sideways={...at(0,0,4,PLANE_RUNWAY.yaw+Math.PI/2),speed:20,grounded:false};
  const offStrip={...at(-47,-12,4),speed:20,grounded:false};
  const tooFast={...at(-47,0,4),speed:31,grounded:false};
  for(const air of [sideways,offStrip,tooFast]) {
    const result=run(air,{...neutral,lift:-1},2);
    assert(!result.grounded && result.y>=PLANE_TUNING.groundClearance);
  }
});

test('streamed flight uses fixed-step state identical at 30 and 60 render FPS', () => {
  const results=[];
  for(const fps of [30,60]) {
    let state=at(-51,0), steps=0;
    const clock=createFixedStepClock(() => {
      const input={throttle:1,lift:steps<215?1:0,turn:steps>250?.6:0};
      state=stepPlane(state,input,dt,env);
      steps++;
      return true;
    });
    for(let i=0;i<=fps*6;i++) clock.advance(i*1000/fps);
    assert.equal(steps,360);
    assert(!state.grounded && state.y>6);
    results.push(state);
  }
  assert.deepEqual(results[0],results[1]);
  assert.equal(stepPlane(results[0],neutral,NaN,env),results[0]);
});

test('one continuous sortie can take off, return to the real strip, and stop on it', () => {
  const { spawn } = PLANE_RUNWAY;
  const parked=initialPlaneState(spawn.x,0,spawn.z,spawn.yaw);
  const outbound=run(parked,{...neutral,throttle:1,lift:1},2.5);
  assert(!outbound.grounded && outbound.y>1.5);
  const approach=run(outbound,{...neutral,lift:-1},100/60);
  assert(!approach.grounded && approach.y<outbound.y);
  const parkedAgain=run(approach,{...neutral,throttle:-1,lift:-1},3.5);
  assert(parkedAgain.grounded && parkedAgain.speed===0 && parkedAgain.y===0);
  assert(runwayAt(parkedAgain.x,parkedAgain.z)===0);
});
