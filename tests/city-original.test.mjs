import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { copyOriginalWorld } from '../src/editor/city-original.ts';
import { cityJSON, readCityJSON, createCityHistory, CITY_BYTE_LIMIT } from '../src/editor/city.ts';
import { createCityRepository, createMemoryCityBackend } from '../src/editor/city-store.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { DISTRICT_BUILDINGS, ISLAND_BOUNDS, originalCityDetailGroups, surfaceInfoAt } from '../src/world/island.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';
import { validateCitySpawn } from '../src/editor/city-traffic.ts';
import { createTerrainStroke } from '../src/editor/city-terrain-brush.ts';
import { cityLaneGraph, planRemoveRoad, planRoads } from '../src/editor/city-road-network.ts';
import { planDeleteObject, footprintCorners } from '../src/editor/city-objects.ts';
import { facadeMesh, originalDetailMesh, authoredBoxMesh } from '../src/editor/city-authored-art.ts';
import { compileChunk } from '../src/editor/city-compiler.ts';
import catalogPlacements from '../src/world/catalog-placement-data.json' with {type:'json'};
import { cityGround } from '../src/editor/city-view-data.ts';
const registry=createAssetRegistry(JSON.parse(readFileSync(new URL('../public/models/manifest.json',import.meta.url))));
const catalog=createEditorCatalog(registry);
let both, neighborhood;
const whole=()=>both??=copyOriginalWorld(registry,'Both islands','both-islands','copy-original-test');
const district=()=>neighborhood??=copyOriginalWorld(registry,'Harbor','neighborhood','copy-harbor-test');
const bySource=(doc,id)=>doc.placements.find(p=>p.authored?.sourceId===id);
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);

test('F140 original snapshot covers both islands, preserves metre coordinates and has one connected directed road network',()=>{
  const d=whole(),n=district();
  assert.equal(d.extent,2048);assert.equal(n.extent,512);
  assert.notEqual(d.id,n.id);assert.equal(d.originalSource.scope,'both-islands');
  for(const p of [ISLAND_BOUNDS.min,ISLAND_BOUNDS.max])assert.ok(Math.abs(p.x-d.originalSource.origin.x)<1024&&Math.abs(p.z-d.originalSource.origin.z)<1024);
  const graph=cityLaneGraph(d);assert.ok(graph.lanes.length>300&&graph.foot.length>250);
  const adjacency=new Map();for(const e of d.roadEdges)for(const [a,b] of [[e.from,e.to],[e.to,e.from]]){const list=adjacency.get(a)??[];list.push(b);adjacency.set(a,list);}
  const stack=[d.roadNodes[0].id],seen=new Set();while(stack.length){const a=stack.pop();if(seen.has(a))continue;seen.add(a);stack.push(...adjacency.get(a));}
  assert.equal(seen.size,d.roadNodes.length);
  for(const p of [{x:-4,z:5},{x:1184,z:-144.5},{x:800,z:-285},{x:480,z:-142}]){
    const local={x:p.x-d.originalSource.origin.x,z:p.z-d.originalSource.origin.z};assert.notEqual(surfaceInfoAt(p).kind,'water');assert.notEqual(cityGround(d,local).surface,'water');
  }
  assert.ok(validateCitySpawn(d,catalog).ok);assert.ok(validateCitySpawn(n,catalog).ok);
  assert.ok(Buffer.byteLength(cityJSON(d))<CITY_BYTE_LIMIT);
});

test('F140 exact catalog transforms and variable facades use authored source dimensions and seeded planting',()=>{
  const d=whole(),source=createSceneryPlan('island-v1'),origin=d.originalSource.origin;
  for(const p of source.placements){
    const q=bySource(d,p.id);assert.ok(q,p.id);assert.equal(q.assetId,p.model);assert.deepEqual(q.authored.axisScale,p.scale);
    const [ox,oy,oz]=catalog.get(p.model).origin.map((v,i)=>v*p.scale[i]),c=Math.cos(q.yaw),s=Math.sin(q.yaw);
    near(q.point.x+origin.x-ox*c-oz*s,p.position[0]);near(q.authored.baseY-oy,p.position[1]);near(q.point.z+origin.z+ox*s-oz*c,p.position[2]);
  }
  for(const p of DISTRICT_BUILDINGS){if(source.changes.has(p.id))continue;const q=bySource(d,p.id);
    assert.ok(q?.authored.facade,p.id);assert.equal(q.authored.facade.width,p.width);assert.equal(q.authored.facade.depth,p.depth);assert.equal(q.authored.facade.style,p.style);
    const mesh=facadeMesh(q);assert.ok(mesh.positions.length>0&&mesh.collider.indices.length>0);
    const corners=footprintCorners(catalog,q);near(Math.max(...corners.map(p=>p.x))-Math.min(...corners.map(p=>p.x)),p.width);
  }
  for(const plant of createVegetationPlanner('island-v1')(ISLAND_BOUNDS)){const q=bySource(d,plant.id);assert.ok(q);assert.equal(q.assetId,plant.model);near(q.authored.axisScale[0],plant.scale);}
});

