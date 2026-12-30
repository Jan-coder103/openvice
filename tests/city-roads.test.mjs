import test from 'node:test';
import assert from 'node:assert/strict';
import { createCity, cityJSON, readCityJSON, createCityHistory, cityTilesPerSide, expandRle } from '../src/editor/city.ts';
import { ROAD_PROFILES, roadProfile, edgePath, curvedPath, simplifyPath, roadHalf } from '../src/editor/city-road-profiles.ts';
import { planRoads, planUpgrade, planRemoveRoad, roadFurniture, suppressRoadFurniture, snapRoadPoint, gridRoadPaths, cityLaneGraph, roadRoute, roadDeckY, createCitySignalControl } from '../src/editor/city-road-network.ts';
import { buildCityRoadMesh } from '../src/editor/city-road-mesh.ts';
import { compileChunk } from '../src/editor/city-compiler.ts';
import { cityGround, legacyTestIsland } from '../src/editor/city-view-data.ts';
import { createIslandDraft, applyBrush } from '../src/editor/map.ts';
import { migrateIslandDraft } from '../src/editor/city.ts';
import { chooseConnection } from '../src/traffic/connections.ts';
import { FINISH } from '../src/world/surface-finish.ts';
import RAPIER from '@dimforge/rapier3d-compat';

