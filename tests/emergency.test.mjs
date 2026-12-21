import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmergencyCalls, emergencyBonus, emergencyParSeconds, emergencyReward } from '../src/gameplay/emergency.ts';
import { EMERGENCY_CALLS } from '../src/world/emergency.ts';
import { surfaceAt } from '../src/world/island.ts';
import { HOSPITAL } from '../src/world/hospital.ts';

const bay = { x: 0, z: 0, name: 'Bay' };
const calls = [
  { id: 'near', patient: 'Near patient', pickup: { x: 30, z: 0, name: 'Near' }, hospital: bay },
  { id: 'far', patient: 'Far patient', pickup: { x: 120, z: 0, name: 'Far' }, hospital: bay },
];
function rig(restored) {
  const paid = [];
  const emergency = createEmergencyCalls(calls, reward => { paid.push(reward); return true; }, restored);
  return { emergency, paid };
}

test('dispatch, load, deliver pays base plus bonus and escalates', () => {
  const { emergency, paid } = rig();
  assert.equal(emergency.objective(), null);
  assert.equal(emergency.start(), true);
  let objective = emergency.objective();
  assert.equal(objective.kind, 'emergency-pickup');
  assert.equal(objective.call.id, 'near', 'nearest patient first');
  assert.equal(emergency.interact({ x: 30, z: 0 }, 3), null, 'must stop to load');
  assert.equal(emergency.interact({ x: 32, z: 0 }, 0), 'loaded');
  objective = emergency.objective();
  assert.equal(objective.kind, 'emergency-hospital');
  emergency.step(10);
  assert.equal(emergency.interact({ x: 1, z: 0 }, 0), 'delivered');
  assert.equal(paid.length, 1);
  assert.equal(paid[0].amount, emergencyReward(calls[0]) + emergencyBonus(calls[0]));
  assert.match(paid[0].label, /speed bonus/);
  objective = emergency.objective();
  assert.equal(objective.call.id, 'far', 'next callout dispatched at once');
  assert.equal(objective.chain, 1);
  assert.equal(objective.reward, emergencyReward(calls[1], 1), 'chain level raises pay');
  assert.deepEqual(
    { completed: emergency.snapshot().completed, bestChain: emergency.snapshot().bestChain },
    { completed: 1, bestChain: 1 });
});

test('slow run still pays base, cancel and fail reset the chain', () => {
  const { emergency, paid } = rig({ completed: 1, bestChain: 3 });
  emergency.start();
  assert.equal(emergency.objective().call.id, 'far', 'rotation resumes from saved count');
  emergency.interact({ x: 120, z: 0 }, 0);
  emergency.step(emergencyParSeconds(calls[1]) + 30);
  assert.equal(emergency.objective().bonusLeft, 0);
  assert.equal(emergency.interact({ x: 0, z: 0 }, 0), 'delivered');
  assert.equal(paid[0].amount, emergencyReward(calls[1]));
  assert.equal(emergency.snapshot().chain, 1);
  assert.equal(emergency.cancel(), true);
  assert.equal(emergency.objective(), null);
  assert.equal(emergency.snapshot().chain, 0);
  assert.equal(emergency.snapshot().bestChain, 3, 'best chain persists');
  emergency.start();
  assert.equal(emergency.fail('Ambulance disabled.'), true);
  assert.equal(emergency.notice(), 'Ambulance disabled.');
  assert.equal(emergency.cancel(), false);
});

test('refused credit keeps the patient onboard for a retry', () => {
  let refuse = true;
  const emergency = createEmergencyCalls(calls, () => !refuse);
  emergency.start();
  emergency.interact({ x: 30, z: 0 }, 0);
  assert.equal(emergency.interact({ x: 0, z: 0 }, 0), null);
  assert.equal(emergency.snapshot().onboard, true);
  refuse = false;
  assert.equal(emergency.interact({ x: 0, z: 0 }, 0), 'delivered');
  assert.throws(() => createEmergencyCalls([calls[0], calls[0]], () => true), /Invalid emergency/);
});

test('world callouts wait on concrete and return to the hospital bay', () => {
  assert.equal(EMERGENCY_CALLS.length, 8);
  for (const call of EMERGENCY_CALLS) {
    assert.equal(surfaceAt(call.pickup), 'concrete', call.id);
    assert.deepEqual({ x: call.hospital.x, z: call.hospital.z },
      { x: HOSPITAL.ambulance.x, z: HOSPITAL.ambulance.z });
    const reward = emergencyReward(call);
    assert.ok(reward >= 50 && reward <= 260, `${call.id} reward ${reward}`);
    assert.ok(emergencyParSeconds(call) >= 40, call.id);
  }
});
