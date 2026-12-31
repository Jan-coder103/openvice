import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, appendFile, rm, symlink } from 'node:fs/promises';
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
  assert.equal(registry.models.length, 271);
  assert.equal(new Set(registry.models.map(model => model.sha256)).size, 271);
  assert.equal(registry.models.filter(model => model.licenseEvidence === 'original-codex-authored-owner-approved').length, 11);
  assert.equal(registry.models.filter(model => model.licenseEvidence === 'original-openvice-prefab-owner-approved').length, 150);
  assert.equal(registry.models.filter(model => model.licenseEvidence === 'original-openvice-zoning-authored').length,12);
  assert.equal(registry.models.filter(model => model.licenseEvidence.startsWith('embedded')).length, 74);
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

async function audioFixture(t) {
  const options = await fixture(t);
  const audioPath = 'audio/effects/impacts/unit.wav';
  const bytes = Buffer.from('fixture sound bytes');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  await mkdir(join(options.publicDir, 'audio/effects/impacts'), { recursive: true });
  await mkdir(join(options.evidenceRoot, 'asset-licenses'), { recursive: true });
  await writeFile(join(options.publicDir, audioPath), bytes);
  await writeFile(join(options.evidenceRoot, 'game-development-docs/DECISIONS.md'),
    'D-033 fixture approval. D-088 fixture approval. D-090 fixture playback approval.');
  await writeFile(join(options.evidenceRoot, 'asset-licenses/2026-12-10-freesound-audio.md'),
    `D-088 owner-confirmed CC0 1.0: ${audioPath} ${sha256}`);
  await writeFile(join(options.publicDir, 'audio/manifest.json'), JSON.stringify({
    schemaVersion: 1,
    review: {
      decision: 'D-088',
      reviewedOn: '2026-12-10',
      sourcePlatform: 'Freesound',
      license: 'CC0-1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      reviewBasis: 'owner-confirmed-manual-review',
      evidencePath: 'asset-licenses/2026-12-10-freesound-audio.md',
      scope: 'catalog-plus-selected-runtime-playback',
      runtimeDecision: 'D-090',
    },
    assets: [{
      id: 'unit',
      path: audioPath,
      originalFilename: 'unit.wav',
      category: 'effects/impacts',
      mimeType: 'audio/wav',
      format: 'wav',
      codec: 'pcm_s16le',
      durationSeconds: 1,
      sampleRateHz: 44100,
      channels: 1,
      bitsPerSample: 16,
      bytes: bytes.length,
      sha256,
      approvedSha256: sha256,
      sourcePlatform: 'Freesound',
      license: 'CC0-1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      reviewDecision: 'D-088',
      reviewBasis: 'owner-confirmed-manual-review',
    }],
  }));
  return options;
}

test('repository packaging inventory validates all 271 approved hashes and credits', async () => {
  assert.equal(await checkAssets(), 271);
});

test('repository audio catalog validates all 28 reviewed sound hashes', async () => {
  const audio = JSON.parse(await readFile(join(root, 'public/audio/manifest.json'), 'utf8'));
  assert.equal(audio.assets.length, 28);
  assert.equal(await checkAssets(), 271);
});

test('packaging accepts a reviewed file with matching bytes and credit', async t => {
  assert.equal(await checkAssets(await fixture(t)), 1);
});

test('packaging accepts an owner-reviewed CC0 audio catalog', async t => {
  assert.equal(await checkAssets(await audioFixture(t)), 1);
});

test('packaging accepts a D-089 lossless audio trim', async t => {
  const options = await audioFixture(t);
  const manifestPath = join(options.publicDir, 'audio/manifest.json');
  const evidencePath = join(options.evidenceRoot, 'asset-licenses/2026-12-10-freesound-audio.md');
  const decisionsPath = join(options.evidenceRoot, 'game-development-docs/DECISIONS.md');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const audio = manifest.assets[0];
  const original = { bytes: audio.bytes, durationSeconds: 5, sha256: audio.sha256 };
  const trimmedBytes = Buffer.from('trim');
  const trimmedSha256 = createHash('sha256').update(trimmedBytes).digest('hex');
  await writeFile(join(options.publicDir, audio.path), trimmedBytes);
  audio.sourceBytes = original.bytes;
  audio.sourceDurationSeconds = original.durationSeconds;
  audio.sourceSha256 = original.sha256;
  audio.sourceReviewDecision = 'D-088';
  audio.transformation = 'first-20-percent-lossless-pcm-trim';
  audio.bytes = trimmedBytes.length;
  audio.durationSeconds = 1;
  audio.sha256 = trimmedSha256;
  audio.approvedSha256 = trimmedSha256;
  audio.reviewDecision = 'D-089';
  audio.reviewBasis = 'owner-authorized-lossless-trim';
  manifest.review.modifications = [{
    decision: 'D-089',
    assetId: audio.id,
    transformation: audio.transformation,
    sourceSha256: original.sha256,
    sha256: trimmedSha256,
  }];
  await writeFile(manifestPath, JSON.stringify(manifest));
  await writeFile(decisionsPath, 'D-033 fixture approval. D-088 fixture approval. D-089 fixture approval. D-090 fixture playback approval.');
  await writeFile(evidencePath,
    `D-088 CC0 1.0; D-089 lossless trim ${audio.path} ${original.sha256} ${trimmedSha256}`);
  assert.equal(await checkAssets(options), 1);
});

