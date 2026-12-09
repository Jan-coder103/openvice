import test from 'node:test';
import assert from 'node:assert/strict';
import {createLaneGraph,sampleLane} from '../src/traffic/lanes.ts';
import {createJunctionPlans,createJunctionControl,createJunctionInspection,junctionExitIsOpen} from '../src/traffic/junctions.ts';
import {surfaceAt} from '../src/world/island.ts';

test('F037 planned trips make paved right turns and share conflict gates with through cars',()=>{
 const plans=createJunctionPlans(createLaneGraph());
 const fixture=createJunctionInspection(plans);
 assert(fixture);
 const turns=[...plans.values()].filter(p=>p.turn);
 assert(turns.length>=4);
 for(const {lane,turn,gates} of turns){
  for(let d=turn.start;d<=turn.end;d+=.3)assert.equal(surfaceAt(sampleLane(lane,d)),'asphalt',lane.id);
  assert(gates.some(g=>g.enter<=turn.start&&g.exit>=turn.start));
  const before=sampleLane(lane,turn.start-1);
  const later=sampleLane(lane,turn.start+13);
  assert(Math.abs(before.dx*later.dz-before.dz*later.dx)>.3,lane.id);
 }
 for(const p of plans.values())for(let i=1;i<p.gates.length;i++)assert(p.gates[i-1].exit+3<p.gates[i].enter,p.lane.id);
 const [straight,turner]=fixture.candidates;
 assert.equal(plans.get(straight.lane.id).gates.find(g=>g.id===fixture.gate.id).priority,2);
 assert.equal(fixture.gate.priority,1);
 assert.equal(junctionExitIsOpen(turner.lane,fixture.gate,[{...fixture.player,halfWidth:.45,halfLength:.5}]),false);
 assert.equal(junctionExitIsOpen(turner.lane,fixture.gate,[]),true);
});

const gate={id:'junction',enter:20,exit:38,priority:1};
const request=(actor,serial,priority,progress=15,exitOpen=true)=>({actor,serial,gate:{...gate,priority},progress,exitOpen});
test('F037 through priority, rear clearance and the original blocked waiter',()=>{
 const c=createJunctionControl(),active=new Map([['side',15],['main',15]]);
 c.step([request('side',1,1,15,false),request('main',2,2)],active,1/60);
 assert(c.owns('main','junction'));
 active.set('main',40.9);
 c.step([request('side',1,1)],active,1/60);
 assert(c.owns('main','junction'));
 active.set('main',41.1);
 c.step([request('side',1,1,15,false)],active,1/60);
 assert.equal(c.snapshot().owners.length,0);
 c.step([request('side',1,1)],active,1/60);
 assert(c.owns('side','junction'));
 assert.equal(c.snapshot().cleared,1);
 active.delete('side');
 c.step([],active,1/60);
 assert.equal(c.snapshot().owners.length,0);
});

test('F037 deterministic tie and finite wait under continuing main traffic',()=>{
 const active=new Map([['holder',18],['side',15],['tie',15]]);
 const c=createJunctionControl();
 c.step([request('holder',0,2),request('tie',2,2)],active,1/60);
 assert(c.owns('holder','junction'));
 active.delete('tie');
 for(let i=0;i<20;i++)c.step([request('side',1,1)],active,1/60);
 active.set('main',15);
 for(let i=0;i<320;i++)c.step([request('main',2,2),request('side',1,1)],active,1/60);
 active.delete('holder');
 c.step([request('main',2,2),request('side',1,1)],active,1/60);
 assert(c.owns('side','junction'));
});

test('F037 a freshly blocked exit withdraws only an unentered grant',()=>{
 const c=createJunctionControl(),active=new Map([['a',15]]);
 c.step([request('a',1,1)],active,1/60);
 assert(c.owns('a','junction'));
 c.step([request('a',1,1,15,false)],active,1/60);
 assert(!c.owns('a','junction'));
 c.step([request('a',1,1)],active,1/60);
 active.set('a',25);
 c.step([request('a',1,1,25,false)],active,1/60);
 assert(c.owns('a','junction'));
});
