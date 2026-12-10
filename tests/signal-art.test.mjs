import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setTimeout} from 'node:timers/promises';
import {Group} from 'three/webgpu';
import {createSignalArt} from '../src/rendering/signals.ts';
import {createAssetRegistry} from '../src/assets/index.ts';
const registry=createAssetRegistry(JSON.parse(await readFile(new URL('../public/models/manifest.json',import.meta.url))));
const bytes=await readFile(new URL('../public/models/props/street/traffic-light-5e5ae6.glb',import.meta.url));
for(const missing of [false,true])test(`F068 ${missing?'missing':'registered'} signal art shares assets, updates lamps and releases resources`,async t=>{
 let fetches=0;t.mock.method(globalThis,'fetch',async()=>{fetches++;return missing?new Response(null,{status:404}):new Response(new Uint8Array(bytes));});
 const scene=new Group(),art=createSignalArt(scene,registry);
 const heads=Array.from({length:8},(_,i)=>({id:`signal:${i}`,junction:'lit',movement:'main',x:i*3,z:0,yaw:0,
  stops:[{x:i*3,z:3,width:3,yaw:0}],color:'red'}));
 try{
  art.update(heads);
  for(let i=0;i<200 && art.snapshot().art.models['traffic-light-5e5ae6']==='loading';i++)await setTimeout(5);
  assert.equal(art.snapshot().art.models['traffic-light-5e5ae6'],missing?'unavailable':'ready');
  assert.equal(fetches,1);assert.equal(art.snapshot().heads.length,8);
  assert.equal(art.snapshot().art.fallbackPieces,missing?8:0);
  const root=scene.children[0],group=root.children.find(c=>c.type==='Group');
  const [fallback,red,amber,green,cap]=group.children;
  assert.equal(fallback.visible,missing);assert.equal(red.material.color.getHexString(),'ff3326');
  assert.equal(amber.material.color.getHexString(),'152426');
  art.update(heads.map(h=>({...h,color:'green'})));
  assert.equal(green.material.color.getHexString(),'34fa93');assert.equal(cap.material,green.material);
  assert.equal(red.material.color.getHexString(),'152426');assert.equal(fetches,1);
  art.update([]);assert.equal(root.children.length,0);assert.deepEqual(art.snapshot().heads,[]);
  art.update(heads.slice(0,2));assert.equal(art.snapshot().heads.length,2);assert.equal(fetches,1);
 }finally{art.dispose();}
 assert.equal(scene.children.length,0);assert.deepEqual(art.snapshot().art.models,{});
});
