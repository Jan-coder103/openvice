import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTaxiRide, canStopTaxiAt, isTaxiStopped, nearestTaxiDestination, taxiStopTarget } from '../src/traffic/taxi.ts';
import { buildTrafficLane, createLaneGraph, sampleLane } from '../src/traffic/lanes.ts';
import { createJunctionPlans } from '../src/traffic/junctions.ts';
import { advanceTrafficProgress, trafficCommand } from '../src/traffic/traffic.ts';
import { projectToMinimap, unprojectFromIslandMap } from '../src/ui/minimap.ts';

test('F046 the driver remains an NPC during boarding, ride, and safe dropoff', () => {
  const taxi = createTaxiRide('traffic:1', { position: [0,1,0], yaw: 0 });
  assert.deepEqual(taxi.snapshot(), { occupants: { driver: 'npc:traffic:1' }, phase: 'available' });
  assert(taxi.hail(20));
  assert.equal(taxi.snapshot().phase,'pickup');
  taxi.tick(13);
  assert.equal(taxi.stop(),null);
  assert(taxi.hail(20));
  assert(taxi.board());
  assert(!taxi.board());
  assert(!taxi.hail(25));
  assert.deepEqual(taxi.snapshot(), { occupants: { driver: 'npc:traffic:1', passenger: 'player' }, phase: 'riding' });
  taxi.requestExit(45);
  taxi.requestExit(50);
  assert.equal(taxi.stop(),45);
  taxi.cancelExit();
  assert.equal(taxi.snapshot().phase,'riding');
  taxi.requestExit(48);
  assert(taxi.leave(48));
  assert(!taxi.hasPassenger());
  assert.deepEqual(taxi.snapshot().occupants,{ driver: 'npc:traffic:1' });
  taxi.tick(3);
  assert.equal(taxi.stop(),null);
  taxi.dispose();
  assert.deepEqual(taxi.snapshot().occupants,{});
});

test('F046 taxi braking targets avoid junctions and unsafe-speed transfers', () => {
  const gates = [{enter:20,exit:25},{enter:33,exit:37}];
  assert.equal(taxiStopTarget(4,4,80,gates),4+16/6+.5); // speed^2/6 normal braking
  assert.equal(taxiStopTarget(13,5,80,gates),43);
  assert(!canStopTaxiAt(41,gates));
  assert(canStopTaxiAt(43,gates));
  assert.equal(taxiStopTarget(13,5,43,gates),null);
  assert(!isTaxiStopped({vx:.3,vz:.3,yawRate:0}));
  assert(!isTaxiStopped({vx:0,vz:0,yawRate:.21}));
  assert(isTaxiStopped({vx:.1,vz:.2,yawRate:.05}));
});

test('F046 ordinary spawning offers a single taxi within the existing traffic cap', async () => {
  const {createLocalTraffic} = await import('../src/traffic/residency.ts');
  const {initializePhysicsDependency,createPhysicsSimulation} = await import('../src/physics/index.ts');
  await initializePhysicsDependency();
  const dt = 1/60;
  const simulation = createPhysicsSimulation(dt);
  const traffic = createLocalTraffic(simulation, { addVehicle() { return { dispose() {} }; }, moveVehicle() {} }, false, 'normal');
  const player = {x:-4,z:5};
  const view = {min:{x:-25,z:-24},max:{x:25,z:25}};
  try {
    traffic.update(player,view,0,0,[],()=>true);
    assert.equal(traffic.snapshot().live.filter(actor => actor.taxi).length,1);
    for (let step=0; step<60*20; step++) {
      traffic.update(player,view,0,step*dt,[],()=>true);
      traffic.beforeStep([],dt);
      simulation.step();
      traffic.afterStep();
      const state = traffic.snapshot();
      assert(state.live.length <= state.limit);
      assert(state.live.filter(actor => actor.taxi).length <= 1);
    }
    assert(traffic.snapshot().live.some(actor => actor.taxi));
  } finally { traffic.dispose(); simulation.dispose(); }
});

