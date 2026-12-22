import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLaneGraph } from '../src/traffic/lanes.ts';
import { createJunctionPlans } from '../src/traffic/junctions.ts';
import { createNavigationGraph } from '../src/traffic/navigation.ts';
import { authoredArrowPaths, customArrowPaths, buildArrowGeometry } from '../src/debug/traffic-arrows.ts';
import { outgoingTrafficLanes } from '../src/editor/roads.ts';

test('authored overlay covers only actual lane paths and accepted decision turns', () => {
  const graph = createLaneGraph(), nav = createNavigationGraph(createJunctionPlans(graph,false,true));
  const paths = authoredArrowPaths(graph.lanes, nav);
  const links = graph.lanes.flatMap(l => nav.decisions(l.id).flatMap(d => d.links));
  assert.equal(paths.filter(p => p.kind === 'lane').length, graph.lanes.length);
  assert.equal(paths.length, graph.lanes.length + links.length);
  assert.equal(paths.filter(p => p.kind === 'around').length, links.filter(l => l.continuation.direction === 'around').length);
  assert(paths.some(p => p.kind === 'turn'));
  const mesh = buildArrowGeometry(paths, () => .06);
  assert(mesh.positions.length > 0 && mesh.positions.length % 9 === 0);
  assert(mesh.positions.every(Number.isFinite));
  assert.equal(mesh.positions.length, mesh.colors.length);
});

test('arrowhead points in traffic direction; geometry follows custom heights and excludes water', () => {
  const path = {kind:'lane', points:[{x:0,z:0},{x:8,z:0}]};
  const g = buildArrowGeometry([path], p => p.x/4);
  assert.equal(g.positions.length, 27); // two ribbon triangles + arrowhead
  const tip = g.positions.slice(-9,-6), left = g.positions.slice(-6,-3), right = g.positions.slice(-3);
  assert(tip[0] > left[0] && tip[0] > right[0]);
  for(let i=0;i<g.positions.length;i+=3) assert(Math.abs(g.positions[i+1]-g.positions[i]/4-.13)<1e-6);
  assert.equal(buildArrowGeometry([path], () => null).positions.length,0);
});

test('custom overlay and cars share onward-only choices, with reverse at dead ends', () => {
  function lane(id,from,to,points) {return {id,from,to,road:0,points,length:8,offsets:[0,8]};}
  const a=lane('a','1','2',[{x:0,z:0},{x:8,z:0}]), b=lane('b','2','1',[{x:8,z:1},{x:0,z:1}]), c=lane('c','2','3',[{x:9,z:0},{x:9,z:8}]);
  const network={lanes:[a,b,c],next:new Map([['1',[a]],['2',[b,c]]])};
  assert.deepEqual(outgoingTrafficLanes(network,a),[c]);
  assert.deepEqual(outgoingTrafficLanes(network,b),[a]);
  const paths=customArrowPaths(network);
  assert.deepEqual(paths.map(p=>p.kind),['lane','lane','lane','turn','around']);
  assert.deepEqual(paths[3].points.map(({x,z})=>({x,z})),[{x:8,z:0},{x:9,z:0}]);
});
