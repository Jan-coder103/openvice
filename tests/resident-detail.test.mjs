import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { Group } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createResidentLayer } from '../src/rendering/residents.ts';
import { chooseNpcDetail, RESIDENT_MODELS, RESIDENT_TRIANGLES } from '../src/rendering/resident-detail.ts';

const models = await Promise.all(Object.entries(RESIDENT_MODELS).map(async ([level, id]) =>
  [level, id, await readFile(new URL(`../public/models/characters/${id}.glb`, import.meta.url))]));
const bytesById = new Map(models.map(([, id, bytes]) => [id, bytes]));
const skinned = group => group.getObjectByName('body');
async function until(predicate) {
  for (let i=0;i<200 && !predicate();i++) await setTimeout(5);
  assert.ok(predicate(), 'resident asset did not reach expected state');
}
const pose = (x, seconds = .51) => ({x,z:0,yaw:0,motion:'walk',seconds});

test('F056 selects NPC detail by horizontal distance with an 18–22 m hysteresis band', () => {
  const focus = {x:100,z:-30};
  for (const [distance, current, expected] of [[17.9,'far','near'],[18,'far','far'],[20,'near','near'],
    [21.9,'near','near'],[22,'near','far'],[20,undefined,'far'],[19.9,undefined,'near']]) {
    assert.equal(chooseNpcDetail({x:100,z:-30-distance},focus,current),expected);
  }
  assert.equal(chooseNpcDetail({x:118,z:-12},focus,'near'),'far');
});

test('F056 the original and both NPC exports preserve exact bone bindings and animation tracks', async () => {
  const assets = await Promise.all(models.map(async ([level, , bytes]) => {
    const {scene,animations}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
    const skin=skinned(scene);
    let tris=0;
    scene.traverse(o=>{if(o.isSkinnedMesh)tris+=o.geometry.index.count/3});
    assert.equal(tris,RESIDENT_TRIANGLES[level]);
    return {bones:skin.skeleton.bones.map(b=>[b.name,b.parent?.name,b.matrix.toArray()]),
      binds:skin.skeleton.boneInverses.map(m=>m.toArray()), bind:skin.bindMatrix.toArray(),
      animations:animations.map(c=>[c.name,c.duration,c.tracks.map(t=>[t.name,t.times,t.values])])};
  }));
  assert.deepEqual(assets[1],assets[0]);
  assert.deepEqual(assets[2],assets[0]);
});

test('F056 live residents share each reduced mesh and switch without rebuilding the rig or touching the player', async () => {
  const originalFetch=globalThis.fetch, requests=[], registrations=[], prepared=[];
  globalThis.fetch=async id=>{requests.push(id);return new Response(bytesById.get(id));};
  const scene=new Group(), focus={x:0,z:0};
  const layer=createResidentLayer(scene,{getModelUrl:id=>id},(rig,source)=>registrations.push([rig,skinned(source).geometry]),{focus:()=>focus,prepareMaterial:async(id,source)=>{assert.equal(source.parent,null);assert(skinned(source).isSkinnedMesh);prepared.push(id)}});
  try {
    const [walker,other]=[layer.add('walker'),layer.add('other')];
    walker.move(pose(9));other.move(pose(9));
    await until(()=>layer.snapshot().near===2 && requests.length===2);
    assert.deepEqual(requests,[RESIDENT_MODELS.near,RESIDENT_MODELS.far]);
    const player=layer.add('player',true);
    player.move(pose(9));
    await until(()=>player.state()==='ready');
    assert.deepEqual(prepared.sort(),Object.values(RESIDENT_MODELS).sort());
    const [walkSkin,otherSkin,playerSkin]=scene.children.map(skinned);
    assert.equal(walkSkin.geometry.index.count/3,RESIDENT_TRIANGLES.near);
    assert.equal(playerSkin.geometry.index.count/3,RESIDENT_TRIANGLES.player);
    assert.equal(walkSkin.geometry,otherSkin.geometry);
    const bone=walkSkin.skeleton.bones.find(b=>b.name==='LeftLeg');
    const near=walkSkin.geometry, rotation=bone.quaternion.clone();
    focus.x=-14;
    walker.move(pose(9));
    await until(()=>{
      walker.move(pose(9));
      return layer.snapshot().far===1;
    });
    const far=walkSkin.geometry;
    assert.equal(far.index.count/3,RESIDENT_TRIANGLES.far);
    assert.equal(layer.snapshot().near,1);
    assert.equal(otherSkin.geometry,near);
    assert.equal(skinned(scene.children[0]),walkSkin);
    assert.equal(bone,walkSkin.skeleton.bones.find(b=>b.name==='LeftLeg'));
    assert.ok(bone.quaternion.angleTo(rotation)<1e-6);
    assert.equal(skinned(registrations.at(-1)[0]),walkSkin);
    assert.equal(registrations.at(-1)[1],far);
    focus.x=-11;walker.move(pose(9));
    assert.equal(walkSkin.geometry,far);
    focus.x=-8;walker.move(pose(9));
    assert.equal(walkSkin.geometry,near);
    assert.equal(playerSkin.geometry.index.count/3,RESIDENT_TRIANGLES.player);
    assert.equal(requests.filter(id=>id===RESIDENT_MODELS.player).length,1);
  } finally {layer.dispose();globalThis.fetch=originalFetch;}
  assert.equal(scene.children.length,0);
});

test('F056 a missing near skin uses the other reduced level, while a fixed benchmark never substitutes it', async () => {
  const originalFetch=globalThis.fetch, requests=[];
  globalThis.fetch=async id=>{requests.push(id);return id===RESIDENT_MODELS.far
    ? new Response(bytesById.get(id)) : new Response(null,{status:404});};
  const liveScene=new Group(), fixedScene=new Group();
  const live=createResidentLayer(liveScene,{getModelUrl:id=>id});
  const fixed=createResidentLayer(fixedScene,{getModelUrl:id=>id},undefined,{fixedNpcDetail:'near'});
  try {
    const a=live.add('walker'),b=fixed.add('walker');
    await until(()=>a.state()==='ready' && b.state()==='unavailable');
    assert.equal(skinned(liveScene.children[0]).geometry.index.count/3,RESIDENT_TRIANGLES.far);
    assert.equal(skinned(fixedScene.children[0]),undefined);
    assert.equal(fixed.snapshot().fallbacks,1);
    assert.deepEqual(requests,[RESIDENT_MODELS.near,RESIDENT_MODELS.far,RESIDENT_MODELS.near]);
  } finally {live.dispose();fixed.dispose();globalThis.fetch=originalFetch;}
});
