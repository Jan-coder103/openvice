import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getTransferArtPose } from '../src/rendering/transfer-art.ts';

test('F048 resident transfer crosses reach, duck and settled seat poses', () => {
  const at = progress => getTransferArtPose({phase:'enter',progress});
  assert.deepEqual(at(0),{reach:0,duck:0,bend:0,lean:0});
  assert.ok(at(.38).reach > .8);
  assert.ok(at(.61).duck > .9);
  assert.deepEqual(at(1),{reach:0,duck:0,bend:1,lean:.1});
  for(let i=0;i<=20;i++){
    const pose=at(i/20);
    assert.ok(Object.values(pose).every(n=>Number.isFinite(n)&&n>=0&&n<=1));
  }
});

test('F048 exit reverses the enter choreography and clamps invalid progress', () => {
  const at=(phase,progress)=>getTransferArtPose({phase,progress});
  for(const p of [0,.125,.25,.5,.75,.875,1]) assert.deepEqual(at('exit',p),at('enter',1-p));
  assert.deepEqual(at('enter',-1),at('enter',0));
  assert.deepEqual(at('exit',2),at('exit',1));
  assert.deepEqual(at('enter',NaN),at('enter',0));
});

test('F048 applies the pose to real resident bones without drift or NPC changes', async () => {
  const { readFile } = await import('node:fs/promises');
  const { setTimeout } = await import('node:timers/promises');
  const { Group } = await import('three/webgpu');
  const { createResidentLayer } = await import('../src/rendering/residents.ts');
  const bytes = await readFile(new URL('../public/models/characters/suburban-resident-a9db9c.glb', import.meta.url));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(new Uint8Array(bytes));
  const scene = new Group();
  const layer = createResidentLayer(scene, {getModelUrl: () => 'resident.glb'});
  try {
    const player=layer.add('player',true);
    const npc=layer.add('npc');
    const pose={x:0,z:0,yaw:0,motion:'idle',seconds:0};
    for(let i=0;i<200 && player.state()==='loading';i++) await setTimeout(5);
    assert.equal(player.state(),'ready');
    player.move(pose);
    npc.move(pose);
    const [playerGroup,npcGroup]=scene.children;
    const playerKnee=playerGroup.getObjectByName('LeftLeg');
    const npcKnee=npcGroup.getObjectByName('LeftLeg');
    const rest=playerKnee.quaternion.clone();
    const npcRest=npcKnee.quaternion.clone();
    const enter={...pose,transfer:{phase:'enter',progress:.72}};
    player.move(enter);
    const bent=playerKnee.quaternion.clone();
    assert.ok(rest.angleTo(bent)>.5);
    for(let i=0;i<5;i++)player.move(enter);
    assert.ok(bent.angleTo(playerKnee.quaternion)<1e-6);
    assert.ok(npcRest.angleTo(npcKnee.quaternion)<1e-6);
    player.move(pose);
    assert.ok(rest.angleTo(playerKnee.quaternion)<1e-6);
  } finally {
    layer.dispose();
    globalThis.fetch=originalFetch;
  }
  assert.equal(scene.children.length,0);
});

test('prone swimming alternates the real rig arms over one crawl cycle and clears on shore', async () => {
  const { readFile } = await import('node:fs/promises');
  const { setTimeout } = await import('node:timers/promises');
  const { Group, Vector3 } = await import('three/webgpu');
  const { createResidentLayer } = await import('../src/rendering/residents.ts');
  const bytes = await readFile(new URL('../public/models/characters/suburban-resident-a9db9c.glb', import.meta.url));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(new Uint8Array(bytes));
  const scene = new Group();
  const layer = createResidentLayer(scene, {getModelUrl: () => 'resident.glb'});
  try {
    const player=layer.add('player',true);
    const npc=layer.add('npc');
    const land={x:0,z:0,yaw:0,motion:'idle',seconds:0,footY:.25};
    for(let i=0;i<200 && player.state()==='loading';i++) await setTimeout(5);
    assert.equal(player.state(),'ready');
    const group=scene.children[0];
    const hand=(side)=>group.getObjectByName(side+'Hand').getWorldPosition(new Vector3());
    const leftArm=group.getObjectByName('LeftArm');
    const swim=(seconds)=>player.move({...land,swimming:true,seconds});
    swim(0);
    assert.ok(hand('Left').z-hand('Right').z > .6);
    swim(.325);
    assert.ok(hand('Right').y-hand('Left').y > .35);
    swim(.65);
    assert.ok(hand('Right').z-hand('Left').z > .6);
    const stroke=leftArm.quaternion.clone();
    for(let i=0;i<5;i++)swim(.65);
    assert.ok(stroke.angleTo(leftArm.quaternion)<1e-6);
    player.move({...land,seconds:.65});
    npc.move({...land,seconds:.65});
    assert.equal(group.rotation.x,0);
    assert.ok(scene.children[1].getObjectByName('LeftArm').quaternion.angleTo(leftArm.quaternion)<1e-6);
  } finally {
    layer.dispose();
    globalThis.fetch=originalFetch;
  }
  assert.equal(scene.children.length,0);
});
