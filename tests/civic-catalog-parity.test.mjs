import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {catalogTileArtForTests} from '../src/world/catalog-tile-art.ts';
import {buildIslandMesh} from '../src/world/island.ts';
import {createEditorCatalog} from '../src/assets/catalog.ts';
import {createAssetRegistry} from '../src/assets/index.ts';
import manifest from '../public/models/manifest.json' with {type:'json'};
import placements from '../src/world/catalog-placement-data.json' with {type:'json'};

test('F141 follow-up civic GLB faces preserve D-194 winding, color and night finish',()=>{
  const faces=catalogTileArtForTests({min:{x:1078,z:-180},max:{x:1114,z:-120}},'courthouse');
  assert.equal(faces.length,5056);
  // Golden hash captured from the pre-export D-194 emitter at 0.1 mm.
  const hash=createHash('sha256').update(JSON.stringify(faces.map(f=>[
    f.verts.flat().map(n=>Math.round(n*1e4)),f.color,f.finish]))).digest('hex');
  assert.equal(hash,'9e589edba163d11c2bb06b563fb145b9f7913812399dbf48a866f52fb1390636');
  assert.equal(faces.filter(f=>f.finish===6).length,370);
  assert.equal(faces.filter(f=>f.finish===7).length,230);
  const catalog=createEditorCatalog(createAssetRegistry(manifest));
  assert.equal(catalog.get('procedural-courthouse').zoning,null);
  assert.equal(catalog.get('procedural-police-hq').zoning,null);
  const civic=placements.filter(p=>p.family==='courthouse');
  assert.equal(civic.length,33);
  assert.equal(new Set(civic.map(p=>p.id)).size,19);
  for(const p of civic) assert.deepEqual(catalog.get(p.id).source,{kind:'model',modelId:p.id});
});
test('F141 follow-up civic collision and vehicle barriers match all nine original cells',()=>{
  const golden=JSON.parse(readFileSync(new URL('./fixtures/f126-collider-golden.json',import.meta.url),'utf8'));
  const hash=v=>createHash('sha256').update(Buffer.from(v?.buffer??new ArrayBuffer(0))).digest('hex');
  assert.equal(golden.length,9);
  for(const sample of golden){
    const data=buildIslandMesh(sample.bounds);
    assert.equal(hash(data.collider?.vertices),sample.vertices);
    assert.equal(hash(data.collider?.indices),sample.indices);
    assert.equal(hash(data.vehicleBarrier?.vertices),sample.vehicleVertices);
    assert.equal(hash(data.vehicleBarrier?.indices),sample.vehicleIndices);
  }
});