test('packaging rejects audio without reviewed CC0 approval', async t => {
  const options = await audioFixture(t);
  const manifestPath = join(options.publicDir, 'audio/manifest.json');
  const audioManifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  audioManifest.review.license = 'CC-BY-4.0';
  await writeFile(manifestPath, JSON.stringify(audioManifest));
  await assert.rejects(checkAssets(options), /Invalid reviewed audio manifest/);
});

test('packaging rejects missing runtime audio approval', async t => {
  const options = await audioFixture(t);
  const manifestPath = join(options.publicDir, 'audio/manifest.json');
  const audioManifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  delete audioManifest.review.runtimeDecision;
  await writeFile(manifestPath, JSON.stringify(audioManifest));
  await assert.rejects(checkAssets(options), /Invalid reviewed audio manifest/);
});

test('packaging rejects changed audio bytes', async t => {
  const options = await audioFixture(t);
  await writeFile(join(options.publicDir, 'audio/effects/impacts/unit.wav'), 'changed');
  await assert.rejects(checkAssets(options), /Audio bytes differ/);
});

test('packaging rejects unregistered audio files', async t => {
  const options = await audioFixture(t);
  await writeFile(join(options.publicDir, 'audio/effects/impacts/unregistered.wav'), 'unknown');
  await assert.rejects(checkAssets(options), /Unregistered public file/);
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

async function suppliedEngineFixture(t) {
  const options = await audioFixture(t);
  const manifestPath = join(options.publicDir, 'audio/manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const source = JSON.parse(await readFile(join(root, 'public/audio/manifest.json'), 'utf8'));
  const engine = source.assets.find(audio => audio.reviewDecision === 'D-128');
  manifest.assets.push(engine);
  manifest.review.suppliedEngine = source.review.suppliedEngine;
  await mkdir(join(options.publicDir, 'audio/effects/engine'), { recursive: true });
  await writeFile(join(options.publicDir, engine.path), await readFile(join(root, 'public', engine.path)));
  await writeFile(join(options.publicDir, 'audio/ENGINE_PERMISSION.txt'), await readFile(join(root, 'public/audio/ENGINE_PERMISSION.txt')));
  await writeFile(join(options.evidenceRoot, 'asset-licenses/2026-12-15-engine-permission.md'),
    await readFile(join(root, 'asset-licenses/2026-12-15-engine-permission.md')));
  await appendFile(join(options.evidenceRoot, 'game-development-docs/DECISIONS.md'), ' D-128 supplied permission.');
  await writeFile(manifestPath, JSON.stringify(manifest));
  return { options, manifest, manifestPath };
}

test('F095 packaging accepts hash-bound supplied permission alongside unchanged CC0 review', async t => {
  const { options } = await suppliedEngineFixture(t);
  assert.equal(await checkAssets(options), 1);
});

test('F095 packaging rejects relabeling supplied permission as CC0', async t => {
  const { options, manifest, manifestPath } = await suppliedEngineFixture(t);
  manifest.assets.at(-1).license = 'CC0-1.0';
  await writeFile(manifestPath, JSON.stringify(manifest));
  await assert.rejects(checkAssets(options), /Invalid audio review metadata/);
});

test('F095 packaging requires the shipping permission and file evidence', async t => {
  const { options } = await suppliedEngineFixture(t);
  await writeFile(join(options.publicDir, 'audio/ENGINE_PERMISSION.txt'), '');
  await assert.rejects(checkAssets(options), /Incomplete supplied engine permission evidence/);
});
