import test from 'node:test';
import assert from 'node:assert/strict';
import {createLaneGraph,sampleLane} from '../src/traffic/lanes.ts';
import {EAST_ISLAND} from '../src/world/east-island.ts';
import {sampleIsland,surfaceAt,ISLAND_PLACEMENT_GRID_SIZE} from '../src/world/island.ts';

test('F035 directed road and bridge lanes share exact endpoints across both tile axes',()=>{
 const graph=createLaneGraph();
 assert.equal(graph.lanes.filter(lane=>lane.kind==='boulevard').length,4);
 assert.equal(graph.lanes.filter(lane=>lane.kind==='local').length,20);
 assert.equal(graph.lanes.filter(lane=>lane.kind==='connector').length,48);
 let seams=0;
 for(const lane of graph.lanes) {
  for(const [i,edge] of lane.edges.entries()) {
   assert.equal(graph.getEdge(edge.id),edge);
   const midpoint=sampleLane(lane,(edge.start+edge.end)/2);
   assert.equal(edge.tile,`${Math.floor(midpoint.x/ISLAND_PLACEMENT_GRID_SIZE)},${Math.floor(midpoint.z/ISLAND_PLACEMENT_GRID_SIZE)}`);
   assert(['asphalt','concrete'].includes(surfaceAt(midpoint)),edge.id);
   for(const axis of ['x','z']){
    const lower=Math.min(edge.from[axis],edge.to[axis]), upper=Math.max(edge.from[axis],edge.to[axis]);
    assert((Math.floor((lower+1e-7)/ISLAND_PLACEMENT_GRID_SIZE)+1)*ISLAND_PLACEMENT_GRID_SIZE>=upper-1e-7,edge.id);
   }
   const next=lane.edges[i+1];
   assert.equal(edge.next,next?.id??null);
   if(next){
    assert.equal(edge.to,next.from);
    assert.equal(edge.end,next.start);
    if(edge.tile!==next.tile)seams++;
   }
  }
 }
 assert(seams>300);
 for(const side of ['east','west']){
  const lane=graph.lanes.find(l=>l.id===`boulevard:${side}:1`);
  const start=sampleLane(lane,0), end=sampleLane(lane,lane.length);
  assert.equal(start.x,side==='east'?-455:EAST_ISLAND.roadEnd);
  assert.equal(end.x,side==='east'?EAST_ISLAND.roadEnd:-455);
  const edge=lane.edges.find(e=>e.from.x===0);
  const mid=sampleLane(lane,edge.start);
  assert.equal(Math.sign(mid.z-sampleIsland(mid.x).spine),side==='east'?1:-1);
 }
 const another=createLaneGraph();
 assert.deepEqual(another.lanes,graph.lanes);
 assert.deepEqual(another.crossings,graph.crossings);
});

test('F035 maps physical cross-street encounters without assigning right of way',()=>{
 const graph=createLaneGraph();
 assert(graph.crossings.some(c=>[c.a.lane,c.b.lane].some(id=>id.startsWith('boulevard:'))));
 assert(graph.crossings.some(c=>[c.a.lane,c.b.lane].some(id=>id.startsWith('link:'))));
 for(const crossing of graph.crossings) for(const side of [crossing.a,crossing.b]){
  const lane=graph.lanes.find(l=>l.id===side.lane);
  const p=sampleLane(lane,side.distance);
  assert(Math.hypot(p.x-crossing.position.x,p.z-crossing.position.z)<1e-6);
 }
});