const P=(x,z)=>({x,z});
function flatCity(name='Road test',water=false){
  const doc=createCity(512,name,123,'city-road-'+name.toLowerCase().replace(/ /g,'-'));
  for(let tz=0;tz<cityTilesPerSide(doc);tz++)for(let tx=0;tx<cityTilesPerSide(doc);tx++){
    const grid=[];
    for(let z=0;z<16;z++)for(let x=0;x<16;x++){const wx=(tx*16+x+.5)*4-256,v=water&&Math.abs(wx)<20?0:2;
      if(grid.at(-2)===v)grid[grid.length-1]++;else grid.push(v,1);}
    doc.tiles.push({tx,tz,surfaces:grid,heights:Array(289).fill(.25)});
  }
  return doc;
}
function apply(doc,h,plan){assert.equal(plan.error,null,plan.error);assert.ok(plan.ops.length>0);doc.nextId=Math.max(doc.nextId,plan.nextId);h.commit(doc,plan.ops);return plan;}
const build=(doc,h,paths,id='local')=>apply(doc,h,planRoads(doc,paths,id));
const entities=doc=>({nodes:[...doc.roadNodes].sort((a,b)=>a.id.localeCompare(b.id)),edges:[...doc.roadEdges].sort((a,b)=>a.id.localeCompare(b.id)),props:[...doc.placements].sort((a,b)=>a.id.localeCompare(b.id))});
function assertTopology(doc){
  const ns=new Map(doc.roadNodes.map(n=>[n.id,n]));
  for(const e of doc.roadEdges){assert.deepEqual(e.points[0],ns.get(e.from).point);assert.deepEqual(e.points.at(-1),ns.get(e.to).point);}
  assert.deepEqual(entities(doc),entities(readCityJSON(cityJSON(doc))));
}
test('F136 all eight road profiles author real distinct geometry and legal directed car/foot lanes',()=>{
  for(const p of ROAD_PROFILES){
    const doc=flatCity(p.id,p.bridge),h=createCityHistory();
    build(doc,h,[[P(-70,0),P(70,0)]],p.id);assertTopology(doc);
    const edge=doc.roadEdges[0],g=cityLaneGraph(doc),mesh=buildCityRoadMesh(doc);
    assert.equal(g.lanes.length,p.forward+p.backward,p.id);
    assert.equal(g.lanes.filter(l=>l.direction===1).length,p.forward);
    assert.equal(g.lanes.filter(l=>l.direction===-1).length,p.backward);
    assert.equal(g.foot.length,p.sidewalk>0||p.id==='path'?2:0);
    assert.ok(mesh.positions.length>0);assert.ok(mesh.collider.indices.length>0);
    if(p.bridge){assert.equal(edge.grade,1);assert.ok(edge.deckHeight>4);assert.ok(roadDeckY(doc,roadRoute(edge),70,P(0,0))>4);}
    if(p.lamps&&p.sidewalk>0)assert.ok(doc.placements.some(p=>p.role==='road-fixture'));
    const solid=[];for(let i=0;i<mesh.positions.length;i+=9)if(mesh.finish[i/3]!==FINISH.plain)solid.push(...mesh.positions.slice(i,i+9));
    assert.deepEqual(solid,Array.from(mesh.collider.vertices),'visible solid faces match collision; markings excluded');
    const before=entities(doc);h.undo(doc);assert.equal(doc.roadEdges.length,0);assert.equal(doc.placements.length,0);h.redo(doc);assert.deepEqual(entities(doc),before);
  }
});
test('F136 T/X joins across tile seam split exact centreline, retain first edge ID, legal shared directed turns',()=>{
  const doc=flatCity('Cross'),h=createCityHistory();
  build(doc,h,[[P(-60,0),P(60,0)]]);const old=doc.roadEdges[0].id;
  build(doc,h,[[P(0,-60),P(0,60)]]);assert.equal(doc.roadEdges.length,4);assert.equal(doc.roadNodes.length,5);assertTopology(doc);
  assert.ok(doc.roadEdges.some(e=>e.id===old));
  const cross=doc.roadNodes.find(n=>n.point.x===0&&n.point.z===0);
  assert.equal(doc.roadEdges.filter(e=>e.from===cross.id||e.to===cross.id).length,4);
  const graph=cityLaneGraph(doc),incoming=graph.lanes.find(l=>l.to===cross.id);
  assert.equal(graph.next.get(incoming.id).length,3);assert.ok(chooseConnection(graph.next.get(incoming.id),2,3));
  assert.ok(graph.turns.every(t=>t.points.length===3&&t.node));
  build(doc,h,[[P(32,-40),P(32,0)]]);
  const t=doc.roadNodes.find(n=>n.point.x===32&&n.point.z===0);
  assert.equal(doc.roadEdges.filter(e=>e.from===t.id||e.to===t.id).length,3);assertTopology(doc);
  const middle=compileChunk(doc,4,4);assert.ok(middle.roadEdges.length>=2);
});
test('F136 grid transaction, curve/freehand shape, independent snap and one undo for whole grid',()=>{
  const doc=flatCity('Grid'),h=createCityHistory();
  const a=P(-40,-40),b=P(40,40),paths=gridRoadPaths(a,b,40);
  assert.equal(paths.length,6);build(doc,h,paths);assert.equal(doc.roadNodes.length,9);assert.equal(doc.roadEdges.length,12);assertTopology(doc);
  const before=entities(doc);h.undo(doc);assert.equal(doc.roadEdges.length,0);h.redo(doc);assert.deepEqual(entities(doc),before);
  const none={grid:false,angle:false,length:false,roads:false},p=P(5.3,1.1);
  assert.deepEqual(snapRoadPoint(doc,p,null,none).point,p);
  assert.deepEqual(snapRoadPoint(doc,p,null,{...none,grid:true}).point,P(4,0));
  assert.equal(snapRoadPoint(doc,P(6,1),null,{...none,roads:true}).point.z,0);
  const angle=snapRoadPoint(doc,P(20,2),P(0,0),{...none,angle:true});assert.equal(angle.point.z,0);
  const len=snapRoadPoint(doc,P(18,0),P(0,0),{...none,length:true});assert.equal(len.point.x,20);
  const curve=curvedPath(P(-100,90),P(0,125),P(100,90));
  build(doc,h,[curve]);assert.deepEqual(doc.roadEdges.at(-1).points,curve);
  const raw=Array.from({length:60},(_,i)=>P(-90+i*3,-100+6*Math.sin(i/10)));
  const simplified=simplifyPath(raw,.8);assert.ok(simplified.length<raw.length);
  build(doc,h,[simplified],'gravel');assertTopology(doc);
});
test('F136 upgrades preserve alignment/IDs, reversible one-way, furniture suppression and parcel safety',()=>{
  const doc=flatCity('Upgrade'),h=createCityHistory();build(doc,h,[[P(-70,0),P(70,0)]]);
  const edge=structuredClone(doc.roadEdges[0]),id=edge.id,fixtures=doc.placements.filter(p=>p.role==='road-fixture');assert.ok(fixtures.length>2);
  h.commit(doc,suppressRoadFurniture(doc,fixtures[0]));assert.ok(!doc.placements.some(p=>p.id===fixtures[0].id));
  assert.ok(!roadFurniture(doc,doc.roadEdges,doc.roadNodes).some(p=>p.id===fixtures[0].id));
  apply(doc,h,planUpgrade(doc,id,'avenue',false));assert.equal(doc.roadEdges[0].id,id);assert.deepEqual(doc.roadEdges[0].points,edge.points);
  assert.equal(doc.roadEdges[0].from,edge.from);assert.equal(cityLaneGraph(doc).lanes.length,4);
  apply(doc,h,planUpgrade(doc,id,'one-way-two',false));assert.equal(cityLaneGraph(doc).lanes.every(l=>l.direction===1),true);
  apply(doc,h,planUpgrade(doc,id,'one-way-two',true));assert.equal(doc.roadEdges[0].from,edge.to);assert.equal(doc.roadEdges[0].to,edge.from);
  assert.ok(cityLaneGraph(doc).lanes.every(l=>l.from===edge.to));
  doc.zones.push({id:'z',kind:'residential',density:1,points:[P(-10,10),P(10,10),P(10,22)]});
  doc.parcels.push({id:'parcel',zoneId:'z',points:[P(-10,10),P(10,10),P(10,22)],accessEdgeId:id,placementId:null,pinned:true});
  assert.match(planRemoveRoad(doc,id).error,/parcel/);assert.match(planUpgrade(doc,id,'path',false).error,/parcel/);
  const before=entities(doc);assert.match(planRoads(doc,[[P(0,-50),P(0,7)]],'local').error,/parcel|short|close/);assert.deepEqual(entities(doc),before);
});
test('F136 bridge crossings are grade separated, dry ramps and steep/conflict rejection atomic',()=>{
  const doc=flatCity('Grade'),h=createCityHistory();
  build(doc,h,[[P(0,-80),P(0,80)]]);const first=doc.roadEdges[0].id;
  build(doc,h,[[P(-70,0),P(70,0)]],'bridge');assert.equal(doc.roadEdges.length,2);assert.equal(doc.roadNodes.length,4);
  assert.equal(doc.roadEdges[0].id,first);assert.ok(!cityLaneGraph(doc).turns.some(t=>t.from.includes(first)&&t.to.includes(doc.roadEdges[1].id)));
  assert.match(planRoads(doc,[[P(-12,30),P(12,30)]],'bridge').error,/ramp|short/);
  const before=entities(doc);assert.match(planRoads(doc,[[P(3,-80),P(3,80)]],'local').error,/overlap|clearance/);
  assert.match(planRoads(doc,[[P(0,-80),P(0,80)]],'local').error,/overlap/);assert.deepEqual(entities(doc),before);
  const wet=flatCity('Wet',true);assert.match(planRoads(wet,[[P(-60,0),P(60,0)]],'local').error,/dry/);
  const steep=flatCity('Steep');for(const t of steep.tiles)for(let z=0;z<=16;z++)for(let x=0;x<=16;x++)t.heights[z*17+x]=.25+Math.max(0,Math.min(16,(t.tx*16+x)*4-256));
  assert.match(planRoads(steep,[[P(-50,0),P(50,0)]],'local').error,/steep/);
  const protectedCity=flatCity('Protected');protectedCity.placements.push({id:'house',assetId:'legacy:house',point:P(0,5),yaw:0,scale:1,origin:'manual',parcelId:null,role:'static'});
  assert.match(planRoads(protectedCity,[[P(-50,0),P(50,0)]],'local').error,/Protected object/);
});
test('F136 real Rapier bridge surface supports ray and moving dynamic body over water; original migrated roads still round-trip',async()=>{
  const doc=flatCity('Physics',true),h=createCityHistory();build(doc,h,[[P(-70,0),P(70,0)]],'bridge');
  await RAPIER.init();const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try{
    const mesh=buildCityRoadMesh(doc);world.createCollider(RAPIER.ColliderDesc.trimesh(mesh.collider.vertices,mesh.collider.indices));world.step();
    for(const x of [-60,-25,0,25,60]){
      const ray=new RAPIER.Ray({x,y:20,z:0},{x:0,y:-1,z:0});const hit=world.castRay(ray,30,true);
      assert.ok(hit,'bridge collision at '+x);assert.ok(Math.abs((20-hit.timeOfImpact)-roadDeckY(doc,roadRoute(doc.roadEdges[0]),x+70,P(x,0)))<.12);
    }
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(-10,6,0));
    world.createCollider(RAPIER.ColliderDesc.ball(.35).setFriction(.3),rb);
    for(let i=0;i<100;i++)world.step();rb.setLinvel({x:3,y:0,z:0},true);
    for(let i=0;i<120;i++)world.step();
    assert.ok(rb.translation().y>4.5);assert.ok(rb.translation().x>-10);
  }finally{world.free();}
  const v1=createIslandDraft(9);applyBrush(v1,P(0,0),40,'land');v1.roads.push({kind:'main',points:[P(-20,0),P(20,0)]});
  const migrated=migrateIslandDraft(v1,'city-f136-legacy');assert.deepEqual(legacyTestIsland(migrated),v1);
});

