import test from 'node:test';
import assert from 'node:assert/strict';
import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';
import { vehicleExitCandidates } from '../src/vehicles/interaction.ts';

const half = { x: .35, y: .9, z: .35 };
const dt = 1 / 60;

test('safe exit queries require ground support and reject a solid overlap', async () => {
  await initializePhysicsDependency();
  const physics = createPhysicsSimulation(dt);
  try {
    physics.createCuboid({ kind: 'fixed', position: { x: 0, y: -.25, z: 0 }, halfExtents: { x: 4, y: .25, z: 4 } });
    physics.createCuboid({ kind: 'fixed', position: { x: 1, y: .9, z: 0 }, halfExtents: { x: .22, y: .9, z: .5 } });
    physics.step();
    assert.equal(physics.findCharacterStand({ x: 10, z: 0 }, half), null, 'no ground');
    assert.equal(physics.findCharacterStand({ x: 1.4, z: 0 }, half), null, 'capsule grazes a wall');
    const candidate = physics.findCharacterStand({ x: -1, z: 0 }, half);
    assert.ok(candidate && candidate.y > .9 && candidate.y < .95);
  } finally { physics.dispose(); }
});

test('vehicle doors follow the vehicle pose rather than the original bay', () => {
  const def = { size: [2, 1.9, 5] };
  const expected = vehicleExitCandidates(def, { position: [10,0,-8], yaw: Math.PI / 2 }, 1);
  assert.equal(expected.length, 4);
  assert.ok(expected[0].z > -7);
  assert.ok(expected[1].z < -9);
  assert.ok(expected[2].x < 7);
  assert.ok(expected[3].x > 13);
});
