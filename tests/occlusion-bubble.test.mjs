import assert from 'node:assert/strict';
import test from 'node:test';
import { MeshBasicNodeMaterial, PerspectiveCamera } from 'three/webgpu';
import {
  BUBBLE_MAX_DITHER, bubbleStrengthStep, buildingOccludesPlayer, createOcclusionBubble, projectBubblePoint,
} from '../src/rendering/occlusion-bubble.ts';
import { DISTRICT_BUILDINGS } from '../src/world/island.ts';

test('bubble engages only when a building stands between camera and player', () => {
  const building = DISTRICT_BUILDINGS[0];
  const { center } = building;
  // Player just north of the building, camera south of it at game pitch:
  // the segment crosses the authored solid.
  const player = { x: center.x, y: .92, z: center.z - (building.depth / 2 + 3) };
  const eye = { x: center.x, y: 30, z: center.z + 34 };
  assert.equal(buildingOccludesPlayer(eye, player), true);
  // Same player, camera on the player's side: clear.
  assert.equal(buildingOccludesPlayer({ x: center.x, y: 30, z: center.z - 40 }, player), false);
  // Open ground: no building, no bubble (plants/vehicles never trigger).
  assert.equal(buildingOccludesPlayer({ x: 0, y: 30, z: 40 }, { x: 0, y: .92, z: 0 }), false);
});

test('bubble strength fades in and out instead of popping', () => {
  assert.equal(bubbleStrengthStep(0, true, .08), .5);
  assert.equal(bubbleStrengthStep(.5, true, .08), 1);
  assert.equal(bubbleStrengthStep(1, false, .08), .5);
  assert.equal(bubbleStrengthStep(.5, false, 1), 0);
  assert.equal(BUBBLE_MAX_DITHER, .9);
});

test('mask injects into building materials and keeps shadow casting', () => {
  const bubble = createOcclusionBubble(true);
  const material = new MeshBasicNodeMaterial();
  bubble.apply(material);
  assert.ok(material.maskNode);
  assert.equal(material.maskShadowNode.isNode, true);
  assert.equal(material.maskShadowNode.value, true);
  // Renderer._getShadowNodes calls not() on the override while building the shadow shader.
  assert.equal(material.maskShadowNode.not().isNode, true);
  const first = material.maskNode;
  bubble.apply(material);
  assert.equal(material.maskNode, first);
  const off = createOcclusionBubble(false);
  const untouched = new MeshBasicNodeMaterial();
  off.apply(untouched);
  assert.equal(untouched.maskNode, null);
});

test('bubble projection matches top-left screen UV and view-space depth off centre', () => {
  const camera = new PerspectiveCamera(60, 2, .1, 100);
  camera.position.set(1, 2, 3);
  camera.updateMatrixWorld();
  const top = projectBubblePoint(camera, { x: 3, y: 4, z: -7 });
  const bottom = projectBubblePoint(camera, { x: 3, y: 0, z: -7 });
  assert.ok(top.u > .5);
  assert.ok(top.v < .5);
  assert.ok(bottom.v > .5);
  assert.ok(Math.abs(top.v + bottom.v - 1) < 1e-10);
  assert.equal(top.depth, 10);
  assert.equal(bottom.depth, 10);
});

test('F147 city occluder: building bounds at local height, plants/vehicles never', async () => {
  const { cityBuildingInside } = await import('../src/editor/city-play-fixtures.ts');
  const box = (x, z, bottom, top, building) => ({
    building, bottom, top,
    corners: [{ x: x - 5, z: z - 5 }, { x: x + 5, z: z - 5 },
      { x: x + 5, z: z + 5 }, { x: x - 5, z: z + 5 }],
  });
  const solids = { near: () => [
    box(0, 0, 40, 52, true),      // building on 40 m terrain
    box(30, 0, 40, 48, false),    // tree/vehicle footprint
  ] };
  const inside = cityBuildingInside(solids);
  const occludes = (eye, player) => buildingOccludesPlayer(eye, player, inside, null);
  // Player behind the raised building, camera across it: bubble.
  assert.equal(occludes({ x: 0, y: 58, z: 30 }, { x: 0, y: 40.9, z: -9 }), true);
  // Camera on the player's side: clear.
  assert.equal(occludes({ x: 0, y: 58, z: -30 }, { x: 0, y: 40.9, z: -9 }), false);
  // Segment over the roof: clear (local top, no absolute 14 m gate).
  assert.equal(occludes({ x: 0, y: 100, z: 30 }, { x: 0, y: 40.9, z: -14 }), false);
  // Non-building footprint never occludes.
  assert.equal(occludes({ x: 30, y: 58, z: 30 }, { x: 30, y: 40.9, z: -9 }), false);
  // Player inside the building: no self-trigger.
  assert.equal(occludes({ x: 0, y: 58, z: 30 }, { x: 0, y: 40.9, z: 0 }), false);
});