test('F136 legacy imported crossing derives shared virtual connections without rewriting authored map',()=>{
  const map=createIslandDraft(10);applyBrush(map,P(0,0),40,'land');
  map.roads.push({kind:'main',points:[P(-25,0),P(25,0)]},{kind:'side',points:[P(0,-25),P(0,25)]});
  const doc=migrateIslandDraft(map,'city-f136-legacy-cross'),before=cityJSON(doc);
  const graph=cityLaneGraph(doc);assert.equal(graph.lanes.length,8);
  assert.ok(graph.lanes.some(l=>graph.next.get(l.id).length===3));
  assert.equal(cityJSON(doc),before);assert.deepEqual(legacyTestIsland(doc),map);
});

test('F136 avenue intersection derives actual signal approaches and shared non-conflicting phases',()=>{
  const doc=flatCity('Signals'),h=createCityHistory();
  build(doc,h,[[P(-80,0),P(80,0)]],'avenue');build(doc,h,[[P(0,-80),P(0,80)]],'local');
  const g=cityLaneGraph(doc);assert.equal(g.signals.size,1);const id=[...g.signals][0];
  assert.ok(g.gates.some(g=>g.movement==='main'));assert.ok(g.gates.some(g=>g.movement==='side'));
  const signal=createCitySignalControl(doc);
  for(let i=0;i<600;i++){assert.ok(!(signal.allows(id,'main')&&signal.allows(id,'side')));signal.step(.05,new Set());}
  assert.ok(doc.placements.some(p=>p.assetId==='traffic-light-5e5ae6'));
});

