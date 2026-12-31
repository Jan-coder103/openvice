import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import placements from '../src/world/catalog-placement-data.json' with {type:'json'};
import golden from './fixtures/f141-palm-ridge-art.json' with {type:'json'};
import collision from './fixtures/f141-palm-ridge-collider.json' with {type:'json'};
import manifest from '../public/models/manifest.json' with {type:'json'};
import {buildIslandMesh} from '../src/world/island.ts';
import {loadCatalogMeshForTests,catalogTileArtForTests} from '../src/world/catalog-tile-art.ts';
import {createAssetRegistry} from '../src/assets/index.ts';
import {createEditorCatalog} from '../src/assets/catalog.ts';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
test('F141 follow-up: Palm Ridge fixed art is catalog-owned, with original face, palette and finish order and editor coverage',()=>{
 const models=placements.filter(p=>p.family==='palm-ridge');
 assert.equal(models.length,golden.length);
 assert.equal(new Set(models.map(p=>p.id)).size,14);
 const catalog=createEditorCatalog(createAssetRegistry(manifest));
 for(const [index,p] of models.entries()){
  const entry=catalog.get(p.id);
  assert.deepEqual(entry.source,{kind:'model',modelId:p.id});
  assert.equal(entry.collision.kind,'source-mesh');
  const [part,...extra]=loadCatalogMeshForTests(p.id);
  assert.equal(extra.length,0);
  const finishes=p.finishRuns.body.flatMap(([n,f])=>Array(n).fill(f));
  const hash=createHash('sha256');
  for(const a of [part.positions,part.colors])hash.update(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
  hash.update(Buffer.from(finishes));
  assert.deepEqual({id:p.id,position:p.position,faces:part.positions.length/9,hash:hash.digest('hex')},golden[index]);
  assert.equal(finishes.length,part.positions.length/9);
 }
 const art=catalogTileArtForTests({min:{x:760,z:-420},max:{x:860,z:-240}},'palm-ridge');
 assert.equal(art.length,2482);
 assert.ok(art.some(face=>face.finish===6),'lamp finish');
});
test('F141 follow-up: Palm Ridge retains all 45 original collision and vehicle barrier hashes',()=>{
 const hash=a=>digest(Buffer.from(a?.buffer??new ArrayBuffer(0)));
 for(const row of collision){
  const m=buildIslandMesh(row.bounds);
  assert.equal(hash(m.collider?.vertices),row.vertices);
  assert.equal(hash(m.collider?.indices),row.indices);
  assert.equal(hash(m.vehicleBarrier?.vertices),row.vehicleVertices);
  assert.equal(hash(m.vehicleBarrier?.indices),row.vehicleIndices);
 }
});
