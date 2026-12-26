import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three/webgpu';
import { createMaterialWarmup } from '../src/rendering/material-warmup.ts';

test('material preparation shares keyed work, serializes jobs and drains the one started job on stop', async () => {
  const started = [];
  let finish;
  const work = createMaterialWarmup(root => new Promise(resolve => {
    started.push(root);
    finish = resolve;
  }));
  const palm = new Group(), lamp = new Group();
  const first = work.prepare('palm', palm);
  assert.equal(first, work.prepare('palm', new Group()));
  const second = work.prepare('lamp', lamp);
  await Promise.resolve();
  assert.deepEqual(started, [palm]);
  const stop = work.stop();
  finish();
  await Promise.all([first, second, stop, work.prepare('other', new Group())]);
  assert.deepEqual(started, [palm]);
});

test('one optional compile failure lets the other target prepare', async () => {
  const started = [], events = [];
  const work = createMaterialWarmup(async root => {
    started.push(root.name);
    if (root.name === 'palm') throw new Error('test compile failure');
  }, () => ({ span: () => ({}), event: (...args) => events.push(args.slice(0, 2)) }));
  const palm = new Group(), lamp = new Group();
  palm.name = 'palm'; lamp.name = 'lamp';
  await Promise.all([work.prepare('palm', palm), work.prepare('lamp', lamp)]);
  assert.deepEqual(started, ['palm', 'lamp']);
  assert.deepEqual(events, [['material-prepare', 'lamp']]);
  await work.stop();
});

test('automatic preparation deduplicates by source ownership, not asset ID', async () => {
  const started = [];
  const work = createMaterialWarmup(async root => { started.push(root); });
  const a = new Group(), b = new Group();
  const first = work.prepareSource('same-model', a);
  assert.equal(first, work.prepareSource('same-model', a));
  const second = work.prepareSource('same-model', b);
  assert.notEqual(first, second);
  await Promise.all([first, second]);
  assert.deepEqual(started, [a,b]);
  await work.stop();
  await work.prepareSource('after-stop', new Group());
  assert.deepEqual(started, [a,b]);
});
