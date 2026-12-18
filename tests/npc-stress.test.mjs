import test from 'node:test';
import assert from 'node:assert/strict';
import { CIVIC, insideCivicSolid } from '../src/world/civic-square.ts';
import { NPC_STRESS_CENTER, NPC_STRESS_ORDER, npcStressPose } from '../src/profiling/npc-stress.ts';

test('NPC benchmark uses the same deterministic, separated routes at each density', () => {
  assert.deepEqual(NPC_STRESS_ORDER, [10, 20, 50, 10]);
  for (const seconds of [0, .123, 1, 3.14, 8, 11]) {
    const crowd = Array.from({ length: 50 }, (_, i) => npcStressPose(i, seconds));
    for (const n of NPC_STRESS_ORDER) assert.deepEqual(crowd.slice(0, n), Array.from({ length: n }, (_, i) => npcStressPose(i, seconds)));
    for (const [i, pose] of crowd.entries()) {
      assert.equal(pose.motion, 'walk');
      assert.equal(insideCivicSolid(pose, .3), false);
      assert.ok(Math.abs(pose.x - NPC_STRESS_CENTER.x) < 7 && Math.abs(pose.z - NPC_STRESS_CENTER.z) < 4);
      assert.ok(pose.x > CIVIC.squareParcel.min.x && pose.x < CIVIC.squareParcel.max.x);
      assert.ok(pose.z > CIVIC.squareParcel.min.z && pose.z < CIVIC.squareParcel.max.z);
      for (const other of crowd.slice(i + 1)) assert.ok(Math.hypot(pose.x - other.x, pose.z - other.z) > 1.2);
    }
  }
});
