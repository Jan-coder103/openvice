import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { DEFAULT_WALKING_CAMERA, getWalkingCameraPlacement } from '../src/rendering/index.ts';

// R035/R055: projection fixtures use real Three.js math without another playable world.
test('walking camera projects north upward and east rightward across follow and resize', () => {
  for (const target of [{ x: -4, y: 0.9, z: 5 }, { x: 120, y: 3, z: -80 }]) {
    for (const aspect of [0.6, 1, 2]) {
      const placement = getWalkingCameraPlacement(target);
      const camera = new PerspectiveCamera(DEFAULT_WALKING_CAMERA.fov, aspect, 0.1, 300);
      camera.position.copy(placement.position);
      camera.rotation.set(-DEFAULT_WALKING_CAMERA.pitchDegrees * Math.PI / 180, 0, 0);
      camera.updateMatrixWorld();
      const center = new Vector3(target.x, target.y, target.z).project(camera);
      const north = new Vector3(target.x, target.y, target.z - 1).project(camera);
      const east = new Vector3(target.x + 1, target.y, target.z).project(camera);
      assert.ok(Math.abs(center.x) < 1e-12 && Math.abs(center.y) < 1e-12);
      assert.ok(north.y > center.y && Math.abs(north.x) < 1e-12);
      assert.ok(east.x > center.x && Math.abs(east.y) < 1e-12);
      assert.ok(center.z > -1 && center.z < 1);
    }
  }
});

test('walking tuning changes perspective scale and copies caller data', () => {
  const target = { x: 2, y: 1, z: 4 };
  const wide = new PerspectiveCamera(45, 1, 0.1, 300);
  const narrow = new PerspectiveCamera(20, 1, 0.1, 300);
  for (const camera of [wide, narrow]) {
    const config = { fov: camera.fov, pitchDegrees: 60, distance: 40 };
    const placement = getWalkingCameraPlacement(target, config);
    camera.position.copy(placement.position);
    camera.lookAt(target.x, target.y, target.z);
    camera.updateMatrixWorld();
    assert.ok(Math.abs(camera.position.distanceTo(new Vector3(target.x, target.y, target.z)) - 40) < 1e-12);
    placement.target.x = 100;
    assert.equal(target.x, 2);
  }
  const point = new Vector3(3, 1, 4);
  assert.ok(point.clone().project(narrow).x > point.clone().project(wide).x);
});

test('invalid camera inputs fail before renderer allocation', () => {
  for (const change of [{ fov: NaN }, { fov: 0 }, { fov: 90 }, { pitchDegrees: 0 },
    { pitchDegrees: 90 }, { distance: 0 }, { distance: Infinity }, { distance: 200 }]) {
    assert.throws(() => getWalkingCameraPlacement({ x: 0, y: 0, z: 0 }, { ...DEFAULT_WALKING_CAMERA, ...change }), /Invalid walking camera/);
  }
  assert.throws(() => getWalkingCameraPlacement({ x: NaN, y: 0, z: 0 }), /Invalid walking camera/);
});
