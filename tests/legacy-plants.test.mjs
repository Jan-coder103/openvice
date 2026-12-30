import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createIslandDraft, applyBrush } from '../src/editor/map.ts';
import { migrateIslandDraft, cityJSON } from '../src/editor/city.ts';
import { customPlants } from '../src/editor/terrain.ts';
import { buildRoadNetwork } from '../src/editor/roads.ts';
import { cityLegacyPlants } from '../src/editor/legacy-plants.ts';

const catalog=createEditorCatalog(createAssetRegistry(JSON.parse(await readFile(new URL('../public/models/manifest.json',import.meta.url),'utf8'))));
function fixture(){
  const map=createIslandDraft(171);
  for(const x of [-36,0,36])applyBrush(map,{x,z:0},40,'land');
  map.regions.push({density:3,points:[{x:-42,z:-32},{x:42,z:-32},{x:42,z:32},{x:-42,z:32}]});
  map.roads.push({kind:'main',points:[{x:-40,z:0},{x:40,z:0}]});
  map.spawn={x:0,z:12};
  return map;
}

test('migrated legacy vegetation preserves exact seeded plants and ignores traffic toggle',()=>{
  const map=fixture(),doc=migrateIslandDraft(map,'city-legacy-plant-parity');
  const expected=customPlants(map,buildRoadNetwork(map)),before=cityJSON(doc);
  assert.ok(expected.length>20);
  assert.deepEqual(cityLegacyPlants(doc,catalog),expected);
  assert.equal(cityJSON(doc),before);
  doc.settings.traffic=false;
  assert.deepEqual(cityLegacyPlants(doc,catalog),expected);
});

test('legacy plants remain deterministic after v2-only object and road edits',()=>{
  const doc=migrateIslandDraft(fixture(),'city-legacy-plants-edited');
  const old=cityLegacyPlants(doc,catalog),occupied=old[0].origin;
  doc.placements.push({id:'v2-only-palm',assetId:'palm-tree-a307da',point:occupied,yaw:0,scale:1,origin:'manual',parcelId:null,role:'static'});
  doc.roadEdges[0].profile='local';doc.roadEdges[0].geometry='polyline';
  const before=cityJSON(doc),plants=cityLegacyPlants(doc,catalog);
  assert.ok(plants.length>=old.length*.7,'plants must not disappear when editing the migrated map');
  assert.ok(plants.some(p=>old.some(o=>o.id===p.id&&o.origin.x===p.origin.x&&o.origin.z===p.origin.z)));
  assert.ok(!plants.some(p=>p.id===old[0].id),'manual placement protects its footprint');
  assert.deepEqual(cityLegacyPlants(doc,catalog),plants);
  assert.equal(cityJSON(doc),before);
  doc.settings.traffic=false;
  assert.deepEqual(cityLegacyPlants(doc,catalog),plants);
});
