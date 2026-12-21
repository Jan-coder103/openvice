import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_QUALITY, parseQualityTier, QUALITY_SETTINGS_KEY, QUALITY_TIERS, readGraphicsQuality, saveGraphicsQuality, PUDDLE_REFLECTIONS_KEY, readPuddleReflections, savePuddleReflections, WIREFRAME_VIEW_KEY, readWireframeView, saveWireframeView } from '../src/quality/index.ts';

test('only the three fixed graphics presets are accepted', () => {
  for (const tier of QUALITY_TIERS) assert.equal(parseQualityTier(tier), tier);
  for (const value of ['auto', 'unknown', 'High', '', null]) assert.equal(parseQualityTier(value), undefined);
});

test('graphics preference persists independently of progress', () => {
  const values = new Map([['openvice.save', 'save-data']]);
  const storage = () => ({ getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) });
  assert.equal(readGraphicsQuality(storage), DEFAULT_QUALITY);
  saveGraphicsQuality(storage, 'low');
  assert.equal(values.get(QUALITY_SETTINGS_KEY), 'low');
  assert.equal(readGraphicsQuality(storage), 'low');
  assert.equal(values.get('openvice.save'), 'save-data');
  values.delete('openvice.save');
  assert.equal(readGraphicsQuality(storage), 'low');
  values.set(QUALITY_SETTINGS_KEY, 'auto');
  assert.equal(readGraphicsQuality(storage), DEFAULT_QUALITY);
});

test('blocked storage does not prevent starting or selecting a graphics preset', () => {
  const blocked = () => { throw new Error('Storage disabled'); };
  assert.equal(readGraphicsQuality(blocked), DEFAULT_QUALITY);
  assert.doesNotThrow(() => saveGraphicsQuality(blocked, 'balanced'));
});

test('puddle SSR defaults on and stores its opt-out separately from quality and saves', () => {
  const values = new Map([['openvice.save', 'save-data'], [QUALITY_SETTINGS_KEY, 'high']]);
  const storage = () => ({ getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) });
  assert.equal(readPuddleReflections(storage), true);
  savePuddleReflections(storage, false);
  assert.equal(values.get(PUDDLE_REFLECTIONS_KEY), 'off');
  assert.equal(readPuddleReflections(storage), false);
  assert.equal(readGraphicsQuality(storage), 'high');
  assert.equal(values.get('openvice.save'), 'save-data');
  savePuddleReflections(storage, true);
  assert.equal(readPuddleReflections(storage), true);
  const blocked = () => { throw new Error('Storage disabled'); };
  assert.equal(readPuddleReflections(blocked), true);
  assert.doesNotThrow(() => savePuddleReflections(blocked, false));
});

test('wireframe view defaults off and persists separately', () => {
  const values = new Map();
  const storage = () => ({ getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) });
  assert.equal(readWireframeView(storage), false);
  saveWireframeView(storage, true);
  assert.equal(values.get(WIREFRAME_VIEW_KEY), 'on');
  assert.equal(readWireframeView(storage), true);
  saveWireframeView(storage, false);
  assert.equal(readWireframeView(storage), false);
  const blocked = () => { throw new Error('Storage disabled'); };
  assert.equal(readWireframeView(blocked), false);
  assert.doesNotThrow(() => saveWireframeView(blocked, true));
});
