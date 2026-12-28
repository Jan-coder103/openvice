import test from 'node:test';
import assert from 'node:assert/strict';
import { createCity, createCityHistory, cityJSON, migrateIslandDraft, readCityJSON } from '../src/editor/city.ts';
import { compileChunk } from '../src/editor/city-compiler.ts';
import { applyBrush, createIslandDraft, heightOnLand } from '../src/editor/map.ts';
import { cityChunkSurface, cityGround, cityOverview, cityWater, detailTileKeys, legacyTestIsland, starterLandOps } from '../src/editor/city-view-data.ts';

test('F134 actual compiled triangle ground, land stamp seam and delta undo at all presets',()=>{
  for(const extent of [512,1024,2048]){
    const doc=createCity(extent,'Test',1,'city-f134-'+extent),history=createCityHistory();
    assert.equal(cityGround(doc,{x:0,z:0}).surface,'water');
    const before=cityJSON(doc),ops=starterLandOps(doc,{x:0,z:0},24);
    assert.equal(ops.length,4);history.commit(doc,ops);
    assert.equal(cityGround(doc,{x:0,z:0}).surface,'sand');
    const left=cityGround(doc,{x:-.0001,z:0}),right=cityGround(doc,{x:.0001,z:0});
    assert.equal(left.y,right.y);
    for(const tile of doc.tiles){
      const chunk=compileChunk(doc,tile.tx,tile.tz),art=cityChunkSurface(chunk);
      assert.equal(art.positions.length,chunk.positions.length);assert.equal(art.colors.length,chunk.positions.length);
      assert.equal(art.finish.length,chunk.positions.length/3);assert.equal(art.collider,chunk.collider);
      assert.equal(art.waterDepth,0);
    }
    assert.equal(starterLandOps(doc,{x:0,z:0},24).length,0,'stamp on existing land is no-op');
    assert.ok(history.retainedBytes()<50_000);
    history.undo(doc);assert.equal(doc.tiles.length,0);
    const original=readCityJSON(before);original.revision=doc.revision;assert.deepEqual(doc,original);
    history.redo(doc);assert.equal(doc.tiles.length,4);
  }
});
test('F134 signed terrain and explicit water depth remain distinct',()=>{
  const doc=createCity(512,'Signed',1,'city-signed');
  doc.settings.waterLevel=-2;const h=createCityHistory();h.commit(doc,starterLandOps(doc,{x:0,z:0},16));
  for(const t of doc.tiles)t.heights.fill(-1);
  assert.deepEqual(cityGround(doc,{x:0,z:0}),{surface:'sand',y:-1});
  assert.equal(cityChunkSurface(compileChunk(doc,doc.tiles[0].tx,doc.tiles[0].tz)).waterDepth,0);
  assert.equal(cityWater(doc).waterDepth,.53);assert.ok(Math.abs(cityWater(doc).positions[1]+2.08)<1e-6);
});
test('F134 wide view is bounded and excludes detailed chunks',()=>{
  const doc=createCity(2048,'Dense',1,'city-dense');
  for(let tz=0;tz<32;tz++)for(let tx=0;tx<32;tx++)doc.tiles.push({tx,tz,surfaces:[2,256],heights:Array(289).fill(.25)});
  const keys=detailTileKeys(doc,{x:0,z:0});assert.equal(keys.length,25);
  const overview=cityOverview(doc,new Set(keys));assert.equal(overview.positions.length,(1024-25)*16*18);
  assert.equal(overview.collider,null);assert.equal(overview.waterDepth,0);
  assert.notDeepEqual(keys,detailTileKeys(doc,{x:950,z:950}));
});
test('F134 migrated playable snapshot retains exact v1 road/height/prop/zone/spawn data; incompatible cities cannot be truncated',()=>{
  const map=createIslandDraft(17);map.name='Bay';applyBrush(map,{x:0,z:0},36,'land');applyBrush(map,{x:0,z:0},8,'raise');
  map.roads.push({kind:'main',points:[{x:-25,z:0},{x:25,z:0}]});
  map.props.push({kind:'house',point:{x:0,z:14},yaw:1});
  map.regions.push({density:2,points:[{x:-20,z:-20},{x:20,z:-20},{x:20,z:20}]});map.spawn={x:0,z:0};
  const doc=migrateIslandDraft(map,'city-legacy');assert.deepEqual(legacyTestIsland(doc),map);
  for(let x=-25;x<25;x+=1.3)for(let z=-25;z<25;z+=2.8){
    const y=heightOnLand(map,{x,z});if(y!==null)assert.ok(Math.abs(cityGround(doc,{x,z}).y-y)<1e-9);
  }
  const bad=structuredClone(doc);bad.placements[0].assetId='procedural-village-chapel';assert.equal(legacyTestIsland(bad),null);
  const mismatched=structuredClone(doc);mismatched.roadNodes[0].point.x+=1;assert.equal(legacyTestIsland(mismatched),null);
  assert.equal(legacyTestIsland(createCity(512)),null);
});
