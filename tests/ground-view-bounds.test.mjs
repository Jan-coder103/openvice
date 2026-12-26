import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { createGroundViewBounds } from '../src/rendering/ground-view-bounds.ts';
import { getWalkingCameraPlacement, DEFAULT_WALKING_CAMERA } from '../src/rendering/index.ts';
import { fitDebugZoom } from '../src/debug/zoom.ts';

// Exact pre-#163 implementation, including normalized rays and negative floor.
function original(camera, floor) {
  camera.updateMatrixWorld();
  const points=[-1,1].flatMap(x=>[-1,1].map(y=>{
    const ray=new Vector3(x,y,0).unproject(camera).sub(camera.position).normalize();
    if(ray.y>=0)throw Error('Ground view crosses the horizon.');
    return camera.position.clone().addScaledVector(ray,(Math.min(0,floor)-camera.position.y)/ray.y);
  }));
  return {min:{x:Math.min(...points.map(p=>p.x)),z:Math.min(...points.map(p=>p.z))},max:{x:Math.max(...points.map(p=>p.x)),z:Math.max(...points.map(p=>p.z))}};
}

test('ground view reads preserve exact legacy bounds across yaw, lens, aspect, flight and quarry floor',()=>{
  const camera=new PerspectiveCamera(30,1,.1,300);let floor=0;
  const reader=createGroundViewBounds(camera,()=>floor);
  let samples=0;
  for(const [x,y,z] of [[216,0,-13],[1180,0,-278],[950,-4.8,-111],[20,-7,30],[450,60,20]]){
    floor=y;
    for(const yaw of [0,.45,Math.PI/2,Math.PI,4.7]){
      const p=getWalkingCameraPlacement({x,y,z},DEFAULT_WALKING_CAMERA,yaw);
      camera.position.set(p.position.x,p.position.y,p.position.z);
      camera.rotation.set(-DEFAULT_WALKING_CAMERA.pitchDegrees*Math.PI/180,yaw,0,'YXZ');
      for(const aspect of [480/320,1735/801,331/866])for(const zoom of [.7,1,1.5,2.75]){
        camera.aspect=aspect;camera.zoom=zoom;camera.updateProjectionMatrix();
        const want=original(camera,floor),got=reader.read();
        assert.deepEqual(got,want);assert.deepEqual(reader.read(),want);
        got.min.x=999999;assert.deepEqual(reader.read(),want);
        samples++;
      }
    }
  }
  assert.deepEqual(reader.snapshot(),{reads:samples*3,calculations:samples,cacheHits:samples*2,rays:samples*4});
});

test('zoom fitting never accidentally reuses a different candidate; horizon rejection is preserved',()=>{
  const camera=new PerspectiveCamera(30,1.8,.1,300);camera.position.set(0,40,30);camera.rotation.x=-55*Math.PI/180;
  const reader=createGroundViewBounds(camera,()=>0);
  const fit=fitDebugZoom(70,percent=>{camera.zoom=percent/100;camera.updateProjectionMatrix();return reader.read()},bounds=>bounds.max.x-bounds.min.x<50);
  assert.deepEqual(fit.value,original(camera,0));assert.deepEqual(reader.read(),fit.value);
  camera.rotation.x=0;assert.throws(()=>reader.read(),/horizon/);
});
