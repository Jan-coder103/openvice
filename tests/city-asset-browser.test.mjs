import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile,writeFile,mkdir,mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { ASSET_PAGE_SIZE, RECENT_LIMIT, assetPage, browserAssets, emptyAssetPreferences,
  favoriteAsset, readAssetPreferences, sampleAsset, useAsset } from '../src/editor/city-asset-browser.ts';
import { checkThumbnails } from '../scripts/models/check-thumbnails.mjs';
const registry=createAssetRegistry(JSON.parse(await readFile(new URL('../public/models/manifest.json',import.meta.url))));
const catalog=createEditorCatalog(registry);
const prefs=emptyAssetPreferences();
test('F144 every catalog and legacy entry is reachable on bounded pages and filterable',()=>{
  const all=browserAssets(catalog,prefs,'all'),seen=[];
  assert.equal(all.length,274);
  for(let i=0;i<assetPage(all,0).count;i++){
    const p=assetPage(all,i);assert.ok(p.ids.length<=ASSET_PAGE_SIZE);seen.push(...p.ids);
  }
  assert.equal(new Set(seen).size,274);assert.deepEqual(seen,all);
  assert.ok(all.includes('legacy:house'));
  assert.ok(browserAssets(catalog,prefs,'all','minivan','vehicles/land','vehicle-spawn').includes('family-minivan-924de0'));
  assert.ok(!browserAssets(catalog,prefs,'all','minivan','','vehicle-spawn').includes('legacy:minivan'));
  assert.deepEqual(browserAssets(catalog,prefs,'all','not-an-asset'),[]);
  assert.equal(assetPage(all,999).page,17);
});
test('F144 preferences persist bounded deduplicated valid IDs independently of city state',()=>{
  const ids=browserAssets(catalog,prefs,'all');
  let p=favoriteAsset(prefs,ids[0]);p=favoriteAsset(p,ids[30]);p=favoriteAsset(p,ids[0]);
  for(const id of ids)p=useAsset(p,id);
  const restored=readAssetPreferences(JSON.stringify(p),catalog);
  assert.deepEqual(restored,p);assert.equal(p.recent.length,RECENT_LIMIT);
  assert.deepEqual(browserAssets(catalog,p,'favorites'),[ids[30]]);
  assert.deepEqual(browserAssets(catalog,p,'recent'),ids.slice(-RECENT_LIMIT).reverse());
  assert.deepEqual(readAssetPreferences('invalid',catalog),prefs);
  assert.deepEqual(readAssetPreferences(JSON.stringify({version:1,favorites:['unknown',ids[0],ids[0]],recent:[null,ids[1]]}),catalog),
    {version:1,favorites:[ids[0]],recent:[ids[1]]});
});
test('F144 eyedropper copies exact supported role, yaw, scale without geometry edits',()=>{
  const p={id:'p1',assetId:'palm-tree-a307da',point:{x:1,z:2},yaw:.73,scale:1.5,role:'static',origin:'manual',parcelId:null};
  const before=JSON.stringify(p);
  assert.deepEqual(sampleAsset(catalog,p),{assetId:p.assetId,role:'static',scale:1.5,yaw:.73});
  assert.equal(JSON.stringify(p),before);
  assert.equal(sampleAsset(catalog,{...p,assetId:'family-minivan-924de0',role:'vehicle-spawn',scale:1}).role,'vehicle-spawn');
  assert.equal(sampleAsset(catalog,{...p,role:'road-fixture'}).role,'static');
  assert.equal(sampleAsset(catalog,{...p,assetId:'legacy:minivan',scale:1}).assetId,'legacy:minivan');
  for(const q of [undefined,{...p,assetId:'unknown'},{...p,scale:.8},{...p,role:'unknown'},
    {...p,authored:{detail:{}}},{...p,authored:{facade:{}}},{...p,authored:{axisScale:[1,2,1]}}])assert.ok(sampleAsset(catalog,q).error);
});
test('F144 all shipped thumbnail slots are hash-bound to exact GLB and alias revisions',async()=>{
  const allowed=new Set();
  assert.equal(await checkThumbnails({publicDir:'public',evidenceRoot:'.',registry,allowed}),18);
  assert.equal(allowed.size,18);
});

test('F144 packaging rejects stale source revision and duplicate atlas slot',async t=>{
  const root=await mkdtemp(join(tmpdir(),'editor-thumbs-'));t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(root,'src/assets'),{recursive:true});
  const data=JSON.parse(await readFile('src/assets/catalog-thumbnails.json','utf8'));
  const check=()=>checkThumbnails({publicDir:'public',evidenceRoot:root,registry,allowed:new Set()});
  data.entries['legacy:house'].sha256='0'.repeat(64);
  await writeFile(join(root,'src/assets/catalog-thumbnails.json'),JSON.stringify(data));
  await assert.rejects(check(),/Missing or stale thumbnail source/);
  const original=JSON.parse(await readFile('src/assets/catalog-thumbnails.json','utf8'));
  const entries=Object.values(original.entries);entries[1].sheet=entries[0].sheet;entries[1].slot=entries[0].slot;
  await writeFile(join(root,'src/assets/catalog-thumbnails.json'),JSON.stringify(original));
  await assert.rejects(check(),/Missing or stale thumbnail source/);
});