test('F046 holds at boarding, preserves a selected destination, and supports a manual stop', () => {
  const taxi = createTaxiRide('cab', {position:[0,1,0],yaw:0});
  assert(taxi.board(7));
  assert.equal(taxi.snapshot().phase,'selecting');
  taxi.tick(120);
  assert.equal(taxi.stop(),7);
  assert(!taxi.selectDestination(NaN));
  assert(taxi.selectDestination(30));
  taxi.cancelSelection();
  taxi.tick(120);
  assert.equal(taxi.stop(),30);
  assert.equal(taxi.exitPending(),false);
  taxi.requestExit(15);
  assert.equal(taxi.destination(),null);
  assert.equal(taxi.stop(),15);
  assert.equal(taxi.exitPending(),true);
  taxi.dispose();
});

test('F046 snaps only to safe forward lane sections outside crossing margins', () => {
  const lane=buildTrafficLane({id:'straight',kind:'local',points:[{x:0,z:0},{x:40,z:0}]});
  const route={lane,gates:[{id:'gate',enter:15,exit:25,priority:1}]};
  const bounds={min:{x:-25,z:-10},max:{x:50,z:30}}, point={x:22,z:3};
  assert.deepEqual(unprojectFromIslandMap(projectToMinimap(point,bounds),bounds),point);
  const target=nearestTaxiDestination(point,5,[route],()=>true);
  assert.equal(target.progress,31);
  assert.deepEqual(target.point,{x:31,z:0});
  assert(canStopTaxiAt(target.progress,route.gates));
  assert.equal(nearestTaxiDestination({x:-10,z:0},5,[route],()=>true).progress,5);
  assert.equal(nearestTaxiDestination({x:-10,z:0},38,[route],()=>true),null);
  assert.equal(nearestTaxiDestination(point,5,[route],()=>false),null);
});

test('F046 fitted taxi routes preserve ambient turn plans and an identical approach', () => {
  const graph=createLaneGraph(), ambient=createJunctionPlans(graph), expanded=createJunctionPlans(graph,true);
  for(const [id,plan] of ambient) assert.deepEqual(expanded.get(id),plan);
  const start=ambient.get('boulevard:west:0');
  const routes=[...expanded.values()].filter(p=>p.lane.id.startsWith('taxi-turn:') && p.turn.approach===start.lane.id);
  assert(routes.length>0);
  const route=routes[0], position=route.turn.start-20;
  const {x,z,dx,dz}=sampleLane(route.lane,position);
  const origin=sampleLane(start.lane,position);
  assert(Math.hypot(x-origin.x,z-origin.z)<1e-6);
  assert(Math.hypot(dx-origin.dx,dz-origin.dz)<1e-6);
  const target=sampleLane(route.lane,route.turn.end+25);
  const stop=nearestTaxiDestination(target,position,[start,...routes],()=>true);
  assert.notEqual(stop.plan.lane.id,start.lane.id);
  assert(canStopTaxiAt(stop.progress,stop.plan.gates));
  assert(Math.hypot(stop.point.x-target.x,stop.point.z-target.z)<10);

  // Follow the same closed-loop steering policy as a real cab; the road
  // projection alone would not reveal a turn too tight for that controller.
  let progress=position, pose=origin, yaw=Math.atan2(origin.dx,origin.dz), velocity={vx:0,vz:0};
  const dt=1/60;
  for(let i=0;i<60*60;i++) {
    const turn=stop.plan.turn;
    const motor=trafficCommand(stop.plan.lane,progress,pose,yaw,velocity,[],dt,{
      stop:stop.progress,slow:progress>=turn.start-9 && progress<=turn.end+3,
    });
    const moved={x:pose.x+motor.vx*dt,z:pose.z+motor.vz*dt};
    progress=advanceTrafficProgress(stop.plan.lane,progress,pose,moved);
    pose=moved;
    yaw+=motor.yawRate*dt;
    velocity=motor;
  }
  assert(Math.abs(progress-stop.progress)<.35);
  assert(Math.hypot(velocity.vx,velocity.vz)<.35);
});
