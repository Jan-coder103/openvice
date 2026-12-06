import assert from 'node:assert/strict';
import test from 'node:test';
import { WebGPURenderer, Scene, PerspectiveCamera, Mesh, BoxGeometry, MeshBasicMaterial } from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-compat';
import { checkRenderingDependency } from '../src/rendering/index.ts';
import { initializePhysicsDependency } from '../src/physics/index.ts';

// R056/R061: real package integration fixtures, not a second playable world.
test('Three.js exposes the selected renderer and compatible scene primitives', () => {
  assert.equal(typeof WebGPURenderer, 'function');
  assert.match(checkRenderingDependency(), /^\d+$/);
  const scene = new Scene();
  const geometry = new BoxGeometry();
  const material = new MeshBasicMaterial();
  try {
    const mesh = new Mesh(geometry, material);
    scene.add(mesh, new PerspectiveCamera());
    assert.equal(scene.children.length, 2);
    assert.equal(mesh.geometry.getAttribute('position').count, 24);
  } finally {
    scene.clear();
    geometry.dispose();
    material.dispose();
  }
});

test('official Rapier WASM initializes, steps and resolves a floor collision', async () => {
  assert.equal(await initializePhysicsDependency(), RAPIER.version());
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  try {
    world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.5, 5).setTranslation(0, -0.5, 0));
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 3, 0));
    world.createCollider(RAPIER.ColliderDesc.ball(0.5), body);
    for (let step = 0; step < 180; step += 1) world.step();
    assert.ok(Math.abs(body.translation().y - 0.5) < 0.03, 'ball rests on the floor');
    assert.ok(Math.abs(body.linvel().y) < 0.02, 'ball settles');
  } finally {
    world.free();
  }
});
