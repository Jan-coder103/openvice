/** Isolated F143 planner and resident tile mesh benchmark. Not browser FPS. */
import fs from 'node:fs';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createCity,createCityHistory,cityTilesPerSide } from '../src/editor/city.ts';
import { planZoning } from '../src/editor/city-zoning.ts';
import { createCityLotDressing,cityLotTileMesh } from '../src/editor/city-lot-dressing.ts';
import { compileChunk } from '../src/editor/city-compiler.ts';
const catalog=createEditorCatalog(createAssetRegistry(JSON.parse(fs.readFileSync(new URL('../public/models/manifest.json',import.meta.url)))));
const doc=createCity(2048,'Dressing benchmark',143,'city-dressing-benchmark'),history=createCityHistory();
for(let z=0;z<cityTilesPerSide(doc);z++)for(let x=0;x<cityTilesPerSide(doc);x++)doc.tiles.push({tx:x,tz:z,surfaces:[2,256],heights:Array(289).fill(.25)});
for(let i=0;i<16;i++){
  const z=-750+i*100,a={x:-430,z},b={x:430,z};
  doc.roadNodes.push({id:'node-'+i+'a',point:a,grade:0},{id:'node-'+i+'b',point:b,grade:0});
  doc.roadEdges.push({id:'edge-'+i,from:'node-'+i+'a',to:'node-'+i+'b',profile:'local',points:[a,b],grade:0,geometry:'polyline'});
}
for(let i=0;i<1000;i++)doc.placements.push({id:'place-'+i,assetId:'palm-tree-a307da',point:{x:500+i%20*10,z:-800+Math.floor(i/20)*30},yaw:0,scale:1,origin:'manual',parcelId:null,role:'static'});
for(let i=0;i<8;i++){
  const plan=planZoning(doc,catalog,{mode:'zone-fill',points:[{x:0,z:-750+i*100+16}],radius:12,kind:'residential',density:1});
  if(plan.error)throw Error(plan.error);doc.nextId=plan.nextId;history.commit(doc,plan.ops);
}
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
const planner=[],localPlanner=[],meshTimes=[];let result,vertices=0;
for(let i=0;i<7;i++){
  const t=performance.now();result=createCityLotDressing(doc,catalog);if(i>1)planner.push(performance.now()-t);
  const localStart=performance.now();const local=createCityLotDressing(doc,catalog,result,['16:4']);if(i>1)localPlanner.push(performance.now()-localStart);
  if(local.patches.length!==result.patches.length||local.plants.length!==result.plants.length)throw Error('Local plan differs');
  const keys=[...result.tiles.keys()].slice(0,16);let vert=0;
  const chunks=keys.map(key=>{const [x,z]=key.split(':').map(Number);return [key,compileChunk(doc,x,z)];});
  const m=performance.now();for(const [key,chunk] of chunks)vert+=(cityLotTileMesh(doc,chunk,result.tiles.get(key))?.positions.length??0)/3;
  if(i>1)meshTimes.push(performance.now()-m);vertices=vert;
}
console.log(JSON.stringify({extent:doc.extent,roadMetres:13760,manualObjects:1000,parcels:doc.parcels.length,dressed:result.dressedLots,patches:result.patches.length,plants:result.plants.length,parking:result.parkedBays,planMedianMs:+median(planner).toFixed(2),localMedianMs:+median(localPlanner).toFixed(2),mesh16MedianMs:+median(meshTimes).toFixed(2),mesh16Vertices:vertices}));
