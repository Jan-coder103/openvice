import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { cameraMotion,objectRotationRate,objectRotationDelta,OBJECT_TAP_RADIANS } from '../src/editor/city-motion.ts';
import { createCity } from '../src/editor/city.ts';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { cityPlayPlacements,cityPlacementCollider,cityPlacementPose,combineCityColliders } from '../src/editor/city-placement-art.ts';
const catalog=createEditorCatalog(createAssetRegistry(JSON.parse(await readFile(new URL('../public/models/manifest.json',import.meta.url)))));
function docFixture(){const doc=createCity(512,'Polish',202,'polish-test');for(const tx of [3,4,5])for(const tz of [3,4,5])doc.tiles.push({tx,tz,surfaces:[2,256],heights:Array(289).fill(.25)});return doc;}
function placement(id,assetId,x,z,extra={}){return {id,assetId,point:{x,z},yaw:.3,scale:1,origin:'manual',parcelId:null,role:'static',...extra};}
test('D-202 camera accelerates without repeat delay, normalizes diagonals and settles independently of refresh rate',()=>{
  function run(hz,x,y){let v={x:0,y:0},distance=0;for(let i=0;i<hz;i++){const m=cameraMotion(v,x,y,1/hz);v=m.velocity;distance+=Math.hypot(m.delta.x,m.delta.y);}return {v,distance};}
  const a=run(30,1,0),b=run(120,1,0),d=run(60,1,1);
  assert.ok(a.distance>550&&a.distance<680);assert.ok(Math.abs(a.distance-b.distance)<.01);assert.ok(Math.abs(a.distance-d.distance)<.01);
  assert.ok(cameraMotion({x:0,y:0},0,1,1/60).delta.y>0);
  let v=a.v;for(let i=0;i<60;i++)v=cameraMotion(v,0,0,1/60).velocity;assert.deepEqual(v,{x:0,y:0});
  assert.ok(cameraMotion(v,1,0,10).delta.x<82);
  assert.ok(OBJECT_TAP_RADIANS<Math.PI/12);
  assert.ok(objectRotationRate(.6)>objectRotationRate(0));assert.equal(objectRotationRate(10),objectRotationRate(.9));assert.ok(Math.abs(objectRotationDelta(0,.3)+objectRotationDelta(.3,1)-objectRotationDelta(0,1))<1e-10);
});
test('D-202 spatial Play residency includes dense vegetation and many distinct reviewed sources',()=>{
  const doc=docFixture();
  const sources=catalog.entries.filter(e=>e.source.kind==='model').slice(0,40);
  for(let i=0;i<150;i++)doc.placements.push(placement('p'+i,'palm-tree-a307da',-48+i%15*7,-35+Math.floor(i/15)*7));
  for(let i=0;i<sources.length;i++)doc.placements.push(placement('m'+i,sources[i].id,-48+i%10*7,60+Math.floor(i/10)*7));
  doc.placements.push(placement('far','palm-tree-a307da',-250,-250),placement('unknown','missing',0,0));
  const near=cityPlayPlacements(doc,catalog,{x:0,z:0});
  assert.equal(near.length,190);assert.ok(near.filter(e=>e.p.assetId==='palm-tree-a307da').length>=150);
  assert.ok(new Set(near.map(e=>e.p.assetId)).size>=40);
  assert.ok(!near.some(e=>['far','unknown'].includes(e.p.id)));
});
test('D-202 shared collision shapes match world poses, tree proxies, fitted cars and omitted non-solid art',()=>{
  const doc=docFixture();
  const palm=placement('p','palm-tree-a307da',0,0,{scale:1.5}),house=placement('h','legacy:house',10,10);
  const a=cityPlacementCollider(doc,catalog,palm),b=cityPlacementCollider(doc,catalog,house),car=placement('car','legacy:minivan',20,20,{role:'vehicle-spawn'});
  assert.ok(a.indices.length&&b.indices.length);
  const pose=cityPlacementPose(doc,catalog,car);assert.deepEqual(pose.position,[20,.275,20]);assert.deepEqual(pose.scale,[.84,.84,.84]);
  const c=cityPlacementCollider(doc,catalog,car,true);assert.ok(c.indices.length);
  const merged=combineCityColliders([a,b,c,null]);assert.equal(merged.vertices.length,a.vertices.length+b.vertices.length+c.vertices.length);
  assert.equal(merged.indices[a.indices.length],b.indices[0]+a.vertices.length/3);
  assert.equal(cityPlacementCollider(doc,catalog,placement('actor','arched-black-cat-407cf6',0,0,{role:'actor-marker'})),null);
});
