import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBrush, clearGround, createEditHistory, createIslandDraft, heightOnLand, islandJSON,
  loadIsland, MAP_KEY, readIslandJSON, saveIsland, surface } from '../src/editor/map.ts';
import { buildRoadNetwork, laneAt, sampleRoad, snapRoadEndpoint } from '../src/editor/roads.ts';
import { buildCustomTerrain, customPlants, propFootprintClear } from '../src/editor/terrain.ts';
import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';

const f=(x,z)=>({x,z});
function island(){
  const m=createIslandDraft(123);for(const x of [-52,-26,0,26,52])applyBrush(m,f(x,0),37,'land');return m;
}
test('F075 water is the initial canvas; materials and elevation cannot paint past the land mask',()=>{
  const map=createIslandDraft(123), outside=f(38,30);
  assert.ok(map.land.every(v=>v===0));
  applyBrush(map,f(0,0),24,'land');
  const inside=f(0,0);
  const old=heightOnLand(map,inside);
  applyBrush(map,inside,32,'grass');applyBrush(map,inside,32,'raise');
  assert.equal(surface(map,inside),'grass');
  assert.ok(heightOnLand(map,inside)>old);
  assert.equal(surface(map,outside),'water');
  assert.equal(heightOnLand(map,outside),null);
  applyBrush(map,outside,18,'asphalt');applyBrush(map,outside,20,'raise');
  assert.equal(surface(map,outside),'water');
  map.spawn=inside;
  applyBrush(map,inside,6,'erase');
  assert.equal(surface(map,inside),'water');
  assert.equal(map.spawn,null);
});
test('F075 versioned JSON round-trips with isolated storage, limits and undo/redo',()=>{
  const map=island(), history=createEditHistory(), disk=new Map([['openvice.progress','original']]);
  const storage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
  map.spawn=f(0,0);history.remember(map);applyBrush(map,f(0,0),9,'erase');
  const prior=history.undo(map);
  assert.ok(clearGround(prior,prior.spawn));
  assert.equal(history.redo(prior).spawn,null);
  saveIsland(storage,prior);assert.deepEqual(loadIsland(storage),prior);
  assert.equal(disk.get('openvice.progress'),'original');
  assert.ok(disk.get(MAP_KEY));
  assert.throws(()=>readIslandJSON(islandJSON({...prior,version:2})),/format/);
  assert.throws(()=>readIslandJSON(islandJSON({...prior,props:[{kind:'arbitrary',point:f(0,0),yaw:0}]})),/prop/);
  assert.throws(()=>readIslandJSON(islandJSON({...prior,heights:[]})),/array/);
  assert.throws(()=>readIslandJSON(' '.repeat(510000)),/large/);
});
test('F075 side-street snaps split a real Bézier main road into directional connected lanes',()=>{
  const map=island();
  const main={kind:'main',points:[f(-48,0),f(-12,-1),f(18,3),f(48,0)]};
  map.roads.push(main);
  assert.ok(sampleRoad(main).some(p=>p.x===-12&&p.z===-1));
  const snapped = snapRoadEndpoint(map.roads,f(0,2),'side');
  assert.notDeepEqual(snapped,f(0,2));
  map.roads.push({kind:'side',points:[f(4,23),snapped]});
  const net=buildRoadNetwork(map);
  assert.equal(net.roads.filter(r=>r.error).length,0);
  assert.equal(net.lanes.length,6);
  assert.ok(net.lanes.some(l=>l.road===1 && (net.next.get(l.to)??[]).some(n=>n.road===0&&n.to!==l.from)));
  assert.equal(net.loose.length,3);
  assert.ok(Number.isFinite(laneAt(net.lanes[0],5).yaw));
  map.roads.push({kind:'side',points:[f(0,0),f(0,-80)]});
  assert.match(buildRoadNetwork(map).roads.at(-1).error,/land/);
});
test('F075 seeded lasso is reproducible and never populates water or props',()=>{
  const map=island();
  map.regions.push({density:2,points:[f(-40,-31),f(40,-31),f(40,26),f(-40,26)]});
  map.props.push({kind:'house',point:f(0,0),yaw:.8});
  assert.ok(propFootprintClear(map,map.props[0]));
  const plants=customPlants(map,buildRoadNetwork(map));
  assert.ok(plants.length>10);
  assert.equal(plants.some(p=>surface(map,p.origin)==='water'),false);
  assert.deepEqual(plants,customPlants(readIslandJSON(islandJSON(map)),buildRoadNetwork(map)));
  map.regions[0].density=3;
  assert.ok(customPlants(map,buildRoadNetwork(map)).length>plants.length);
});
test('F075 raised render tiles and Rapier share the same heights on the authored start',async()=>{
  await initializePhysicsDependency();
  const map=island();const p=f(1.3,1.3);
  for(let i=0;i<4;i++)applyBrush(map,p,7,'raise');
  const y=heightOnLand(map,p), terrain=buildCustomTerrain(map);
  assert.ok(y>.8);
  assert.ok(terrain.positions.length && terrain.collider.indices.length && terrain.vehicleBarrier.indices.length);
  const physics=createPhysicsSimulation(1/60);
  try{
    physics.createStaticTriangleMesh(terrain.collider);
    const walker=physics.createCharacter({...p,y:y+2},{x:.35,y:.9,z:.35});
    for(let i=0;i<90;i++)physics.step();
    assert.ok(Math.abs(physics.getPose(walker).position.y - y-.9)<.19);
  }finally{physics.dispose();}
});

test('F075 same-level crossing adds a shared junction when neither spline ends there',()=>{
  const map=island();
  map.roads=[{kind:'main',points:[f(-37,0),f(37,0)]},{kind:'side',points:[f(0,-24),f(0,24)]}];
  const net=buildRoadNetwork(map);
  const junction=net.next.get('0:0');
  assert.equal(junction.length,4);
  assert.equal(net.loose.length,4);
  assert.ok(junction.some(l=>l.road===0)&&junction.some(l=>l.road===1));
});
