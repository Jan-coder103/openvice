/** Isolated editor planning measurement; no renderer, GPU, physics or browser. */
import fs from 'node:fs';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createCity, createCityHistory, cityTilesPerSide } from '../src/editor/city.ts';
import { planZoning, previewZoning } from '../src/editor/city-zoning.ts';
const catalog=createEditorCatalog(createAssetRegistry(JSON.parse(fs.readFileSync(new URL('../public/models/manifest.json',import.meta.url)))));
const doc=createCity(2048,'Zoning benchmark',138,'city-zoning-benchmark');
for(let z=0;z<cityTilesPerSide(doc);z++)for(let x=0;x<cityTilesPerSide(doc);x++)doc.tiles.push({tx:x,tz:z,surfaces:[2,256],heights:Array(289).fill(.25)});
for(let i=0;i<16;i++){
  const z=-750+i*100,a={x:-430,z},b={x:430,z};
  doc.roadNodes.push({id:'node-'+i+'a',point:a,grade:0},{id:'node-'+i+'b',point:b,grade:0});
  doc.roadEdges.push({id:'edge-'+i,from:'node-'+i+'a',to:'node-'+i+'b',profile:'local',points:[a,b],grade:0,geometry:'polyline'});
}
for(let i=0;i<1000;i++)doc.placements.push({id:'place-'+i,assetId:'palm-tree-a307da',point:{x:500+i%20*10,z:-800+Math.floor(i/20)*30},yaw:0,scale:1,origin:'manual',parcelId:null,role:'static'});
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
for(const mode of ['zone-brush','zone-fill']){
  const selection={mode,points:[{x:0,z:16}],radius:12,kind:'residential',density:1};
  const preview=[],plan=[];
  let last;
  for(let i=0;i<9;i++){
    let t=performance.now();previewZoning(doc,selection);if(i>1)preview.push(performance.now()-t);
    t=performance.now();last=planZoning(doc,catalog,selection);if(i>1)plan.push(performance.now()-t);
  }
  if(last.error)throw Error(last.error);
  const copy=structuredClone(doc),history=createCityHistory();copy.nextId=last.nextId;history.commit(copy,last.ops);
  console.log(JSON.stringify({mode,extent:doc.extent,roadMetres:13760,existingObjects:doc.placements.length,
    built:last.built,vacant:last.vacant,previewMedianMs:+median(preview).toFixed(2),planMedianMs:+median(plan).toFixed(2),
    transactionBytes:Buffer.byteLength(JSON.stringify(last.ops)),undoRedoDeltaBytes:history.retainedBytes()}));
}
