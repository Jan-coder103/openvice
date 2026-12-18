import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMapDataCache, createMapPreparation } from '../src/world/map-preparation.ts';
import { mapBuffers } from '../src/world/map-preparation-buffers.ts';
import { prepareMapData } from '../src/world/map-preparation-kernel.ts';
import { buildIslandMesh } from '../src/world/island.ts';
import { createIslandDraft, gridIndex } from '../src/editor/map.ts';

const request = { kind: 'tile', bounds: {min:{x:1120,z:-240},max:{x:1160,z:-200}},
  replace: new Set(), parking: [], parkingPads: [], foundations: true };

test('worker kernel preserves the exterior hotspot mesh and collision bytes', () => {
  const mesh = prepareMapData(structuredClone(request));
  assert.deepEqual(mesh, buildIslandMesh(request.bounds, 'tile', request.replace, [], true, [], true));
  assert.ok(mesh.positions.length > 0 && mesh.collider.indices.length > 0);
  const transfers = mapBuffers(mesh);
  const recipient = structuredClone(mesh, {transfer:transfers});
  assert.ok(recipient.positions.length > 0);
  assert.ok(transfers.every(b => b.byteLength === 0)); // buffers move to the requester
});
test('byte and entry limits evict the least recently used result without double-counting views', () => {
  const lru = createMapDataCache(34, 3);
  const payload = () => { const data=new Uint8Array(10);return {a:data,b:data.subarray(2)}; };
  lru.put('a',payload()); lru.put('b',payload()); lru.get('a'); lru.put('c',payload());
  assert.equal(lru.has('b'),false);
  assert.deepEqual(lru.snapshot(), {bytes:24,entries:2,maxBytes:34,maxEntries:3});
  lru.clear();
  assert.equal(lru.snapshot().bytes,0);
});
test('one worker prioritizes demand, ignores cancelled requests and reuses finished buffers', async () => {
  const sent=[];
  const worker={postMessage(r){sent.push(r);},terminate(){}};
  const service=createMapPreparation(()=>worker);
  const job=service.prepare('a',request);
  assert.equal(service.prefetch('spare',request),false);
  const queued=new AbortController();
  const aborted=service.prepare('stale',request,queued.signal);
  queued.abort();
  await assert.rejects(aborted,{name:'AbortError'});
  const data=prepareMapData(request);
  worker.onmessage({data:{ok:true,data}});
  assert.equal((await job).source,'worker');
  assert.equal((await service.prepare('a',request)).source,'cache');
  assert.equal(sent.length,1);
  assert.equal(service.prefetch('b',request),true);
  const demand=service.prepare('b',request);
  worker.onmessage({data:{ok:true,data}});
  assert.equal((await demand).source,'worker');
  assert.equal(sent.length,2);
  service.dispose();
  assert.equal(service.snapshot().entries,0);
});
test('different custom edits produce fresh terrain; a missing worker can use the same local kernel', async () => {
  const maps=createMapPreparation(()=>{throw Error('Worker blocked');});
  const map=createIslandDraft(1);
  map.land[gridIndex(32,32)]=1;
  const first=await maps.prepare(JSON.stringify(map),{kind:'custom',map});
  assert.equal(first.source,'fallback');
  const repeated=await maps.prepare(JSON.stringify(map),{kind:'custom',map});
  assert.equal(repeated.source,'cache');
  map.land[gridIndex(33,32)]=2;
  const second=await maps.prepare(JSON.stringify(map),{kind:'custom',map});
  assert.equal(second.source,'fallback');
  assert.notDeepEqual(first.data.mesh.positions,second.data.mesh.positions);
  maps.dispose();
});
