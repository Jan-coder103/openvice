import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createCity, cityJSON, readCityJSON, createCityHistory, cityTilesPerSide } from '../src/editor/city.ts';
import { copyOriginalWorld } from '../src/editor/city-original.ts';
import { planRoundabout, planRoads, planRemoveRoad, roadHandles, cityLaneGraph, suppressRoadFurniture } from '../src/editor/city-road-network.ts';
import { editRoadHandle, editRoadUpgrade, editRoadConstruction } from '../src/editor/city-road-edit.ts';
import { curvedPath, edgePath, project, roadHalf, roadProfile } from '../src/editor/city-road-profiles.ts';
import { buildCityRoadMesh } from '../src/editor/city-road-mesh.ts';
import { planZoning, planParcelOwnership, pointInLot } from '../src/editor/city-zoning.ts';
import { footprintCorners, validatePlacement } from '../src/editor/city-objects.ts';
import { createCityTraffic } from '../src/editor/city-traffic.ts';
const registry=createAssetRegistry(JSON.parse(await readFile(new URL('../public/models/manifest.json',import.meta.url),'utf8')));
const catalog=createEditorCatalog(registry);
const lookup=p=>catalog.get(p.assetId)?.footprint??null;
const P=(x,z)=>({x,z});
function flat(){
  const doc=createCity(512,'F142 test',142,'city-f142-test');
  for(let tz=0;tz<cityTilesPerSide(doc);tz++)for(let tx=0;tx<cityTilesPerSide(doc);tx++)
    doc.tiles.push({tx,tz,surfaces:[2,256],heights:Array(289).fill(.25)});
  return doc;
}
function apply(doc,h,plan){assert.equal(plan.error,null,plan.error);assert.ok(plan.ops.length);doc.nextId=Math.max(doc.nextId,plan.nextId);h.commit(doc,plan.ops);return plan;}
const snapshot=d=>JSON.stringify([d.roadNodes,d.roadEdges,d.zones,d.parcels,d.placements].map(list=>[...list].sort((a,b)=>a.id.localeCompare(b.id))),(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
const make=(d,h,paths,p='local')=>apply(d,h,planRoads(d,paths,p,lookup));
function topology(d){
  for(const e of d.roadEdges){for(const [p,id] of [[edgePath(e)[0],e.from],[edgePath(e).at(-1),e.to]]){const q=d.roadNodes.find(n=>n.id===id).point;if(d.originalSource)assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<1e-8);else assert.deepEqual(p,q);}}
  assert.equal(snapshot(readCityJSON(cityJSON(d))),snapshot(d));
}
test('F142 bend handles preserve edge IDs, local curvature, other roads and exact undo/redo',()=>{
  const d=flat(),h=createCityHistory();make(d,h,[curvedPath(P(-90,0),P(0,-55),P(90,0))]);make(d,h,[[P(-80,84),P(80,84)]]);
  const e=d.roadEdges[0],other=structuredClone(d.roadEdges[1]),handle=roadHandles(d,e.id).filter(h=>!h.nodeId).sort((a,b)=>Math.abs(a.point.x)-Math.abs(b.point.x))[0];
  const before=snapshot(d),plan=editRoadHandle(d,catalog,handle,P(handle.point.x,handle.point.z-10),lookup);
  assert.equal(snapshot(d),before);apply(d,h,plan);topology(d);
  assert.equal(d.roadEdges[0].id,e.id);assert.deepEqual(d.roadEdges[1],other);assert.notDeepEqual(d.roadEdges[0].points,e.points);
  assert.deepEqual(d.roadEdges[0].points[handle.index],P(handle.point.x,handle.point.z-10));
  const after=snapshot(d);h.undo(d);assert.equal(snapshot(d),before);h.redo(d);assert.equal(snapshot(d),after);
  const mid=roadHandles(d,other.id).find(h=>!h.nodeId);assert.ok(mid);
  apply(d,h,editRoadHandle(d,catalog,mid,P(0,100),lookup));assert.equal(d.roadEdges.find(r=>r.id===other.id).points.length,3);
  assert.ok(buildCityRoadMesh(d).collider.indices.length>0);
});
test('F142 T/X junction moves every incident endpoint, rejects new crossings and revalidates the fan',()=>{
  const d=flat(),h=createCityHistory();make(d,h,[[P(-80,0),P(80,0)],[P(0,-80),P(0,80)]]);
  const n=d.roadNodes.find(n=>n.point.x===0&&n.point.z===0),handle=d.roadEdges.flatMap(e=>roadHandles(d,e.id)).find(h=>h.nodeId===n.id);
  const ids=d.roadEdges.map(e=>e.id),before=snapshot(d);
  assert.ok(editRoadHandle(d,catalog,handle,P(79,0),lookup).error);assert.equal(snapshot(d),before);
  apply(d,h,editRoadHandle(d,catalog,handle,P(8,8),lookup));topology(d);assert.deepEqual(d.roadEdges.map(e=>e.id),ids);
  assert.equal(d.roadEdges.filter(e=>e.from===n.id||e.to===n.id).length,4);
  assert.ok(cityLaneGraph(d).turns.some(t=>t.node===n.id));
  const moved=snapshot(d);h.undo(d);assert.equal(snapshot(d),before);h.redo(d);assert.equal(snapshot(d),moved);
});
test('F142 zoned widening re-fits generated buildings, exact ownership and undo; pinned/manual block',()=>{
  const d=flat(),h=createCityHistory();make(d,h,[[P(-100,0),P(100,0)]]);
  apply(d,h,planZoning(d,catalog,{kind:'residential',density:1,mode:'zone-fill',points:[P(0,14)],radius:12}));
  const edge=d.roadEdges[0],before=snapshot(d),ids=d.parcels.map(p=>p.id);
  const preview=editRoadUpgrade(d,catalog,edge.id,'avenue',false,lookup);assert.equal(preview.error,null,preview.error);
  assert.ok(preview.relocated.length>=4);assert.ok(preview.changedBuildings.length>=4);assert.equal(snapshot(d),before);
  apply(d,h,preview);topology(d);assert.deepEqual(d.parcels.map(p=>p.id),ids);assert.equal(d.roadEdges[0].profile,'avenue');
  for(const p of d.parcels){assert.equal(p.accessEdgeId,edge.id);assert.ok(p.points.every(q=>project(edgePath(d.roadEdges[0]),q).d>=roadHalf(roadProfile('avenue'))));
    if(p.placementId){const b=d.placements.find(o=>o.id===p.placementId);assert.equal(b.parcelId,p.id);assert.ok(footprintCorners(catalog,b).every(q=>pointInLot(q,p.points)));assert.ok(validatePlacement(d,catalog,b,b.id).ok);}}
  const after=snapshot(d);h.undo(d);assert.equal(snapshot(d),before);h.redo(d);assert.equal(snapshot(d),after);h.undo(d);
  h.commit(d,planParcelOwnership(d,d.parcels[0].id,'pin'));const pinned=snapshot(d);
  assert.match(editRoadUpgrade(d,catalog,edge.id,'avenue',false,lookup).error,/Protected/);assert.equal(snapshot(d),pinned);
  h.undo(d);d.placements.push({id:'manual-blocker',assetId:'palm-tree-a307da',point:P(0,-7),yaw:0,scale:1,origin:'manual',parcelId:null,role:'static'});
  const manual=snapshot(d);assert.match(editRoadUpgrade(d,catalog,edge.id,'avenue',false,lookup).error,/Protected/);assert.equal(snapshot(d),manual);
});
test('F142 existing zoned segment splits with explicit access remap; pinned parcel unchanged',()=>{
  const d=flat(),h=createCityHistory();make(d,h,[[P(-100,0),P(100,0)]]);
  const zoned=planZoning(d,catalog,{kind:'residential',density:1,mode:'zone-brush',points:[P(-72,14),P(72,14)],radius:4});
  apply(d,h,zoned);assert.ok(d.parcels.length>=2);
  const pinned=d.parcels.find(p=>p.points.every(q=>q.x>30));assert.ok(pinned);
  h.commit(d,planParcelOwnership(d,pinned.id,'pin'));const before=snapshot(d),building=structuredClone(d.placements.find(p=>p.id===pinned.placementId));
  const plan=editRoadConstruction(d,catalog,[[P(0,-54),P(0,0)]],'local',lookup);
  assert.equal(plan.error,null,plan.error);assert.ok(plan.remapped.includes(pinned.id));assert.equal(snapshot(d),before);
  apply(d,h,plan);topology(d);assert.equal(d.roadEdges.length,3);
  const parcel=d.parcels.find(p=>p.id===pinned.id);assert.deepEqual(parcel.points,pinned.points);
  assert.deepEqual(d.placements.find(p=>p.id===pinned.placementId),building);assert.notEqual(parcel.accessEdgeId,pinned.accessEdgeId);
  const after=snapshot(d);h.undo(d);assert.equal(snapshot(d),before);h.redo(d);assert.equal(snapshot(d),after);
});
test('F142 splitting preserves lamp suppression on the new fragment and undo',()=>{
  const d=flat(),h=createCityHistory();make(d,h,[[P(-100,0),P(100,0)]]);
  const lamp=d.placements.filter(p=>p.role==='road-fixture').find(p=>p.point.x>35&&p.point.x<65);assert.ok(lamp);
  h.commit(d,suppressRoadFurniture(d,lamp));const before=snapshot(d),oldKeys=[...d.roadFurnitureSuppressions];
  make(d,h,[[P(0,-64),P(0,0)]]);
  assert.ok(d.roadFurnitureSuppressions.length>oldKeys.length);assert.ok(d.roadFurnitureSuppressions.every(id=>!d.placements.some(p=>p.id===id)));
  h.undo(d);assert.equal(snapshot(d),before);assert.deepEqual(d.roadFurnitureSuppressions,oldKeys);
});
test('F142 connected counter-clockwise ring, no wrong-way/through-centre paths, yield entries, collision and removal',()=>{
  const d=flat(),h=createCityHistory();const before=snapshot(d),p=planRoundabout(d,P(0,0),24,lookup);assert.equal(p.error,null);assert.equal(snapshot(d),before);
  apply(d,h,p);assert.equal(d.roadEdges.length,4);for(const [a,b] of [[P(80,0),P(24,0)],[P(0,-80),P(0,-24)],[P(-80,0),P(-24,0)],[P(0,80),P(0,24)]])make(d,h,[[a,b]]);
  topology(d);const g=cityLaneGraph(d),ring=g.lanes.filter(l=>g.circulating.has(l.edgeId));assert.equal(ring.length,4);assert.equal(g.entries.size,4);assert.equal(g.signals.size,0);
  for(const l of g.lanes.filter(l=>g.entries.has(l.id)))assert.ok(g.next.get(l.id).every(n=>g.circulating.has(n.edgeId)));
  let current=ring[0];for(let i=0;i<4;i++){const options=g.next.get(current.id);assert.ok(options.some(n=>!g.circulating.has(n.edgeId)));current=options.find(n=>g.circulating.has(n.edgeId));}assert.equal(current.id,ring[0].id);
  assert.match(planRoads(d,[[P(36,36),P(-36,-36)]],'local',lookup).error,/roundabout|overlap/);assert.ok(planRoads(d,[[P(0,0),P(24,0)]],'local',lookup).error);
  const mesh=buildCityRoadMesh(d);assert.ok(mesh.collider.indices.length>0);
  const traffic=createCityTraffic(d,{maxCars:12}),seen=new Set();let waiting=0;const yielded=new Set(),admitted=new Set(),exited=new Set();
  for(let i=0;i<7200;i++){
    traffic.step(1/60);for(const car of traffic.snapshot()){
      if(g.entries.has(car.laneId)&&car.yielding&&car.waiting){waiting++;yielded.add(car.id);}
      if(g.circulating.has(g.lanes.find(l=>l.id===car.laneId)?.edgeId)){seen.add(car.id);if(yielded.has(car.id))admitted.add(car.id);}
      else if(admitted.has(car.id)&&!g.entries.has(car.laneId))exited.add(car.id);
    }
  }
  assert.ok(seen.size>=4,'cars enter or travel the ring');assert.ok(waiting>0,'an approaching vehicle actually stops for circulation');assert.ok(admitted.size>0,'yielding vehicle takes a later gap');assert.ok(exited.size>0,'admitted vehicle takes legal exit');
  const withArms=snapshot(d);apply(d,h,planRemoveRoad(d,ring[0].edgeId));assert.equal(d.roadEdges.length,4);assert.ok(d.roadEdges.every(e=>e.profile!=='roundabout'));h.undo(d);assert.equal(snapshot(d),withArms);
});
test('F142 original-world fork remains independently editable, source preserved',()=>{
  for(const scope of ['neighborhood','both-islands']){
  const d=copyOriginalWorld(registry,'F142 original test',scope,'f142-original-'+scope),before=snapshot(d);
  // Try a small, legal handle adjustment; densely authored sites may
  // intentionally block any particular gesture.
  let found=null;
  const start=performance.now();
  for(const e of d.roadEdges){for(const handle of roadHandles(d,e.id).filter(h=>!h.nodeId).slice(0,2)){
    const plan=editRoadHandle(d,catalog,handle,P(handle.point.x+.4,handle.point.z+.4),p=>lookup(p)??(p.authored?.detail?{minX:p.authored.detail.bounds[0],maxX:p.authored.detail.bounds[1],minZ:p.authored.detail.bounds[2],maxZ:p.authored.detail.bounds[3]}:p.authored?.facade?{minX:-p.authored.facade.width/2,maxX:p.authored.facade.width/2,minZ:-p.authored.facade.depth/2,maxZ:p.authored.facade.depth/2}:null));
    if(!plan.error&&plan.ops.length){found=plan;break;}
  }if(found)break;}
  assert.equal(snapshot(d),before);assert.ok(found,'at least one legal edit on original fork');const h=createCityHistory();apply(d,h,found);topology(d);h.undo(d);assert.equal(snapshot(d),before);console.log('Original fork',scope,'search ms',performance.now()-start);
  }
});
