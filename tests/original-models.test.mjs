import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Box3,Vector3} from 'three';
import {specifications} from '../scripts/models/original-models.mjs';
const expected=[[.97,1.38,2.1],[2.12,1.48,4.34],[2.25,1.29,4.59],[2.38,1.16,4.74],[.97,1.38,1.94],[1.18,.97,2.96],[16.4,8,14.4],[40.4,10.15,28.4],[22.4,5.94,17.4],[11.17,7.5,14.59],[3.96,4.64,3.99]];
for(const [i,[id,category]] of specifications.entries())test(`original ${id} GLB loads with finite ground-aligned meter-scale geometry and CC BY credit`,async()=>{
 const bytes=await readFile(new URL(`../public/models/${category}/codex-${id}.glb`,import.meta.url));
 const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const root=scene.children[0];assert.equal(root.userData.creator,'Codex');assert.equal(root.userData.license,'CC-BY-4.0');
 const bounds=new Box3().setFromObject(scene),size=bounds.getSize(new Vector3()).toArray();for(let j=0;j<3;j++)assert.ok(Math.abs(size[j]-expected[i][j])<.025,`${size} differs from reviewed dimensions`);
 assert.ok(bounds.min.y>=-.001);assert.ok(bounds.min.y<.15);
 let triangles=0;scene.traverse(o=>{if(!o.isMesh)return;assert.equal(o.material.roughness,.85);assert.equal(o.material.metalness,0);const a=o.geometry.attributes.position.array;assert.ok(Array.from(a).every(Number.isFinite));triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});assert.ok(triangles>10&&triangles<10000);
});
