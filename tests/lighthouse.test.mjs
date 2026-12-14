import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIslandMesh, isInsideBuildingSolid, isVegetationFootprintClear, surfaceAt } from '../src/world/island.ts';
import { LIGHTHOUSE, insideLighthouseFootprint } from '../src/world/lighthouse.ts';
import { lighthouseBeamState, createLighthouseBeam } from '../src/rendering/lighthouse-beam.ts';
import { sampleDayNight } from '../src/rendering/day-night.ts';
import { Group } from 'three/webgpu';

test('F085 tower collider belongs to one tile and the sidewalk approach is dry and continuous',()=>{
  const { center, entry, towerHeight, towerBounds, path, terrace }=LIGHTHOUSE;
  assert.equal(surfaceAt(entry),'concrete');
  for(let x=entry.x;x<=center.x;x+=.24)assert.equal(surfaceAt({x,z:entry.z}),'concrete','walk approach x='+x);
  for(const p of [...path,...terrace]){
    assert.notEqual(surfaceAt(p),'water');
    assert.notEqual(surfaceAt(p),'asphalt');
  }
  assert.equal(isInsideBuildingSolid(center,.25),true);
  assert.equal(insideLighthouseFootprint(entry,.25),false);
  assert.equal(isVegetationFootprintClear(towerBounds),false);
  const own=buildIslandMesh({min:{x:360,z:-200},max:{x:380,z:-180}});
  const neighbor=buildIslandMesh({min:{x:340,z:-200},max:{x:360,z:-180}});
  assert.equal(own.lighthouse,true);
  assert.equal(neighbor.lighthouse,undefined);
  assert.ok(own.collider.vertices.some((n,i)=>i%3===1&&Math.abs(n-towerHeight)<.001));
  assert.ok(neighbor.collider.vertices.every((n,i)=>i%3!==1||n<towerHeight));
  assert.deepEqual(buildIslandMesh({min:{x:360,z:-200},max:{x:380,z:-180}}).collider,own.collider);
});

test('F085 beam tracks F078 transitions, sweeps continuously and adds no dynamic light',()=>{
  const {center}=LIGHTHOUSE;
  const day=lighthouseBeamState(0,sampleDayNight(140).nightFactor,'high',center);
  const night=lighthouseBeamState(0,sampleDayNight(380).nightFactor,'high',center);
  const fade=lighthouseBeamState(0,sampleDayNight(359).nightFactor,'high',center);
  assert.equal(day.visible,false);
  assert.equal(night.opacity,1);
  assert.ok(fade.opacity>0&&fade.opacity<1);
  assert.ok(lighthouseBeamState(4,1,'high',center).yaw>night.yaw);
  assert.equal(lighthouseBeamState(16,1,'high',center).yaw,night.yaw);
  assert.equal(lighthouseBeamState(0,1,'high',{x:center.x+100,z:center.z}).visible,false);
  assert.ok(lighthouseBeamState(0,1,'low',center).length<night.length);
  const group=new Group();
  const layer=createLighthouseBeam(group);
  layer.update(3,1,'balanced',center);
  group.traverse(object=>assert.notEqual(object.isLight,true));
  assert.equal(layer.snapshot().visible,true);
  layer.dispose();
  assert.equal(group.children.length,0);
});
