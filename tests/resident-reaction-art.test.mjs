import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { Box3, Group } from 'three/webgpu';
import { sampleResidentReaction } from '../src/rendering/resident-reaction.ts';
import { createResidentLayer } from '../src/rendering/residents.ts';

test('F050 falls to a ground pose, then rises continuously through a brace', () => {
  const fall = progress => sampleResidentReaction({stage:'fall',progress});
  const rise = progress => sampleResidentReaction({stage:'get-up',progress});
  const standing = {pitch:0,offset:0,lift:0,brace:0,crouch:0};
  assert.deepEqual(fall(0),standing);
  assert.deepEqual(rise(1),standing);
  assert.deepEqual(fall(1),rise(0));
  assert.ok(fall(1).pitch > Math.PI*.46);
  assert.ok(rise(.35).crouch > .8);
  assert.ok(fall(.2).brace > .8);
  assert.deepEqual(fall(-5),standing);
  assert.deepEqual(fall(NaN),standing);
  for (let i=0;i<=200;i++) for (const pose of [fall(i/200),rise(i/200)]) {
    assert.ok(Object.values(pose).every(Number.isFinite));
    assert.ok(pose.lift > -.31 && pose.lift < .9);
    assert.ok(pose.offset >= 0 && pose.offset < .81);
  }
});

test('F050 real resident rig bends and recovers without accumulating or changing the player', async () => {
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async id=>new Response(await readFile(new URL(`../public/models/characters/${id}.glb`,import.meta.url)));
  const scene=new Group(), layer=createResidentLayer(scene,{getModelUrl: id=>id});
  try {
    const player=layer.add('player',true), npc=layer.add('resident:1');
    const pose={x:3,z:-2,yaw:Math.PI*.5,motion:'idle',seconds:0};
    for(let i=0;i<200 && (npc.state()==='loading' || player.state()==='loading');i++) await setTimeout(5);
    assert.equal(npc.state(),'ready');
    assert.equal(player.state(),'ready');
    player.move(pose);
    npc.move(pose);
    const [playerGroup,npcGroup]=scene.children;
    const playerKnee=playerGroup.getObjectByName('LeftLeg'), npcKnee=npcGroup.getObjectByName('LeftLeg');
    const npcRest=npcKnee.quaternion.clone(), playerRest=playerKnee.quaternion.clone();
    const down={...pose,reaction:{stage:'fall',progress:1}};
    npc.move(down);
    assert.ok(npcGroup.rotation.x > 1.5);
    assert.ok(npcGroup.position.x < 2.25);
    scene.updateMatrixWorld(true);
    const rig = npcGroup.children.find(child=>child.visible);
    const grounded = new Box3().setFromObject(rig,true);
    assert.ok(grounded.min.y >= -.08 && grounded.min.y < .12);
    assert.ok(grounded.max.y < .95);
    npc.move({...pose,reaction:{stage:'get-up',progress:.32}});
    const crouched=npcKnee.quaternion.clone();
    assert.ok(npcRest.angleTo(crouched) > .9);
    for(let i=0;i<6;i++) npc.move({...pose,reaction:{stage:'get-up',progress:.32}});
    assert.ok(npcKnee.quaternion.angleTo(crouched)<1e-6);
    assert.ok(playerKnee.quaternion.angleTo(playerRest)<1e-6);
    npc.move(pose);
    assert.ok(npcKnee.quaternion.angleTo(npcRest)<1e-6);
    assert.equal(npcGroup.rotation.x,0);
  } finally { layer.dispose(); globalThis.fetch=originalFetch; }
  assert.equal(scene.children.length,0);
});

test('F050 missing resident art uses the same laid-down capsule and settles upright', async () => {
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response(null,{status:404});
  const scene=new Group(), layer=createResidentLayer(scene,{getModelUrl:()=> 'missing.glb'});
  try {
    const npc=layer.add('resident:1');
    for(let i=0;i<200 && npc.state()==='loading';i++) await setTimeout(5);
    assert.equal(npc.state(),'unavailable');
    const [group]=scene.children, [capsule]=group.children;
    const pose={x:0,z:0,yaw:0,motion:'idle',seconds:0};
    assert.equal(capsule.visible,true);
    npc.move({...pose,reaction:{stage:'fall',progress:.86}});
    assert.ok(group.rotation.x > Math.PI/2);
    scene.updateMatrixWorld(true);
    const grounded = new Box3().setFromObject(capsule,true);
    assert.ok(grounded.min.y > 0 && grounded.min.y < .05);
    npc.move({...pose,reaction:{stage:'get-up',progress:1}});
    assert.equal(group.rotation.x,0);
    assert.equal(group.position.y,.026);
  } finally { layer.dispose(); globalThis.fetch=originalFetch; }
  assert.equal(scene.children.length,0);
});