test('F140 specialised site snapshots match source triangle counts; portable and bounded, no original lookup needed to render',()=>{
  const d=whole(), groups=originalCityDetailGroups();
  for(const g of groups){const p=bySource(d,g.id);assert.ok(p?.authored.detail,g.id);const mesh=originalDetailMesh(p);
    assert.equal(mesh.positions.length/9,g.faces.length);assert.equal((mesh.collider?.indices.length??0)/3,g.collision?.length??0);
    near(mesh.positions[0]+d.originalSource.origin.x,g.faces[0].verts[0][0],.011);
  }
  const authoredBoxes=d.placements.filter(p=>p.authored.collisionBoxes?.length);
  assert.ok(authoredBoxes.length>100);for(const p of authoredBoxes)assert.ok(authoredBoxMesh(p).indices.length>0);
  const serialized=cityJSON(d),loaded=readCityJSON(serialized);assert.equal(cityJSON(loaded),serialized);
  const corrupt=structuredClone(d);corrupt.placements.find(p=>p.authored.detail).authored.detail.rgb='AAAA';
  assert.throws(()=>readCityJSON(JSON.stringify(corrupt)),/Mismatched/);
});

test('F140 edits, delta undo/redo and independent repository/export/import do not change unrelated original placements or snapshots',async()=>{
  const original=whole(), d=structuredClone(original), initial=cityJSON(original);
  const p=d.placements.find(p=>p.authored.facade),hist=createCityHistory();
  const deletion=planDeleteObject(d,p.id);assert.equal(deletion.error,null);hist.commit(d,deletion.ops);
  assert.equal(d.placements.length,original.placements.length-1);assert.deepEqual(d.placements.filter(x=>x.id!==p.id),original.placements.filter(x=>x.id!==p.id));
  hist.undo(d);assert.deepEqual(d.placements.find(x=>x.id===p.id),p);hist.redo(d);
  const edge=d.roadEdges.find(e=>e.profile==='original-local');
  const removed=planRemoveRoad(d,edge.id);assert.equal(removed.error,null);hist.commit(d,removed.ops);assert.ok(!d.roadEdges.some(e=>e.id===edge.id));
  // Build new dry land and a road far from the imported blocks; no
  // global support-budget veto or regeneration of original objects.
  const beforeTiles=structuredClone(d.tiles),pt={x:-880,z:-880};
  const lookup=p=>{const c=footprintCorners(catalog,{...p,point:{x:0,z:0},yaw:0,scale:1});return {minX:Math.min(...c.map(q=>q.x)),maxX:Math.max(...c.map(q=>q.x)),minZ:Math.min(...c.map(q=>q.z)),maxZ:Math.max(...c.map(q=>q.z))};};
  const stroke=createTerrainStroke(d,{mode:'land',radius:64,strength:1,falloff:'hard',material:'grass',target:.25,slope:10,direction:0},pt,lookup);
  stroke.append(pt);const terrain=stroke.finish();assert.equal(terrain.blocked,null);assert.ok(terrain.ops.length>0);hist.commit(d,terrain.ops);
  assert.notEqual(cityGround(d,pt).surface,'water');
  for(const t of beforeTiles)assert.deepEqual(d.tiles.find(x=>x.tx===t.tx&&x.tz===t.tz),t);
  const road=planRoads(d,[[{x:-920,z:-880},{x:-840,z:-880}]],'local',lookup);assert.equal(road.error,null);hist.commit(d,road.ops);
  const repo=createCityRepository(createMemoryCityBackend());await repo.create(original);const fork=await repo.copy(original.id,'Edited fork');
  assert.notEqual(fork.id,original.id);const fresh=await repo.importJSON(cityJSON(d));assert.notEqual(fresh.id,original.id);assert.equal((await repo.load(fresh.id)).doc.placements.length,d.placements.length);
  assert.equal(cityJSON((await repo.load(original.id)).doc),initial);
  const tile=d.tiles.find(t=>t.tx===Math.floor((d.spawn.x+1024)/64)&&t.tz===Math.floor((d.spawn.z+1024)/64));
  assert.ok(compileChunk(d,tile.tx,tile.tz).collider);
});

test('F141 follow-up original copy resolves each new landmark GLB exactly once at its authored transform',()=>{
  const doc=whole(), origin=doc.originalSource.origin, families=new Set(['courthouse','palm-ridge','reservoir']);
  const expected=catalogPlacements.map((p,index)=>({p,index})).filter(({p})=>families.has(p.family));
  assert.equal(expected.length,75);
  assert.equal(new Set(expected.map(({p})=>p.id)).size,50);
  assert.ok(!bySource(doc,'courthouse-detail'),'replaced civic mesh must not survive as duplicated detail');
  for(const {p,index} of expected){
    const same=doc.placements.filter(q=>q.authored?.sourceId===p.family+':'+index);
    assert.equal(same.length,1,p.id);
    const q=same[0], e=catalog.get(p.id);
    assert.equal(q.assetId,p.id);
    assert.deepEqual(e.source,{kind:'model',modelId:p.id});
    near(q.point.x+origin.x-e.origin[0],p.position[0]);
    near(q.authored.baseY-e.origin[1],p.position[1]);
    near(q.point.z+origin.z-e.origin[2],p.position[2]);
  }
});