test('ground roads accept moderate longitudinal and lateral slopes, including junctions, while rejecting cliffs',()=>{
  const doc=flatCity('Moderate slope'),h=createCityHistory();
  for(const t of doc.tiles)for(let z=0;z<=16;z++)for(let x=0;x<=16;x++){
    const wx=(t.tx*16+x)*4-256,wz=(t.tz*16+z)*4-256;
    t.heights[z*17+x]=Math.max(.25,Math.min(62,30+.33*wx+.12*wz));
  }
  build(doc,h,[[P(-60,0),P(60,0)]]);
  build(doc,h,[[P(0,-50),P(0,50)]]);
  assert.equal(doc.roadEdges.length,4);assertTopology(doc);
  assert.equal(cityLaneGraph(doc).lanes.length,8);
  const old=entities(doc);h.undo(doc);assert.equal(doc.roadEdges.length,1);h.redo(doc);assert.deepEqual(entities(doc),old);
  const cliff=flatCity('Cross cliff');
  for(const t of cliff.tiles)for(let z=0;z<=16;z++)for(let x=0;x<=16;x++)
    t.heights[z*17+x]=Math.max(.25,Math.min(62,30+.7*((t.tz*16+z)*4-256)));
  const before=cityJSON(cliff),rejected=planRoads(cliff,[[P(-40,0),P(40,0)]],'local');
  assert.match(rejected.error,/cross-slope is too steep/);assert.deepEqual(rejected.ops,[]);assert.equal(cityJSON(cliff),before);
});

