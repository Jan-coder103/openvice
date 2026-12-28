import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createCity, cityJSON, readCityJSON, createCityHistory, cityTilesPerSide, transactionTiles } from '../src/editor/city.ts';
import { planRoads, planUpgrade, planRemoveRoad } from '../src/editor/city-road-network.ts';
import { curvedPath, edgePath, project, roadHalf, roadProfile } from '../src/editor/city-road-profiles.ts';
import { planZoning, planParcelOwnership, frontageLots, previewZoning, pointInLot, zoningAssets } from '../src/editor/city-zoning.ts';
import { footprintCorners, footprintsOverlap, planPlaceObject, validatePlacement } from '../src/editor/city-objects.ts';
import { compileChunk } from '../src/editor/city-compiler.ts';
const catalog=createEditorCatalog(createAssetRegistry(JSON.parse(await readFile(new URL('../public/models/manifest.json',import.meta.url),'utf8'))));
const P=(x,z)=>({x,z});
function flat(extent=512){
  const doc=createCity(extent,'Zoning test',138,'city-zoning-test');
  for(let tz=0;tz<cityTilesPerSide(doc);tz++)for(let tx=0;tx<cityTilesPerSide(doc);tx++)
    doc.tiles.push({tx,tz,surfaces:[2,256],heights:Array(289).fill(.25)});
  return doc;
}
function apply(doc,h,plan){assert.equal(plan.error,null,plan.error);assert.ok(plan.ops.length);doc.nextId=Math.max(doc.nextId,plan.nextId);h.commit(doc,plan.ops);return plan;}
const roads=(doc,h,paths,id='local')=>apply(doc,h,planRoads(doc,paths,id,p=>catalog.get(p.assetId)?.footprint??null));
const S=(kind='residential',density=1,points=[P(0,14)],mode='zone-fill',radius=12)=>({kind,density,points,mode,radius});
const zone=(doc,h,s)=>apply(doc,h,planZoning(doc,catalog,s));
const snapshot=doc=>JSON.stringify([doc.zones,doc.parcels,doc.placements].map(list=>[...list].sort((a,b)=>a.id.localeCompare(b.id))),(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
const buildings=doc=>snapshot({...doc,placements:doc.placements.filter(p=>p.role!=='road-fixture')});
function assertLots(doc){
  for(const p of doc.parcels){
    assert.ok(doc.zones.some(z=>z.id===p.zoneId));
    const road=doc.roadEdges.find(r=>r.id===p.accessEdgeId);assert.ok(road);
    for(const q of p.points)assert.ok(project(edgePath(road),q).d>=roadHalf(roadProfile(road.profile))-.01);
    if(p.placementId){
      const o=doc.placements.find(o=>o.id===p.placementId);assert.ok(o);assert.equal(o.parcelId,p.id);assert.equal(o.origin,'generated');
      assert.ok(footprintCorners(catalog,o).every(q=>pointInLot(q,p.points)),o.assetId);
      assert.ok(validatePlacement(doc,catalog,o,o.id).ok,o.assetId);
      const entry=catalog.get(o.assetId),t=entry.frontYaw??0,heading={x:Math.sin(o.yaw+t),z:Math.cos(o.yaw+t)},near=project(edgePath(road),o.point).point;
      assert.ok((near.x-o.point.x)*heading.x+(near.z-o.point.z)*heading.z>0,'faces road');
    }
  }
  for(let i=0;i<doc.parcels.length;i++)for(let j=i+1;j<doc.parcels.length;j++)assert.equal(footprintsOverlap(doc.parcels[i].points,doc.parcels[j].points),false);
  assert.equal(snapshot(readCityJSON(cityJSON(doc))),snapshot(doc));
}
test('F138 all four categories and three densities select actual approved fitting models, no economy, deterministic reopen',()=>{
  for(const kind of ['residential','commercial','industrial','office'])for(const density of [1,2,3]){
    const doc=flat(),h=createCityHistory();roads(doc,h,[[P(-100,0),P(100,0)]]);
    const s=S(kind,density),before=snapshot(doc),preview=previewZoning(doc,s);
    assert.ok(preview.length>0);assert.equal(snapshot(doc),before);
    const first=planZoning(doc,catalog,s),second=planZoning(structuredClone(doc),catalog,s);assert.deepEqual(first,second);
    apply(doc,h,first);assert.ok(first.built>0,kind+' '+density+' '+first.reasons);
    assert.ok(doc.placements.filter(p=>p.parcelId).every(p=>zoningAssets(catalog,kind,density).some(e=>e.id===p.assetId)));
    if(kind==='office'&&density===3)assert.ok(doc.placements.some(p=>p.parcelId&&catalog.get(p.assetId).zoning.density==='high'));
    assertLots(doc);const after=snapshot(doc);assert.equal(planZoning(doc,catalog,s).ops.length,0);
    h.undo(doc);assert.equal(snapshot(doc),before);h.redo(doc);assert.equal(snapshot(doc),after);
  }
});
test('F138 curved frontage, grid blocks, brush/marquee and contiguous side fill never overlap',()=>{
  const doc=flat(),h=createCityHistory();roads(doc,h,[curvedPath(P(-100,-50),P(0,-100),P(100,-50))]);
  const a=zone(doc,h,S('residential',1,[P(-66,-88),P(-10,-94),P(55,-85)],'zone-brush',18));assert.ok(a.built>=2);
  roads(doc,h,[[P(-100,40),P(100,40)],[P(0,-12),P(0,90)]]);
  const b=zone(doc,h,S('commercial',1,[P(-92,48),P(-18,70)],'zone-marquee'));assert.ok(b.built>=1);
  const c=zone(doc,h,S('office',3,[P(55,20)]));assert.ok(c.built>=1);
  assertLots(doc);
});
test('F138 manual protection, vacant reason, explicit rezone/erase, pin and manual conversion',()=>{
  const doc=flat(),h=createCityHistory();roads(doc,h,[[P(-90,0),P(90,0)]]);
  const s=S('residential',1,[P(0,16)],'zone-brush',1),lot=frontageLots(doc,s).find(l=>pointInLot(P(0,16),l.points))??frontageLots(doc,s).sort((a,b)=>Math.hypot(a.center.x,a.center.z-16)-Math.hypot(b.center.x,b.center.z-16))[0];
  const manual=apply(doc,h,planPlaceObject(doc,catalog,{assetId:'palm-tree-a307da',point:lot.center,yaw:0,scale:1,role:'static'})).placement;
  const single=S('residential',1,[lot.center],'zone-brush',0);const vacant=zone(doc,h,single);
  assert.equal(vacant.built,0);assert.equal(vacant.vacant,1);assert.match(doc.parcels[0].vacancy,/Manual object/);assertLots(doc);
  h.commit(doc,[{kind:'placement',id:manual.id,value:null}]);zone(doc,h,single);const p=doc.parcels[0],building=doc.placements.find(o=>o.id===p.placementId);
  assert.ok(building);h.commit(doc,planParcelOwnership(doc,p.id,'pin'));const before=snapshot(doc);
  const erase=S('commercial',1,[lot.center],'zone-erase',0);assert.equal(planZoning(doc,catalog,erase).locked,1);assert.equal(snapshot(doc),before);
  h.commit(doc,planParcelOwnership(doc,p.id,'pin'));
  const rezone=planZoning(doc,catalog,S('commercial',1,[lot.center],'zone-brush',0));assert.equal(rezone.removed,1);assert.equal(snapshot(doc).includes(building.id),true);apply(doc,h,rezone);
  const rezoned=doc.parcels[0];assert.equal(rezoned.id,p.id);assert.ok(rezoned.placementId);
  h.commit(doc,planParcelOwnership(doc,rezoned.id,'manual'));assert.equal(doc.parcels.length,0);assert.ok(doc.placements.some(o=>o.id===rezoned.placementId&&o.origin==='manual'&&o.parcelId===null));
  const protect=zone(doc,h,single);assert.equal(protect.vacant,1);assertLots(doc);
});
test('F138 road upgrade conflicts preserve parcels, compatible reverse keeps choices, dezone then remove road',()=>{
  const doc=flat(),h=createCityHistory();roads(doc,h,[[P(-100,0),P(100,0)]]);
  zone(doc,h,S());const id=doc.roadEdges[0].id,before=buildings(doc);
  assert.match(planUpgrade(doc,id,'avenue',false,()=>({minX:-4,maxX:4,minZ:-4,maxZ:4})).error,/Protected/);
  assert.match(planRemoveRoad(doc,id).error,/Resolve attached parcels/);
  apply(doc,h,planUpgrade(doc,id,'one-way',true));assert.equal(buildings(doc),before);
  assert.equal(planZoning(doc,catalog,S()).ops.length,0);
  const erase=planZoning(doc,catalog,S('residential',1,[P(-100,0),P(100,40)],'zone-erase',30));assert.ok(erase.removed>0);
  // Marquee dezone via a brush path covering all centers.
  apply(doc,h,planZoning(doc,catalog,S('residential',1,doc.parcels.map(p=>p.points[0]),'zone-erase',1)));
  assert.equal(doc.parcels.length,0);assert.equal(planRemoveRoad(doc,id).error,null);h.undo(doc);assert.equal(buildings(doc),before);
});
test('F138 water and grade rejected, path not zoneable, invalid imported data bounded',()=>{
  const doc=flat(),h=createCityHistory();roads(doc,h,[[P(-80,0),P(80,0)]],'path');
  assert.equal(planZoning(doc,catalog,S()).ops.length,0);
  const d=flat(),hh=createCityHistory();roads(d,hh,[[P(-80,0),P(80,0)]]);
  for(const tile of d.tiles)if(tile.tz>=4){tile.surfaces=[0,256];}
  const bad=planZoning(d,catalog,S('residential',1,[P(0,15)],'zone-brush',10));assert.equal(bad.built,0);assert.ok(bad.reasons.some(r=>/Water/.test(r)));
  const dense=structuredClone(d);dense.roadEdges=Array(129).fill(d.roadEdges[0]);assert.match(planZoning(dense,catalog,S()).error,/budget/);
});
test('F138 parcel/zone chunk membership includes full area crossing a tile without a vertex',()=>{
  const doc=flat(),points=[P(-90,-90),P(90,-90),P(90,90),P(-90,90)],z={id:'zone-1',kind:'residential',density:1,points},p={id:'parcel-1',zoneId:z.id,points,accessEdgeId:null,placementId:null,pinned:false,vacancy:'No frontage'};
  const ops=[{kind:'zone',id:z.id,value:z},{kind:'parcel',id:p.id,value:p}];assert.ok(transactionTiles(doc,ops).includes('4:4'));
  createCityHistory().commit(doc,ops);const compiled=compileChunk(doc,4,4);assert.equal(compiled.zones[0].id,z.id);assert.equal(compiled.parcels[0].id,p.id);
});

test('F138 a long already-zoned frontage is an idempotent fill, not double counted against the edit budget',()=>{
  const doc=flat(1024),h=createCityHistory();roads(doc,h,[[P(-440,0),P(440,0)]]);
  const s=S(),first=zone(doc,h,s);assert.ok(first.built+first.vacant>48,first.built+first.vacant);const before=snapshot(doc);
  const retry=planZoning(doc,catalog,s);assert.equal(retry.error,null);assert.equal(retry.ops.length,0);assert.equal(snapshot(doc),before);
});
