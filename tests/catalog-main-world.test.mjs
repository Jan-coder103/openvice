import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import placements from '../src/world/catalog-placement-data.json' with {type:'json'};
import manifest from '../public/models/manifest.json' with {type:'json'};
import { catalogTileArtForTests, decodeCatalogTriangles, loadCatalogMeshForTests } from '../src/world/catalog-tile-art.ts';
import { catalogBoxOrigin } from '../src/world/catalog-box-art.ts';
import { WORKSHOP_BOXES } from '../src/world/workshop.ts';
import { DEALER_SHOWROOM_BOXES } from '../src/world/dealership.ts';
import { CHARTER_BOXES } from '../src/world/charter-pier.ts';
import { STAND, FOOD_TRUCK, CAFE_PATIO } from '../src/world/retail-fixtures.ts';
import { getIslandInterior } from '../src/world/island-interiors.ts';
import { buildIslandMesh } from '../src/world/island.ts';
import { FINISH } from '../src/world/surface-finish.ts';
import { Group } from 'three/webgpu';
import { createMarketArt } from '../src/rendering/market-art.ts';
import { addBeachFixtures } from '../src/rendering/beach-fixtures.ts';

const models=new Map(manifest.models.map(m=>[m.id,m]));
test('F141 every authored exterior placement reads a reviewed GLB, with retained finish and cutaway slots',()=>{
  assert.equal(placements.length,201);assert.equal(new Set(placements.map(p=>p.id)).size,122);
  for(const p of placements){assert.equal(p.path,models.get(p.id).path);assert(p.position.every(Number.isFinite));}
  for(const id of new Set(placements.map(p=>p.id))){const model=models.get(id);const bytes=readFileSync(new URL('../public/'+model.path,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),model.sha256);assert.ok(decodeCatalogTriangles(Uint8Array.from(bytes).buffer).length);}
  const tower=catalogTileArtForTests({min:{x:1120,z:-250},max:{x:1240,z:-170}},'skyline');assert(tower.some(f=>f.slot==='skyline-upper:marlin-tower'));assert(tower.some(f=>f.finish===FINISH.windowLit));assert(tower.some(f=>f.finish===FINISH.windowDark));
  const warehouse=catalogTileArtForTests({min:{x:250,z:-175},max:{x:276,z:-154}},'portside');assert(warehouse.some(f=>f.slot==='skyline-upper:portside-warehouse'));assert(warehouse.some(f=>f.finish===FINISH.concrete));
  assert.throws(()=>decodeCatalogTriangles(new ArrayBuffer(16)),/header/);
});
test('F141 static fixture groups match the original box footprints and approved source triangle count',()=>{
  const groups=[{id:'procedural-workshop',boxes:WORKSHOP_BOXES.filter(b=>b.part!=='paint')},{id:'procedural-dealership-showroom',boxes:DEALER_SHOWROOM_BOXES},{id:'procedural-charter-counter',boxes:CHARTER_BOXES.filter(b=>b.position.y>.18)},
  {id:'procedural-roadside-food-stand',boxes:STAND.boxes.slice(1)},{id:'procedural-food-truck-counter',boxes:FOOD_TRUCK.boxes.slice(1,5)},{id:'procedural-cafe-patio',boxes:CAFE_PATIO.boxes.slice(1)},...getIslandInterior('motel-suite').catalogBoxes,...getIslandInterior('supermarket').catalogBoxes];
  assert.equal(groups.length,14);
  for(const p of groups){assert(catalogBoxOrigin(p).every(Number.isFinite),p.id);assert.equal(loadCatalogMeshForTests(p.id).reduce((n,part)=>n+part.positions.length/9,0),p.boxes.length*12,p.id);}
});
test('F141 market and beach art mount actual catalog geometry and release the scene lease',()=>{
  const root=new Group();const ids=['procedural-market-fruit-stall','procedural-market-fish-stall','procedural-market-counter','procedural-market-schedule-board'];
  const market=createMarketArt(root,new Map(ids.map(id=>[id,loadCatalogMeshForTests(id)])));let found=new Set();root.traverse(o=>{if(o.userData.traceAssetId)found.add(o.userData.traceAssetId);});assert.deepEqual([...found].sort(),ids.sort());market.dispose();assert.equal(root.children.length,0);
  const id='procedural-beach-umbrella-teal';const beach=addBeachFixtures(root,[],[{x:20,z:32,radius:1.27,color:'#277f86'}],new Map([[id,loadCatalogMeshForTests(id)]]));assert.equal(root.children[0].geometry.attributes.position.count,96*3);beach.dispose();assert.equal(root.children.length,0);
});
test('F141 ordinary terrain only needs catalog models touching the requested tile',()=>{
  const bounds={min:{x:-40,z:-40},max:{x:0,z:0}};assert.equal(catalogTileArtForTests(bounds).length,0);assert.ok(buildIslandMesh(bounds).collider);
});

test('F141 authored GLBs preserve baseline collision and vehicle barriers at all 55 affected streaming cells',()=>{
  const baseline=JSON.parse(readFileSync(new URL('./fixtures/f141-collider-golden.json',import.meta.url),'utf8'));
  const hash=v=>createHash('sha256').update(Buffer.from(v?.buffer??new ArrayBuffer(0))).digest('hex');
  assert.equal(baseline.length,55);
  let original=0,current=0;
  for(const sample of baseline){const data=buildIslandMesh(sample.bounds);assert.equal(hash(data.collider?.vertices),sample.vertices);assert.equal(hash(data.collider?.indices),sample.indices);assert.equal(hash(data.vehicleBarrier?.vertices),sample.vehicleVertices);assert.equal(hash(data.vehicleBarrier?.indices),sample.vehicleIndices);original+=sample.triangles;current+=(data.positions.length+(data.skylineUpper??[]).reduce((sum,p)=>sum+p.positions.length,0))/9;}
  // Float32 GLB coordinates can change a few tiny clipped triangles on
  // seams; F128 reservoir terrain legitimately adds shell triangles in
  // its two refreshed cells.
  assert(Math.abs(current-original)<600,`${original} -> ${current}`);
});
