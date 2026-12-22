import test from 'node:test';
import assert from 'node:assert/strict';
import { createLaneGraph, sampleLane } from '../src/traffic/lanes.ts';
import { createJunctionPlans } from '../src/traffic/junctions.ts';
import { connectionReleaseAt, createNavigationGraph } from '../src/traffic/navigation.ts';
import { chooseConnection, indexOutgoing } from '../src/traffic/connections.ts';
import { surfaceAt } from '../src/world/island.ts';

const graph=createLaneGraph(), plans=createJunctionPlans(graph,false,true), nav=createNavigationGraph(plans);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
test('dynamic choices share the authored lanes and contain paved left/right/around links',()=>{
  let left=0,right=0,around=0,straight=0;
  for(const source of graph.lanes)for(const d of nav.decisions(source.id)){
    if(d.straight)straight++;
    assert(d.at<=d.deadline);
    for(const link of d.links){
      const offset=link.sourceAt??0, turn=link.turn, exit=link.continuation;
      assert.equal(turn.approach,source.id);
      assert(offset<=d.at+1e-6);
      assert(d.deadline<turn.start+offset);
      assert(distance(sampleLane(source,d.at),sampleLane(link.lane,d.at-offset))<1e-5,link.lane.id);
      const dest=plans.get(exit.lane).lane;
      assert(distance(sampleLane(dest,exit.at),sampleLane(link.lane,turn.end))<1e-5,link.lane.id);
      const clear=connectionReleaseAt(link);
      if(clear<link.lane.length && exit.at+clear-turn.end<dest.length)
        assert(distance(sampleLane(dest,exit.at+clear-turn.end),sampleLane(link.lane,clear))<1e-5,link.lane.id);
      for(let s=turn.start;s<turn.end;s+=.5)assert.equal(surfaceAt(sampleLane(link.lane,s)),'asphalt',link.lane.id);
      if(exit.direction==='left')left++;
      if(exit.direction==='right')right++;
      if(exit.direction==='around')around++;
      for(let i=1;i<link.gates.length;i++)assert(link.gates[i-1].exit+3<link.gates[i].enter,link.lane.id);
    }
  }
  assert(left>10&&right>10&&straight>10&&around===16,{left,right,straight,around});
});
test('seeded choice is stable per decision, includes straight and alternatives, and handles a forced exit',()=>{
  const decision=graph.lanes.flatMap(l=>nav.decisions(l.id)).find(d=>d.straight&&d.links.length>1);
  assert(decision);
  const a=Array.from({length:64},(_,i)=>nav.choose(decision,2,i)?.lane.id??'straight');
  assert.deepEqual(a,Array.from({length:64},(_,i)=>nav.choose(decision,2,i)?.lane.id??'straight'));
  assert(a.includes('straight')&&new Set(a).size>=3);
  const arrows=indexOutgoing([{from:'a',to:'b'},{from:'a',to:'c'},{from:'b',to:'a'}],p=>p.from);
  assert.deepEqual(arrows.get('a').map(p=>p.to),['b','c']);
  assert.equal(chooseConnection([],0,0),undefined);
  assert.equal(chooseConnection(['only'],1,2),'only');
  const end=graph.lanes.flatMap(l=>nav.decisions(l.id)).find(d=>d.id.startsWith('end:'));
  assert(end&&!end.straight);
  assert.equal(nav.choose(end,4,0).continuation.direction,'around');
});

test('dynamic ambient traffic changes its decision repeatedly on real Downtown lanes, including a turnaround',async()=>{
  const {createLocalTraffic}=await import('../src/traffic/residency.ts');
  const {createPhysicsSimulation,initializePhysicsDependency}=await import('../src/physics/index.ts');
  await initializePhysicsDependency();
  const dt=1/60, sim=createPhysicsSimulation(dt);
  const traffic=createLocalTraffic(sim,{
    addVehicle(){return {dispose(){}}},moveVehicle(){},setVehicleNightState(){},
    addResident(){return {dispose(){},move(){}}}
  });
  const player={x:1170,z:-175},view={min:{x:1158,z:-187},max:{x:1182,z:-163}};
  try{
    traffic.update(player,view,0,0,[],()=>true);
    const first=traffic.snapshot().live[0];
    assert(first.navigation);
    let previous=first.pose.position, transitions=0, lane=first.lane, turnedAround=false;
    for(let i=0;i<60*52;i++){
      traffic.beforeStep([],dt);sim.step();traffic.afterStep();
      const actor=traffic.snapshot().live[0];
      assert.equal(actor.bodyId,first.bodyId);
      assert(distance(previous,actor.pose.position)<.5,'no position jumps');
      previous=actor.pose.position;
      if(actor.lane!==lane){transitions++;lane=actor.lane;}
      if(lane.startsWith('turnaround:'))turnedAround=true;
      if(i%60===0)assert.equal(surfaceAt(previous),'asphalt');
    }
    const last=traffic.snapshot().live[0];
    assert(last.navigation.decisions>=5);
    assert(last.navigation.travelled>250);
    assert(transitions>=4&&turnedAround);
  }finally{traffic.dispose();sim.dispose();}
});
