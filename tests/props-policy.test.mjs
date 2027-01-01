import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createPropRegistry } from '../src/props/index.ts';
import {
  CITY_PROP_CAP, propHomeOccupied, propImpactCollision,
  propImpactSoundSpeed, propLampOn, propPlacementDefinition,
} from '../src/props/policy.ts';

const registry = createPropRegistry(createAssetRegistry(JSON.parse(
  await readFile(new URL('../public/models/manifest.json', import.meta.url),
    'utf8'))));
const definitions = registry.definitions;
const placed = (model, extra = {}) => propPlacementDefinition(definitions,
  { model, scale: 1, role: 'static', ...extra });

test('F149 city prop mapping: six of seven definitions, traffic light excluded', () => {
  assert.equal(definitions.length, 7);
  assert.equal(CITY_PROP_CAP, 32);
  const mapped = definitions
    .filter(definition => placed(definition.model)?.id === definition.id)
    .map(definition => definition.id);
  assert.deepEqual(mapped.sort(), [
    'chain-fence', 'picking-bin', 'rail-fence', 'street-light',
    'waste-bin', 'wheelie-bin',
  ]);
  // Signal bulbs stay traffic-owned; see props/policy.ts.
  assert.equal(placed('traffic-light-5e5ae6'), null);
  assert.equal(placed('cobra-head-street-light-3e25b8', { role: 'road-fixture' }).id,
    'street-light');
  assert.equal(placed('roll-out-wheelie-bin-3b540e', { role: 'actor-marker' }), null);
  assert.equal(placed('roll-out-wheelie-bin-3b540e', { scale: 2 }), null,
    'authored scale the fixed definition cannot honour');
  assert.equal(placed('roll-out-wheelie-bin-3b540e',
    { authoredTransform: true }), null);
  assert.equal(placed('not-a-prop-model'), null);
});

test('F149 prop home occupancy, lamp gate and impact sound policy', () => {
  const home = { x: 0, z: 0 };
  assert.equal(propHomeOccupied(home, [{ x: 2.6, z: 0, radius: .5 }]), true);
  assert.equal(propHomeOccupied(home, [{ x: 2.7, z: 0, radius: .5 }]), false);
  assert.equal(propHomeOccupied(home, [{ x: 8, z: 0, radius: 6 }]), true);
  assert.equal(propHomeOccupied(home, []), false);
  assert.equal(propLampOn({ x: .34, z: -.34 }), true);
  assert.equal(propLampOn({ x: .35, z: 0 }), false);
  assert.equal(propLampOn({ x: 0, z: -1.2 }), false);
  assert.equal(propImpactSoundSpeed(
    { wasActive: false, active: true, ownHit: true, collisionSpeed: 2 }), 3.2);
  assert.equal(propImpactSoundSpeed(
    { wasActive: false, active: true, ownHit: true, collisionSpeed: 7 }), 7);
  assert.equal(propImpactSoundSpeed(
    { wasActive: false, active: true, ownHit: false, collisionSpeed: 7 }), 4.5);
  assert.equal(propImpactSoundSpeed(
    { wasActive: true, active: true, ownHit: true, collisionSpeed: 7 }), null);
  assert.equal(propImpactSoundSpeed(
    { wasActive: false, active: false, ownHit: true, collisionSpeed: 7 }), null);
});

test('F149 prop collision query never runs for kinematic water/air hulls', () => {
  // Regression: the city prop-audio step queried getDrivingImpact for
  // every driven vehicle; boat/jet-ski/helicopter bodies are kinematic,
  // so physics threw "Body is not a driving chassis" on the first step
  // after boarding and the frame loop stopped with the enter prompt
  // still up. The query must not run at all for kinematic hulls.
  const chassisQuery = () => { throw new Error('Body is not a driving chassis.'); };
  assert.equal(propImpactCollision(true, chassisQuery), null);
  const record = { speed: 6, bodies: ['bin-1'] };
  assert.equal(propImpactCollision(false, () => record), record);
});
