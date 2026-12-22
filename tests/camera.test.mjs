import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { DEFAULT_WALKING_CAMERA, getWalkingCameraPlacement, createCameraHeading } from '../src/rendering/index.ts';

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

test('F029 camera projects vehicle facing upward through all headings and aspect ratios', () => {
  const target = { x: 120, y: 1, z: -35 };
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 2.8]) {
    for (const aspect of [.6, 1, 2]) {
      const placement = getWalkingCameraPlacement(target, DEFAULT_WALKING_CAMERA, yaw);
      const camera = new PerspectiveCamera(DEFAULT_WALKING_CAMERA.fov, aspect, .1, 300);
      camera.position.copy(placement.position);
      camera.rotation.set(-DEFAULT_WALKING_CAMERA.pitchDegrees * Math.PI / 180, yaw, 0, 'YXZ');
      camera.updateMatrixWorld();
      const center = new Vector3(target.x, target.y, target.z).project(camera);
      const forward = new Vector3(target.x - Math.sin(yaw), target.y, target.z - Math.cos(yaw)).project(camera);
      assert.ok(Math.abs(center.x) < 1e-12 && Math.abs(center.y) < 1e-12);
      assert.ok(forward.y > center.y && Math.abs(forward.x) < 1e-12);
    }
  }
});

test('F029 heading takes the short arc across wrap and restores exact north on foot', () => {
  const heading = createCameraHeading();
  for (let i = 0; i < 180; i++) heading.step(-.02, 1 / 60);
  const before = heading.getYaw();
  heading.step(.02, 1 / 60);
  const after = heading.getYaw();
  const change = Math.atan2(Math.sin(after - before), Math.cos(after - before));
  assert.ok(change > 0 && change < .01);
  assert.equal(heading.getYaw(0), before);
  for (let i = 0; i < 200; i++) heading.step(null, 1 / 60);
  assert.equal(heading.getYaw(), 0);
  assert.throws(() => heading.step(NaN, 1 / 60));
  assert.throws(() => heading.step(0, 0));
  assert.throws(() => heading.getYaw(Infinity));
});

test('F029 fixed-step heading and interpolation agree at 30 and 60 rendered FPS', () => {
  const run = cadence => {
    const heading = createCameraHeading();
    const result = [];
    for (let frame = 0; frame < cadence * 4; frame++) {
      for (let step = 0; step < 60 / cadence; step++) {
        const tick = frame * 60 / cadence + step;
        heading.step(tick < 120 ? 2.9 + tick / 180 : null, 1 / 60);
      }
      if ((frame + 1) % (cadence / 10) === 0) result.push(heading.getYaw(0));
    }
    return result;
  };
  assert.deepEqual(run(30), run(60));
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

test('Manual camera orbit holds its offset and is reversible without a yaw jump', () => {
  const heading = createCameraHeading();
  for (let i = 0; i < 50; i++) heading.step(null, 1 / 60, 1);
  assert.ok(heading.getYaw() > 1 && heading.getYaw() < 1.5);
  for (let i = 0; i < 180; i++) heading.step(null, 1 / 60);
  assert.ok(Math.abs(heading.getYaw() - 1.5) < 1e-5);
  for (let i = 0; i < 180; i++) heading.step(Math.PI / 2, 1 / 60);
  assert.ok(Math.abs(heading.getYaw() - (1.5 - Math.PI / 2)) < 1e-5);
  for (let i = 0; i < 50; i++) heading.step(null, 1 / 60, -1);
  for (let i = 0; i < 180; i++) heading.step(null, 1 / 60);
  assert.ok(Math.abs(heading.getYaw()) < 1e-5);
});

test('playtest lens uses calibrated walking and smooth speed-dependent car endpoints', async () => {
  const {createCameraLens, drivingCameraZoom, CLOSE_CAMERA_ZOOM} = await import('../src/rendering/camera.ts');
  for (const [touch, walk, slow, fast] of [[false,150,140,70], [true,160,125,95]]) {
    assert.equal(drivingCameraZoom(0, touch), slow);
    assert.equal(drivingCameraZoom(3, touch), slow);
    assert.equal(drivingCameraZoom(13.5, touch), (slow + fast) / 2);
    assert.equal(drivingCameraZoom(24, touch), fast);
    assert.equal(drivingCameraZoom(36, touch), fast);
    const lens = createCameraLens(touch, true);
    assert.equal(lens.getZoom(), walk);
    lens.step(0, true, false, 1/60);
    assert.ok(lens.getZoom() < walk && lens.getZoom() > slow);
    assert.ok(lens.getZoom(.5) < walk && lens.getZoom(.5) > lens.getZoom());
    for (let i=0;i<100;i++) lens.step(24, true, false, 1/60);
    assert.equal(lens.getZoom(), fast);
    lens.step(24, true, true, 1/60);
    assert.ok(lens.isClose() && lens.getZoom() > fast && lens.getZoom() < CLOSE_CAMERA_ZOOM);
    for (let i=0;i<100;i++) lens.step(null, false, true, 1/60);
    assert.equal(lens.getZoom(), CLOSE_CAMERA_ZOOM);
    for (let i=0;i<100;i++) lens.step(null, false, false, 1/60);
    assert.equal(lens.getZoom(), walk);
    assert.equal(lens.isClose(), false);
  }
  assert.equal(createCameraLens(true, false).getZoom(), 100);
});

test('touch camera buttons turn the view toward the arrow and cancel together', async () => {
  const { cameraOrbitFromButtons, combineCameraOrbit, createCameraHeading } =
    await import('../src/rendering/camera.ts');
  assert.equal(cameraOrbitFromButtons(false, false), 0);
  assert.equal(cameraOrbitFromButtons(true, true), 0);
  // View forward is (-sin yaw, -cos yaw): looking right (east of north)
  // needs yaw to fall, so the right button contributes negative orbit.
  assert.equal(cameraOrbitFromButtons(false, true), -1);
  assert.equal(cameraOrbitFromButtons(true, false), 1);
  assert.equal(combineCameraOrbit(1, 1), 1);
  assert.equal(combineCameraOrbit(-1, 1), 0);
  assert.equal(combineCameraOrbit(NaN, 1), 0);
  const heading = createCameraHeading();
  for (let i = 0; i < 30; i++) heading.step(null, 1 / 60, cameraOrbitFromButtons(false, true));
  assert.ok(heading.getYaw() < -0.5, 'holding right turns the view right');
  // Same orbit input while seated: offset rides on the vehicle heading.
  const driving = createCameraHeading();
  for (let i = 0; i < 30; i++) driving.step(0.4, 1 / 60, cameraOrbitFromButtons(true, false));
  for (let i = 0; i < 240; i++) driving.step(0.4, 1 / 60);
  const expected = Math.atan2(Math.sin(0.4 + Math.PI + 0.9), Math.cos(0.4 + Math.PI + 0.9));
  assert.ok(Math.abs(driving.getYaw() - expected) < 0.05);
});
