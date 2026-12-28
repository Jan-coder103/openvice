import test from 'node:test';
import assert from 'node:assert/strict';
import { createCity, cityJSON, readCityJSON, createCityHistory, tileAt, expandRle, migrateIslandDraft } from '../src/editor/city.ts';
import { createTerrainStroke } from '../src/editor/city-terrain-brush.ts';
import { cityGround, legacyTestIsland } from '../src/editor/city-view-data.ts';
import { compileChunk, expandDirty } from '../src/editor/city-compiler.ts';
import { createIslandDraft, applyBrush, heightOnLand } from '../src/editor/map.ts';

const defaults={mode:'land',radius:28,strength:1,falloff:'hard',material:'sand',target:3,slope:10,direction:0};
const p=(x,z)=>({x,z});
function stroke(doc,options,points){
  const s=createTerrainStroke(doc,{...defaults,...options},points[0]);points.forEach(pt=>s.append(pt));return s;
}
function apply(doc,history,options,points){
  const s=stroke(doc,options,points),r=s.finish();assert.equal(r.blocked,null);
  if(r.ops.length)history.commit(doc,r.ops);return r;
}
function assertSeams(doc){
  for(const t of doc.tiles){
    const east=tileAt(doc,t.tx+1,t.tz),south=tileAt(doc,t.tx,t.tz+1);
    if(east)for(let z=0;z<=16;z++)assert.equal(t.heights[z*17+16],east.heights[z*17],'east seam');
    if(south)for(let x=0;x<=16;x++)assert.equal(t.heights[16*17+x],south.heights[x],'south seam');
  }
}
function compareDoc(a,b){assert.deepEqual({...a,revision:0,tiles:[...a.tiles].sort((a,b)=>a.tz-b.tz||a.tx-b.tx)},{...b,revision:0,tiles:[...b.tiles].sort((a,b)=>a.tz-b.tz||a.tx-b.tx)});}
test('F135 deterministic continuous land stroke across seams, single delta undo/redo and saved parity',()=>{
  for(const extent of [512,1024,2048]){
    const doc=createCity(extent,'Brush',2,'city-brush-'+extent),h=createCityHistory();
    const before=structuredClone(doc),points=[p(-65,0),p(65,0)];
    const s=stroke(doc,{},points);assert.deepEqual(doc,before,'preview must not mutate canonical document');
    assert.ok(s.preview().changedCells>0);const r=s.finish();assert.ok(r.ops.length>4);
    h.commit(doc,r.ops);
    const edited=structuredClone(doc);assertSeams(doc);assert.equal(cityGround(doc,p(0,0)).surface,'sand');
    const dense=structuredClone(before),hd=createCityHistory();
    apply(dense,hd,{},Array.from({length:131},(_,i)=>p(-65+i,0)));compareDoc(doc,dense);
    assert.ok(h.retainedBytes()<200000);
    h.undo(doc);compareDoc(doc,before);assert.equal(h.canUndo(),false);
    h.redo(doc);compareDoc(doc,edited);compareDoc(doc,readCityJSON(cityJSON(doc)));
  }
});
test('F135 raise/lower, sampled-level target, soft falloff, smooth and slope share dry height field',()=>{
  const doc=createCity(512,'Heights',3,'city-height'),h=createCityHistory();
  apply(doc,h,{radius:48},[p(0,0)]);
  apply(doc,h,{mode:'raise',radius:24,strength:.5,falloff:'soft'},[p(0,0)]);
  assert.equal(cityGround(doc,p(0,0)).y,1.25);
  const mid=cityGround(doc,p(12,0)).y;assert.ok(mid>.25&&mid<1.25);
  assert.equal(cityGround(doc,p(32,0)).y,.25);
  apply(doc,h,{mode:'lower',radius:8},[p(0,0)]);assert.equal(cityGround(doc,p(0,0)).y,.08);
  assert.equal(cityGround(doc,p(0,0)).surface,'sand');
  apply(doc,h,{mode:'level',target:5,radius:20},[p(0,0)]);assert.equal(cityGround(doc,p(0,0)).y,5);
  apply(doc,h,{mode:'raise',radius:4},[p(0,0)]);assert.equal(cityGround(doc,p(0,0)).y,7);
  apply(doc,h,{mode:'smooth',radius:8},[p(0,0)]);assert.ok(cityGround(doc,p(0,0)).y<7&&cityGround(doc,p(0,0)).y>5);
  apply(doc,h,{mode:'slope',target:4,slope:20,direction:0,radius:24},[p(0,0)]);
  assert.equal(cityGround(doc,p(-8,0)).y,2.4);assert.equal(cityGround(doc,p(8,0)).y,5.6);assertSeams(doc);
  apply(doc,h,{mode:'paint',material:'grass',radius:24},[p(0,0)]);
  assert.deepEqual(cityGround(doc,p(8,0)),{surface:'grass',y:5.6});
  apply(doc,h,{mode:'paint',material:'concrete',radius:8},[p(100,0)]);assert.equal(cityGround(doc,p(100,0)).surface,'water');
});
test('F135 explicit lake removal, coastal faces and collision triangles, no internal seam wall',()=>{
  const doc=createCity(512,'Shore',4,'city-shore'),h=createCityHistory();
  doc.settings.waterLevel=-2;apply(doc,h,{radius:40},[p(0,0)]);
  apply(doc,h,{mode:'level',target:6,radius:24},[p(0,0)]);
  const before=structuredClone(doc),r=apply(doc,h,{mode:'water',radius:8},[p(0,0)]);
  assert.equal(cityGround(doc,p(0,0)).surface,'water');
  assert.equal(cityGround(doc,p(0,0)).y,-2);
  assert.ok(expandDirty(doc,r.ops.map(o=>o.tx+':'+o.tz)).length>r.ops.length);
  for(const t of doc.tiles){
    const chunk=compileChunk(doc,t.tx,t.tz);if(!chunk.collider)continue;
    assert.equal(chunk.surfaces.length,chunk.collider.indices.length/3);
    const pos=Array.from(chunk.collider.indices).flatMap(i=>Array.from(chunk.collider.vertices.slice(i*3,i*3+3)));
    assert.deepEqual(pos,Array.from(chunk.positions),'render/collision identical including shore');
    for(let i=0;i<pos.length;i+=9){
      const ps=pos.slice(i,i+9);
      if(ps[0]===0&&ps[3]===0&&ps[6]===0){
        const z=(ps[2]+ps[5]+ps[8])/3;
        assert.ok(cityGround(doc,p(-.001,z)).surface==='water'||cityGround(doc,p(.001,z)).surface==='water','no inland wall on seam');
      }
    }
  }
  h.undo(doc);compareDoc(doc,before);
  h.redo(doc);assert.equal(cityGround(doc,p(0,0)).surface,'water');
  apply(doc,h,{radius:8},[p(0,0)]);assert.equal(cityGround(doc,p(0,0)).surface,'sand');
  assertSeams(doc);
});
test('F135 blocks the entire stroke on protected road shoulder, parcel, object footprint, start and zone',()=>{
  const doc=createCity(512,'Protected',5,'city-protected'),h=createCityHistory();
  apply(doc,h,{radius:92},[p(0,0)]);
  doc.roadNodes=[{id:'a',point:p(-40,0),grade:0},{id:'b',point:p(40,0),grade:0}];
  doc.roadEdges=[{id:'road',from:'a',to:'b',profile:'main',grade:0,points:[p(-40,0),p(40,0)]}];
  doc.placements=[{id:'house',assetId:'legacy:house',point:p(35,35),yaw:Math.PI/4,scale:1,origin:'manual',parcelId:null,role:'static'}];
  doc.spawn=p(-35,35);
  doc.zones=[{id:'zone',kind:'residential',density:1,points:[p(-40,-40),p(-25,-40),p(-25,-25),p(-40,-25)]}];
  doc.parcels=[{id:'parcel',zoneId:'zone',points:[p(25,-40),p(40,-40),p(40,-25),p(25,-25)],placementId:null,accessEdgeId:null,pinned:true}];
  const before=structuredClone(doc);
  for(const [at,reason] of [[p(0,9),/road/],[p(35,42),/object/],[p(-35,35),/start point/],[p(-30,-30),/zone/],[p(30,-30),/parcel/]]){
    const s=stroke(doc,{mode:'raise',radius:8},[at]);const r=s.finish();
    assert.match(r.blocked,reason);assert.equal(r.ops.length,0);assert.deepEqual(doc,before);
  }
  const across=stroke(doc,{mode:'raise',radius:8},[p(0,50),p(0,0)]);assert.ok(across.preview().changedCells>0);assert.match(across.finish().blocked,/road/);assert.equal(across.finish().ops.length,0);assert.deepEqual(doc,before);
  assert.ok(stroke(doc,{mode:'water',radius:4},[p(0,0)]).finish().blocked);
  const r=apply(doc,h,{mode:'raise',radius:4},[p(0,60)]);assert.ok(r.ops.length);
  assert.deepEqual(doc.roadEdges,before.roadEdges);assert.deepEqual(doc.placements,before.placements);
});
test('F135 migrated legacy stays playable, untouched v1 input, seam and interpolated heights exact',()=>{
  const v1=createIslandDraft(9);applyBrush(v1,p(0,0),42,'land');v1.spawn=p(-24,0);
  const original=structuredClone(v1),doc=migrateIslandDraft(v1,'city-f135-legacy'),h=createCityHistory();
  apply(doc,h,{mode:'raise',radius:12},[p(16,12)]);
  apply(doc,h,{mode:'lower',radius:12},[p(16,12)]);
  apply(doc,h,{mode:'paint',material:'dirt',radius:12},[p(16,12)]);
  assertSeams(doc);const map=legacyTestIsland(doc);assert.ok(map);assert.deepEqual(v1,original);
  for(let x=-35;x<35;x+=1.3)for(let z=-35;z<35;z+=2.1){const y=heightOnLand(map,p(x,z));if(y!==null)assert.ok(Math.abs(y-cityGround(doc,p(x,z)).y)<1e-8);}
  assert.ok(map.heights.every(y=>y>=.08&&y<=12));
});
test('F135 boundary clipping and bounded huge stroke cannot commit partial changes',()=>{
  const doc=createCity(2048,'Bound',6,'city-f135-bound'),h=createCityHistory();
  apply(doc,h,{radius:24},[p(-1023,-1023)]);assert.equal(doc.tiles.length,1);
  const before=structuredClone(doc),s=stroke(doc,{radius:96},[p(-1000,-1000),p(1000,-1000),p(1000,1000),p(-1000,1000)]);
  assert.match(s.finish().blocked,/too large|too long/);assert.equal(s.finish().ops.length,0);assert.deepEqual(doc,before);
});

test('F135 fully removed v2 island returns to sparse water, undo recreates exact tiles',()=>{
  const doc=createCity(512,'Sparse',7,'city-brush-sparse'),h=createCityHistory();
  apply(doc,h,{radius:20},[p(0,0)]);const before=structuredClone(doc);
  apply(doc,h,{mode:'water',radius:24},[p(0,0)]);assert.equal(doc.tiles.length,0);
  h.undo(doc);compareDoc(doc,before);
});
