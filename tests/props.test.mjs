import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createPropRegistry } from '../src/props/index.ts';
const assets = createAssetRegistry(JSON.parse(await readFile('public/models/manifest.json')));

test('prop catalog resolves reviewed lights fences and bins without engine resources', () => {
  const registry = createPropRegistry(assets);
  assert.equal(registry.definitions.length, 7);
  assert.deepEqual(new Set(registry.definitions.map(d=>d.interaction)),new Set(['knockdown','push']));
  for (const d of registry.definitions) {
    assert.equal(assets.getModel(d.model).redistribution.status,'approved');
    assert.equal(registry.get(d.id),d);
    assert.equal(d.reset,'on-unload');
    assert.equal(d.initialState,'fixed');
  }
  assert.throws(()=>registry.get('unknown'));
});
test('prop registry copies and freezes nested caller data', () => {
  const data = structuredClone(createPropRegistry(assets).definitions[0]);
  const registry = createPropRegistry(assets,[data]);
  data.collider.halfExtents[0]=100;
  assert.notEqual(registry.get(data.id).collider.halfExtents[0],100);
  assert.throws(()=>registry.definitions.push(data));
  assert.throws(()=>registry.get(data.id).collider.center[0]=99);
});
test('prop definitions reject invalid physics, duplicate identities and unsuitable assets', () => {
  const d=createPropRegistry(assets).definitions[0];
  for (const patch of [{massKg:0},{activationImpulse:NaN},{friction:2},{restitution:-1},
    {model:'missing'},{model:'small-fishing-boat-4ac0e3'},{interaction:'explode'},{reset:'never'},
    {collider:{...d.collider,halfExtents:[0,1,1]}},{collider:{...d.collider,center:[0,NaN,0]}}]) {
    assert.throws(()=>createPropRegistry(assets,[{...d,...patch}]));
  }
  assert.throws(()=>createPropRegistry(assets,[d,d]));
});
