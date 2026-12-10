import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { createAssetRegistry } from '../src/assets/index.ts';
import { checkAssets } from '../scripts/check-assets.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(await readFile(join(root, 'public/models/manifest.json'), 'utf8'));
const sample = manifest.models[0];
const single = () => ({ ...manifest, models: [structuredClone(sample)] });

test('registry resolves all stable model IDs and preserves immutable license evidence', () => {
  const registry = createAssetRegistry(manifest);
  assert.equal(registry.models.length, 107);
  assert.equal(registry.models.filter(model => model.licenseEvidence === 'original-codex-authored-owner-approved').length, 11);
  assert.equal(registry.models.filter(model => model.licenseEvidence.startsWith('embedded')).length, 72);
  assert.equal(registry.models.filter(model => model.licenseEvidence.startsWith('owner-provided')).length, 24);
  for (const model of manifest.models) {
    assert.deepEqual(registry.getModel(model.id), model);
    assert.equal(registry.getModelUrl(model.id), `/${model.path}`);
  }
  assert.throws(() => registry.getModelUrl('missing'), /Unknown model/);
  assert.throws(() => { registry.models[0].redistribution.status = 'pending'; }, TypeError);
  assert.throws(() => { registry.models.pop(); }, TypeError);
  const input = single();
  const copy = createAssetRegistry(input);
  input.models[0].path = 'changed';
  assert.equal(copy.getModel(sample.id).path, sample.path);
});

const invalidMetadata = [
  ['old schema', data => { data.schemaVersion = 1; }],
  ['empty inventory', data => { data.models = []; }],
  ['missing approval', data => { delete data.models[0].redistribution; }],
  ['pending approval', data => { data.models[0].redistribution.status = 'pending'; }],
  ['changed approval hash', data => { data.models[0].redistribution.sha256 = '0'.repeat(64); }],
  ['unrecognized evidence', data => { data.models[0].licenseEvidence = 'unknown'; }],
  ['unsupported license', data => { data.models[0].license = 'proprietary'; }],
  ['empty credit', data => { data.models[0].attribution = ''; }],
  ['unsafe path', data => { data.models[0].path = 'models/vehicles/land/../secret.glb'; }],
  ['external path', data => { data.models[0].path = 'https://other.invalid/file.glb'; }],
  ['unsafe evidence path', data => { data.models[0].redistribution.evidencePath = '../secret.md'; }],
  ['invalid date', data => { data.models[0].redistribution.reviewedOn = '2026-02-30'; }],
  ['insecure source', data => { data.models[0].source = 'http://example.invalid/'; }],
  ['invalid size', data => { data.models[0].bytes = -1; }],
  ['duplicate ID', data => { data.models.push(structuredClone(data.models[0])); }],
  ['duplicate URL', data => { data.models.push({ ...data.models[0], id: 'another-id' }); }],
];
for (const [name, mutate] of invalidMetadata) {
  test(`registry rejects ${name}`, () => {
    const data = single();
    mutate(data);
    assert.throws(() => createAssetRegistry(data));
  });
}

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'openvice-assets-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const publicDir = join(dir, 'public');
  await mkdir(join(publicDir, 'models/vehicles/land'), { recursive: true });
  await mkdir(join(dir, 'asset-licenses'));
  await mkdir(join(dir, 'game-development-docs'));
  await writeFile(join(dir, 'asset-licenses/README.md'), 'Fixture review evidence.');
  await writeFile(join(dir, 'game-development-docs/DECISIONS.md'), 'D-033 fixture approval.');
  await writeFile(join(publicDir, 'models/manifest.json'), JSON.stringify(single()));
  await writeFile(join(publicDir, sample.path), await readFile(join(root, 'public', sample.path)));
  await writeFile(join(publicDir, 'models/ATTRIBUTION.txt'),
    `${sample.licenseUrl}\n${sample.path}\n${sample.attribution}\n`);
  return { publicDir, evidenceRoot: dir };
}

test('repository packaging inventory validates all 107 approved hashes and credits', async () => {
  assert.equal(await checkAssets(), 107);
});

test('packaging accepts a reviewed file with matching bytes and credit', async t => {
  assert.equal(await checkAssets(await fixture(t)), 1);
});

const invalidFiles = [
  ['changed bytes', ({ publicDir }) => writeFile(join(publicDir, sample.path), 'changed'), /bytes differ/],
  ['missing model', ({ publicDir }) => rm(join(publicDir, sample.path)), /ENOENT/],
  ['missing credit', ({ publicDir }) => writeFile(join(publicDir, 'models/ATTRIBUTION.txt'), ''), /attribution/],
  ['missing evidence', ({ evidenceRoot }) => rm(join(evidenceRoot, 'asset-licenses/README.md')), /ENOENT/],
  ['unregistered public texture', ({ publicDir }) => writeFile(join(publicDir, 'unreviewed.png'), 'unverified'), /Unregistered/],
  ['unregistered model', ({ publicDir }) => writeFile(join(publicDir, 'models/extra.glb'), 'unverified'), /Unregistered/],
  ['symlink', ({ publicDir }) => symlink(sample.path, join(publicDir, 'linked.glb')), /symlinks/],
];
for (const [name, mutate, message] of invalidFiles) {
  test(`packaging blocks ${name}`, async t => {
    const options = await fixture(t);
    await mutate(options);
    await assert.rejects(checkAssets(options), message);
  });
}

test('direct Vite build rejects unregistered public bytes before copying them', async t => {
  const options = await fixture(t);
  await writeFile(join(options.publicDir, 'unreviewed.png'), 'unverified');
  await assert.rejects(build({
    configFile: join(root, 'vite.config.mjs'), publicDir: options.publicDir,
    build: { outDir: join(options.evidenceRoot, 'dist') }, logLevel: 'silent',
  }), /Unregistered public file/);
  await assert.rejects(readFile(join(options.evidenceRoot, 'dist/unreviewed.png')), /ENOENT/);
});
