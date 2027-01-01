import test from 'node:test';
import assert from 'node:assert/strict';
import {createLaneGraph,sampleLane} from '../src/traffic/lanes.ts';
import {createJunctionPlans,createJunctionControl,createJunctionInspection,junctionExitIsOpen,GATE_REQUEST_DISTANCE} from '../src/traffic/junctions.ts';
import {surfaceAt} from '../src/world/island.ts';
import {boxPenetration,conflictStripDistance,gateStopOffset,obstaclePathGap} from '../src/traffic/lane-controller.ts';

test('F037 planned trips make paved right turns and share conflict gates with through cars',()=>{
 const plans=createJunctionPlans(createLaneGraph());
 const fixture=createJunctionInspection(plans);
 assert(fixture);
 const turns=[...plans.values()].filter(p=>p.turn);
 assert(turns.length>=4);
 for(const {lane,turn,gates} of turns){
  for(let d=turn.start;d<=turn.end;d+=.3)assert.equal(surfaceAt(sampleLane(lane,d)),'asphalt',lane.id);
  // Junction turns share a conflict gate; dead-end turnarounds have
  // no junction at the turning circle, so no gate covers their loop.
  if(!lane.id.startsWith('turnaround:'))
   assert(gates.some(g=>g.enter<=turn.start&&g.exit>=turn.start),lane.id);
  if(!lane.id.startsWith('turnaround:')){
   const before=sampleLane(lane,turn.start-1);
   const later=sampleLane(lane,turn.start+13);
   assert(Math.abs(before.dx*later.dz-before.dz*later.dx)>.3,lane.id);
  }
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

test('every traffic dead end has a turning circle and a turnaround route', async () => {
  const { DEAD_ENDS, curbHeightAt, isInsideBuildingSolid } = await import('../src/world/island.ts');
  assert.equal(DEAD_ENDS.length, 32);
  const byKind = kind => DEAD_ENDS.filter(end => end.kind === kind);
  assert.equal(byKind('local').length, 4);
  assert.equal(byKind('rural').length, 4);
  assert.equal(byKind('downtown').length, 20);
  assert.equal(byKind('court').length, 4);
  for (const end of DEAD_ENDS) {
    assert.ok(end.radius >= 6, `${end.id} turning radius`);
    // Asphalt/dirt loop with a raised sidewalk ring, clear of water
    // and building solids.
    for (let i = 0; i < 16; i++) {
      const angle = i / 16 * 2 * Math.PI;
      const rim = { x: end.center.x + Math.cos(angle) * (end.radius - .5),
        z: end.center.z + Math.sin(angle) * (end.radius - .5) };
      assert.ok(['asphalt', 'dirt'].includes(surfaceAt(rim)), `${end.id} rim paved`);
      assert.ok(!isInsideBuildingSolid(rim, 0), `${end.id} rim clear`);
      if (end.kind !== 'court') {
        const ring = { x: end.center.x + Math.cos(angle) * (end.radius + .8),
          z: end.center.z + Math.sin(angle) * (end.radius + .8) };
        assert.ok(curbHeightAt(ring) > 0 || surfaceAt(ring) === 'asphalt',
          `${end.id} sidewalk ring`);
      }
    }
  }
  const plans = createJunctionPlans(createLaneGraph());
  for (const end of DEAD_ENDS.filter(candidate => candidate.approach)) {
    const plan = plans.get(`turnaround:${end.approach}`);
    assert.ok(plan, `${end.id} turnaround plan`);
    assert.equal(plan.turn.approach, end.approach);
    assert.equal(plan.slow.length, 2, `${end.id} loops at both ends`);
    // The loop itself is paved and reverses the heading.
    for (let d = plan.turn.start; d <= plan.turn.end; d += .3)
      assert.equal(surfaceAt(sampleLane(plan.lane, d)), 'asphalt', end.id);
    const before = sampleLane(plan.lane, plan.turn.start - 1);
    const after = sampleLane(plan.lane, plan.turn.end + 1);
    assert.ok(before.dx * after.dx + before.dz * after.dz < -.9,
      `${end.id} heading reversed`);
    // No route-spanning gate from revisiting junctions on later legs.
    for (const gate of plan.gates) assert.ok(gate.exit - gate.enter < 60, end.id);
  }
});
test('gate requests start 28 m out so normal braking can reach the stop line',()=>{
 assert.equal(GATE_REQUEST_DISTANCE,28);
 const far=createJunctionControl(),active=new Map([['a',gate.enter-28.1]]);
 far.step([request('a',1,1,gate.enter-28.1)],active,1/60);
 assert.equal(far.snapshot().owners.length,0);
 const near=createJunctionControl();active.set('a',gate.enter-28);
 near.step([request('a',1,1,gate.enter-28)],active,1/60);
 assert(near.owns('a','junction'));
});

test('F148 shared junction geometry: footprint edge, vehicle-size stop, height',()=>{
 // Avenue carriage half 6.5 m: conflict entry/exit 6.5 m from node.
 const strips=[{dx:0,dz:1,halfWidth:6.5}];
 assert.equal(conflictStripDistance({x:0,z:-4.875},{dx:-1,dz:0},{x:0,z:0},strips,-1),6.5);
 assert.equal(conflictStripDistance({x:0,z:-4.875},{dx:-1,dz:0},{x:0,z:0},strips,1),6.5);
 // Ordinary car keeps 3.4 m centre stop; a bus stops farther back
 // so its front stays behind the painted line (entry - .5 m).
 assert.equal(gateStopOffset(2.1),3.4);
 assert.ok(Math.abs(gateStopOffset(4.62)-5.12)<1e-9);
 // Oriented footprints: perpendicular overlap is real, a deck
 // 4 m above the road underneath is height-separated.
 const car={x:0,z:0,yaw:Math.PI/2,halfWidth:.9,halfLength:2.1,y:1,halfHeight:.8};
 const cross={x:2,z:0,yaw:0,halfWidth:.9,halfLength:2.1,y:1,halfHeight:.8};
 assert.ok(boxPenetration(car,cross)>0);
 assert.equal(boxPenetration(car,{...cross,y:5}),0);
 // Path corridor: an oncoming queue beside the turning path is no
 // front blocker; a car in the own lane ahead is.
 const turnPath=[{x:0,z:-1.6},{x:-4.9,z:-1.6},{x:-4.9,z:6}];
 const oncoming={x:-9.9,z:1.6,yaw:Math.PI/2,halfWidth:1,halfLength:2.1};
 assert.equal(obstaclePathGap(turnPath,.9,oncoming),undefined);
 const ahead={x:-9.9,z:-1.6,yaw:-Math.PI/2,halfWidth:1,halfLength:2.1};
 assert.ok(obstaclePathGap([{x:0,z:-1.6},{x:-20,z:-1.6}],.9,ahead)>7);
});

test('F148 reservation held until the complete vehicle clears the exit',()=>{
 const c=createJunctionControl(),active=new Map([['bus',15],['next',15]]);
 const bus={actor:'bus',serial:1,gate:{...gate,priority:2},progress:15,
   exitOpen:true,commitDistance:gateStopOffset(4.62),clearance:4.62+.5};
 c.step([bus],active,1/60);
 assert(c.owns('bus','junction'));
 active.set('bus',gate.exit+4);
 c.step([request('next',2,1)],active,1/60);
 assert(c.owns('bus','junction'),'rear still in footprint at exit+4');
 active.set('bus',gate.exit+5.2);
 c.step([request('next',2,1)],active,1/60);
 assert(c.owns('next','junction'),'released after full clearance');
});
