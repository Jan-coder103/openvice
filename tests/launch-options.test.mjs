import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chooseLaunchValue, launchGroups, launchWarnings, QUICK_LAUNCHES } from '../src/debug/launch-options.ts';
import { ISLAND_INTERIOR_DOORS } from '../src/world/island-interiors.ts';
import { DISTRICT_BUILDINGS } from '../src/world/island.ts';
import { eastPreview } from '../src/world/east-island.ts';
import { downtownPreview } from '../src/world/downtown.ts';
import { constructionPreview } from '../src/world/construction.ts';
import { ROADSIDE_FIXTURES } from '../src/world/retail-fixtures.ts';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
const catalog = launchGroups({
  buildings: DISTRICT_BUILDINGS, doors: ISLAND_INTERIOR_DOORS, retail: ROADSIDE_FIXTURES, ambient: FIXED_AMBIENT_SITES,
  east: Object.keys(eastPreview), downtown: Object.keys(downtownPreview), construction: Object.keys(constructionPreview),
  cars: [{id:'parked:6',definition:{id:'pickup'}}],
}).flatMap(g => g.fields);
const byKey = new Map(catalog.map(f => [f.key, f]));
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
test('F013 every supported startup query key has one labeled catalog entry', () => {
  const sources = ['src/main.ts','src/rendering/day-night.ts'].map(read).join('\n');
  const runtime = Array.from(new Set(Array.from(sources.matchAll(/\bquery\.(?:get|has)\('([^']+)'\)/g), m => m[1])));
  assert.deepEqual(catalog.map(f => f.key).sort(), runtime.sort());
  for (const f of catalog) assert.ok(f.label && f.description && f.choices.length);
  for (const quick of QUICK_LAUNCHES) for (const [k,v] of Object.entries(quick.values)) {
    assert.ok(byKey.get(k)?.choices.some(ch => ch.value === v));
  }
});
test('F013 adds all authored destinations and attaches scenario prerequisites', () => {
  const start = byKey.get('start');
  const keys = new Set(start.choices.map(ch => ch.value));
  for (const m of read('src/main.ts').matchAll(/inspectionStart\s*===\s*'([^']+)'/g)) {
    if (m[1] !== 'door-') assert.ok(keys.has(m[1]),m[1]);
  }
  for(const entry of ISLAND_INTERIOR_DOORS) assert.ok(keys.has('door-' + entry.id));
  for (const entry of DISTRICT_BUILDINGS) assert.ok(keys.has(entry.id));
  assert.equal(keys.size,start.choices.length);
  const p = new URLSearchParams('backend=webgl2&source=old-link');
  chooseLaunchValue(p,start,'delivery');
  assert.equal(p.get('inspect'),'1'); assert.equal(p.get('missions'),'1');
  chooseLaunchValue(p,byKey.get('fuel-start'),'reserve');
  assert.equal(p.get('start'),'fuel'); assert.equal(p.get('fuel'),'1'); assert.equal(p.get('fuel-start'),'reserve');
  assert.equal(p.get('backend'),'webgl2'); assert.equal(p.get('source'),'old-link');
  chooseLaunchValue(p,byKey.get('fuel-start'),'');
  assert.ok(!p.has('fuel-start'));
  chooseLaunchValue(p,byKey.get('angle'),'oblique');
  assert.equal(p.get('start'),'skyline'); assert.equal(p.get('overview'),'1');
});
test('F094 launcher keeps all ground comparison paths accessible', () => {
  const field = byKey.get('ground');
  for (const variant of ['original', 'maps', 'optimized']) {
    assert.ok(field.choices.some(ch => ch.value === variant));
    const p = new URLSearchParams();
    chooseLaunchValue(p, field, variant);
    assert.equal(p.get('ground'), variant);
    assert.equal(p.get('inspect'), '1');
  }
});
test('F013 flags overlapping diagnostics without silently rewriting an existing link', () => {
  const p = new URLSearchParams('overview=1&profile=benchmark&trace=1&clock=run&reflections=fast&backend=webgl2');
  const before = p.toString();
  const warnings = launchWarnings(p);
  assert.match(warnings.join(' '), /Overview.+benchmark.+time of day.+WebGPU/);
  assert.equal(p.toString(), before);
});