test('uneven road ribbon, curbs, markings and junctions conform to terrain triangles and share collision',async()=>{
  const doc=flatCity('Uneven terrain'),h=createCityHistory();
  for(const t of doc.tiles)for(let z=0;z<=16;z++)for(let x=0;x<=16;x++){
    const gx=t.tx*16+x,gz=t.tz*16+z,wx=gx*4-256,wz=gz*4-256;
    // Alternating ridges cross both diagonals and tile boundaries. The road
    // remains within the grade bounds, but interpolation of just the initial
    // road vertices buries portions of the old ribbon in this terrain.
    t.heights[z*17+x]=Math.max(.25,Math.min(62,24+.28*wx+.10*wz+((gx+gz)%2)*.33));
  }
  build(doc,h,[[P(-58,-1),P(58,1)]]);
  build(doc,h,[[P(0,-42),P(0,42)]]);
  const mesh=buildCityRoadMesh(doc);
  const solid=[];let tested=0;
  for(let i=0;i<mesh.positions.length;i+=9){
    const tri=mesh.positions.slice(i,i+9),kind=mesh.finish[i/3];
    if(kind!==FINISH.plain)solid.push(...tri);
    // Interior barycentric samples expose clipping/floating even if all
    // emitted vertices already have correct heights.
    const area=Math.abs((tri[3]-tri[0])*(tri[8]-tri[2])-(tri[6]-tri[0])*(tri[5]-tri[2]));
    if(area<1e-6)continue; // vertical curb faces
    for(const weights of [[.33,.33,.34],[.10,.45,.45],[.8,.1,.1]]){
      const [x,y,z]=[0,1,2].map(n=>weights.reduce((sum,w,j)=>sum+w*tri[3*j+n],0));
      const lift=y-cityGround(doc,P(x,z)).y;
      assert.ok(lift>=.074&&lift<.21,`terrain/road mismatch at ${x} ${z}: ${lift}`);tested++;
    }
  }
  assert.ok(tested>1000);
  assert.deepEqual(solid,Array.from(mesh.collider.vertices),'every visible solid triangle is also collision');
  await RAPIER.init();const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try{
    world.createCollider(RAPIER.ColliderDesc.trimesh(mesh.collider.vertices,mesh.collider.indices));world.step();
    for(let x=-55.93;x<=56;x+=.37)for(const z of [-1.97,-.001,.001,2.03]){
      const ray=new RAPIER.Ray({x,y:64,z},{x:0,y:-1,z:0}),hit=world.castRay(ray,65,true);
      assert.ok(hit,'support at '+x+','+z);
      const lift=64-hit.timeOfImpact-cityGround(doc,P(x,z)).y;
      assert.ok(lift>=.073&&lift<=.081,'continuous road collision at '+x+','+z+': '+lift);
    }
  }finally{world.free();}
});
