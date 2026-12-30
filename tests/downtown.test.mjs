import {BUS_SHELTERS,BUS_PAD_HALF_WIDTH,BUS_PAD_HALF_DEPTH} from '../src/world/bus-stops.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONSTRUCTION } from '../src/world/construction.ts';
import { DOWNTOWN, downtownSignalIds } from '../src/world/downtown.ts';
import { eastRoadCenter } from '../src/world/east-island.ts';
import { surfaceAt, curbHeightAt, CURB_HEIGHT, buildIslandMesh } from '../src/world/island.ts';
import { createLaneGraph, sampleLane } from '../src/traffic/lanes.ts';
import { createJunctionPlans } from '../src/traffic/junctions.ts';
import { createSignalControl, createSignalHeads, signalMovement } from '../src/traffic/signals.ts';
import { getSignalInspection } from '../src/traffic/residency.ts';

const graph=createLaneGraph(),plans=createJunctionPlans(graph);

test('F102 twenty dry blocks connect to the boulevard grid without using future lots',()=>{
  assert.equal(DOWNTOWN.blocks.length,20);
  const ids=new Set(DOWNTOWN.blocks.map(b=>b.id));
  assert.equal(ids.size,20);
  assert(Object.values(DOWNTOWN.reservations).flat().every(id=>ids.has(id)));
  const builtParcels=new Set([...DOWNTOWN.reservations.skyline,DOWNTOWN.reservations.civicSquare,
    DOWNTOWN.reservations.pocketPark,DOWNTOWN.reservations.diner,DOWNTOWN.reservations.recordShop,DOWNTOWN.reservations.parkingDeck,DOWNTOWN.reservations.courthouse]);
  const cityWorksite=CONSTRUCTION.find(site=>site.id==='city').bounds;
  for(const {min,max,id} of DOWNTOWN.blocks)
    for(let x=min.x;x<=max.x;x+=2) for(let z=min.z;z<=max.z;z+=2){
      const finish=surfaceAt({x,z});
      const worksite = x>=cityWorksite.min.x && x<=cityWorksite.max.x && z>=cityWorksite.min.z && z<=cityWorksite.max.z;
      const shelterPad=BUS_SHELTERS.some(s=>{
        const u=x-s.x,v=z-s.z,c=Math.cos(s.yaw),n=Math.sin(s.yaw);
        return Math.abs(u*c-v*n)<=BUS_PAD_HALF_WIDTH&&Math.abs(u*n+v*c)<=BUS_PAD_HALF_DEPTH;
      });
      assert.ok(finish==='grass'||((builtParcels.has(id)||shelterPad)&&['concrete','asphalt'].includes(finish))
        ||(worksite&&['concrete','dirt'].includes(finish)),id);
    }
  for(const x of DOWNTOWN.crossStreets)
    for(let z=DOWNTOWN.avenues[0].z;z<=DOWNTOWN.avenues.at(-1).z;z++)
      assert.equal(surfaceAt({x,z}),'asphalt',`${x}/${z}`);
  const shore=DOWNTOWN.waterfrontAccess;
  for(let z=shore.min.z;z<=shore.max.z;z+=2)
    assert.ok(['grass','sand','concrete','wood','asphalt'].includes(surfaceAt({x:(shore.min.x+shore.max.x)/2,z})));
  const links=graph.lanes.filter(l=>l.id.startsWith('downtown-'));
  assert.equal(links.length,20);
  for(const lane of links)
    for(let d=.05;d<lane.length;d+=1) assert.equal(surfaceAt(sampleLane(lane,d)),'asphalt',lane.id);
  for(const x of DOWNTOWN.crossStreets)
    for(const road of ['boulevard',...DOWNTOWN.avenues.map(a=>a.id)])
      assert([...plans.values()].some(p=>p.gates.some(g=>g.id===`downtown-cross:${x}/${road}`)));
  assert([...plans.values()].some(p=>p.turn&&p.gates.some(g=>g.id.startsWith('downtown-cross:'))));
});
test('F102 marked boulevard crossings drop real curbs while the neighboring pavements stay raised',()=>{
  for(const x of DOWNTOWN.crossStreets) for(const side of [-1,1]){
    const stripeX=x+side*(DOWNTOWN.crossHalfWidth+DOWNTOWN.sidewalkWidth*.72);
    for(const curb of [-1,1]){
      const z=eastRoadCenter(stripeX)+curb*12;
      assert.equal(surfaceAt({x:stripeX,z}),'concrete');
      assert.equal(curbHeightAt({x:stripeX,z}),0);
      assert.equal(curbHeightAt({x:stripeX+side*2.7,z:eastRoadCenter(stripeX+side*2.7)+curb*12}),CURB_HEIGHT);
    }
    const bounds={min:{x:Math.floor(stripeX/20)*20,z:Math.floor(eastRoadCenter(stripeX)/20)*20}};
    bounds.max={x:bounds.min.x+20,z:bounds.min.z+20};
    const mesh=buildIslandMesh(bounds);
    assert.ok(mesh.collider);
    assert.ok(mesh.positions.some((p,i)=>i%3===1&&Math.abs(p-.057)<.00001),'paint in the same streamed cell');
  }
});
test('F102 three junctions have four sidewalk heads each with real stop positions',()=>{
  const heads=createSignalHeads(graph,plans).filter(h=>downtownSignalIds.includes(h.junction));
  assert.equal(heads.length,12);
  assert.equal(new Set(heads.map(h=>h.id)).size,12);
  const control=createSignalControl();
  for(const id of downtownSignalIds){
    const group=heads.filter(h=>h.junction===id);
    assert.equal(group.length,4);
    assert.ok(group.every(h=>curbHeightAt(h)>0&&h.stops.every(s=>surfaceAt(s)==='asphalt')));
    for(const p of plans.values())for(const gate of p.gates)if(gate.id===id){
      const point=sampleLane(p.lane,gate.enter-.5);
      assert(group.some(h=>h.movement===signalMovement(point.dx,point.dz)&&h.stops.some(s=>Math.hypot(s.x-point.x,s.z-point.z)<.24)),p.lane.id);
    }
  }
  for(let i=0;i<60*15;i++)control.step(1/60,new Set());
  for(const id of downtownSignalIds)assert.equal(control.color(id,'main'),'green');
  assert.equal(getSignalInspection('downtown').candidates.length,2);
});
