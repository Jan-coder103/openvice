import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGES, DISTRICT_BUILDINGS, ISLAND_SECTIONS, ISLAND_BOUNDS, buildIslandMesh,
  sampleLocalRoads, surfaceAt, curbHeightAt, isInsideBuildingSolid } from '../src/world/island.ts';
import { EAST_ISLAND, EAST_SHORE, RURAL_ROADS, eastNorthShore, eastSouthShore,
  eastRoadCenter, ruralRoadCenter } from '../src/world/east-island.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';
import { createLaneGraph, sampleLane } from '../src/traffic/lanes.ts';
import { createJunctionPlans } from '../src/traffic/junctions.ts';

const intersects=(a,b)=>a.min.x<b.max.x && a.max.x>b.min.x && a.min.z<b.max.z && a.max.z>b.min.z;
const cell=(x,z)=>({min:{x,z},max:{x:x+20,z:z+20}});

test('F098 the new land is 800 by 598 m and separated by a continuous causeway',()=>{
  const length=ISLAND_SECTIONS.at(-1)[0]-ISLAND_SECTIONS[0][0];
  const width=sections=>Math.max(...sections.map(a=>a.at(-1)-a.at(-2)));
  assert.equal(EAST_ISLAND.east-EAST_ISLAND.west,length);
  assert.equal(width(EAST_SHORE),2*Math.max(...ISLAND_SECTIONS.map(([, ,bay,ocean])=>ocean-bay)));
  assert.deepEqual(BRIDGES[0].to,{x:-455,z:113});
  assert.equal(BRIDGES[1].to.x,EAST_ISLAND.west);
  for(let x=401;x<=EAST_ISLAND.roadEnd;x+=.5) {
    const z=eastRoadCenter(x);
    assert.equal(surfaceAt({x,z}), 'asphalt');
  }
  assert.equal(surfaceAt({x:480,z:-110}),'water');
  assert.equal(buildIslandMesh(cell(480,-110)).collider,null);
  assert.ok(buildIslandMesh(cell(540,-160)).collider);
  assert.ok(buildIslandMesh(cell(560,-160)).collider);
  for (const [x,n,s] of EAST_SHORE) {
    assert.ok(x>ISLAND_BOUNDS.min.x && x<ISLAND_BOUNDS.max.x && n>ISLAND_BOUNDS.min.z && s<ISLAND_BOUNDS.max.z);
    assert.equal(eastNorthShore(x),n);
    assert.equal(eastSouthShore(x),s);
  }
});

test('F099 rural streets meet the spine and carry valid local routes',()=>{
  const graph=createLaneGraph(), plans=createJunctionPlans(graph);
  for (const x of RURAL_ROADS.crossings) {
    const centers=sampleLocalRoads(x);
    for(const z of [centers[0],eastRoadCenter(x),centers[1]]) {
      assert.equal(surfaceAt({x,z}),'asphalt');
      assert.equal(curbHeightAt({x,z}),0);
    }
    assert.ok(plans.get('boulevard:east:0').gates.some(gate=>gate.id.startsWith(`rural-crossing:${x}/`)));
  }
  const lanes=graph.lanes.filter(lane=>lane.id.startsWith('rural-') && lane.kind==='local');
  assert.equal(lanes.length,4);
  for (const lane of lanes) {
    assert.ok(lane.length>365);
    for(let d=0;d<lane.length;d+=3) assert.equal(surfaceAt(sampleLane(lane,d)),'asphalt');
  }
});

test('F099 eight rural houses have supported paths while the prison and downtown remain free of infill',()=>{
  const houses=DISTRICT_BUILDINGS.filter(p=>p.id.startsWith('east-rural-house-'));
  assert.equal(houses.length,8);
  assert.ok(houses.every(plot=>plot.bounds.max.x<EAST_ISLAND.ruralEnd&&!intersects(plot.bounds,EAST_ISLAND.prisonReserve)));
  for(const plot of houses) {
    assert.ok(isInsideBuildingSolid(plot.center,0),plot.id);
    const x=plot.center.x, z=ruralRoadCenter(x,plot.side);
    assert.equal(surfaceAt({x,z}),'asphalt');
    const pathZ=(plot.approach[0].z+plot.approach[3].z)/2;
    assert.equal(surfaceAt({x,z:pathZ}),'concrete',plot.id);
  }
  const plants=createVegetationPlanner('island-v1');
  const rural={min:{x:620,z:-410},max:{x:1020,z:30}};
  const result=plants(rural);
  assert.ok(result.length>50 && result.length<300, `rural plant count ${result.length}`);
  assert.deepEqual(result,plants(rural));
  assert.ok(result.every(plant=>!intersects(plant.clearance,EAST_ISLAND.prisonReserve)));
  assert.deepEqual(plants({min:{x:EAST_ISLAND.downtownStart,z:-550},max:{x:1360,z:105}}),[]);
});
