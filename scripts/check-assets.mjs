import { createHash } from 'node:crypto';
import { readdir, readFile, lstat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAssetRegistry } from '../src/assets/index.ts';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const audioReviewPath = 'asset-licenses/2026-12-10-freesound-audio.md';
const audioLicenseUrl = 'https://creativecommons.org/publicdomain/zero/1.0/';
const audioReviewBases = {
  'D-088': 'owner-confirmed-manual-review',
  'D-089': 'owner-authorized-lossless-trim',
  'D-125': 'owner-supplied-mp3-encoding',
};

async function filesIn(root, prefix = '') {
  const result = [];
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) result.push(...await filesIn(root, path));
    else if (entry.isFile()) result.push(path);
    else throw new Error(`Unsupported public entry (including symlinks): ${path}.`);
  }
  return result;
}

/** R002/R020: fail before Vite copies any unreviewed public files to production. */
export async function checkAssets({ publicDir = join(projectRoot, 'public'), evidenceRoot = projectRoot } = {}) {
  const files = await filesIn(publicDir);
  const registry = createAssetRegistry(JSON.parse(await readFile(join(publicDir, 'models/manifest.json'), 'utf8')));
  const attribution = await readFile(join(publicDir, 'models/ATTRIBUTION.txt'), 'utf8');
  const allowed = new Set(['models/manifest.json', 'models/ATTRIBUTION.txt']);
  const decisions = await readFile(join(evidenceRoot, 'game-development-docs/DECISIONS.md'), 'utf8');
  for (const model of registry.models) {
    allowed.add(model.path);
    const bytes = await readFile(join(publicDir, model.path));
    if (bytes.length !== model.bytes || createHash('sha256').update(bytes).digest('hex') !== model.sha256) {
      throw new Error(`Model bytes differ from reviewed inventory: ${model.id}.`);
    }
    if (!attribution.includes(`${model.path}\n${model.attribution}\n`)
      || !attribution.includes(model.licenseUrl)) {
      throw new Error(`Missing shipping attribution: ${model.id}.`);
    }
    const evidence = join(evidenceRoot, model.redistribution.evidencePath);
    if (!(await lstat(evidence)).isFile() || !(await readFile(evidence, 'utf8')).trim()
      || !decisions.includes(model.redistribution.decision)) {
      throw new Error(`Missing asset review evidence: ${model.id}.`);
    }
  }
  const audioCount = await checkAudioAssets({ publicDir, evidenceRoot, decisions, allowed });
  for (const file of files) {
    if (allowed.has(file)) continue;
    if (file.endsWith('/.gitkeep') && (await readFile(join(publicDir, file))).length === 0) continue;
    throw new Error(`Unregistered public file would be redistributed: ${file}.`);
  }
  if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    console.log(`Asset checks passed: ${registry.models.length} reviewed models and ${audioCount} reviewed audio files.`);
  }
  return registry.models.length;
}

async function checkAudioAssets({ publicDir, evidenceRoot, decisions, allowed }) {
  const manifestPath = join(publicDir, 'audio/manifest.json');
  let manifestBytes;
  try { manifestBytes = await readFile(manifestPath); }
  catch (error) {
    if (error.code === 'ENOENT') return 0;
    throw error;
  }

  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  const review = manifest.review;
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.assets) || manifest.assets.length === 0
    || review?.decision !== 'D-088' || review?.reviewedOn !== '2026-12-10'
    || review?.sourcePlatform !== 'Freesound' || review?.license !== 'CC0-1.0'
    || review?.licenseUrl !== audioLicenseUrl
    || review?.reviewBasis !== 'owner-confirmed-manual-review'
    || review?.evidencePath !== audioReviewPath
    || review?.scope !== 'catalog-plus-selected-runtime-playback'
    || review?.runtimeDecision !== 'D-090') {
    throw new Error('Invalid reviewed audio manifest or D-088 approval.');
  }
  if (!decisions.includes('D-088')) throw new Error('Missing audio review decision: D-088.');
  if (!decisions.includes('D-090')) throw new Error('Missing audio playback decision: D-090.');
  const evidenceFile = join(evidenceRoot, audioReviewPath);
  const evidenceStat = await lstat(evidenceFile);
  if (!evidenceStat.isFile()) throw new Error('Missing audio review evidence: D-088.');
  const evidence = await readFile(evidenceFile, 'utf8');
  if (!evidence.includes('D-088') || !evidence.includes('CC0 1.0')) {
    throw new Error('Incomplete audio review evidence: D-088.');
  }

  const ids = new Set();
  const paths = new Set();
  allowed.add('audio/manifest.json');
  for (const audio of manifest.assets) {
    const segments = typeof audio?.path === 'string' ? audio.path.split('/') : [];
    const path = audio?.path;
    const extension = path?.match(/\.(wav|flac|mp3)$/)?.[1];
    const safePath = /^audio\/(effects|ambience)\/[a-z0-9-]+\/[a-z0-9_-]+\.(wav|flac|mp3)$/.test(path ?? '');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(audio?.id ?? '') || ids.has(audio.id)
      || !safePath || paths.has(path) || audio.originalFilename !== segments.at(-1)
      || audio.category !== segments.slice(1, -1).join('/')) {
      throw new Error(`Invalid or duplicate audio catalog entry: ${audio?.id ?? path ?? 'unknown'}.`);
    }
    const expectedMime = { wav: 'audio/wav', flac: 'audio/flac', mp3: 'audio/mpeg' }[extension];
    const expectedReviewBasis = audioReviewBases[audio.reviewDecision];
    if (audio.mimeType !== expectedMime || audio.format !== extension
      || typeof audio.codec !== 'string' || !audio.codec
      || audio.sourcePlatform !== 'Freesound'
      || audio.license !== 'CC0-1.0' || audio.licenseUrl !== audioLicenseUrl
      || !expectedReviewBasis || audio.reviewBasis !== expectedReviewBasis
      || !Number.isSafeInteger(audio.bytes) || audio.bytes <= 0
      || !Number.isFinite(audio.durationSeconds) || audio.durationSeconds <= 0
      || !Number.isSafeInteger(audio.sampleRateHz) || audio.sampleRateHz <= 0
      || !Number.isSafeInteger(audio.channels) || audio.channels <= 0
      || !/^[0-9a-f]{64}$/.test(audio.sha256 ?? '') || audio.approvedSha256 !== audio.sha256) {
      throw new Error(`Invalid audio review metadata: ${audio.id}.`);
    }
    if (!decisions.includes(audio.reviewDecision)) {
      throw new Error(`Missing audio review decision: ${audio.reviewDecision}.`);
    }
    if (!evidence.includes(audio.reviewDecision) || !evidence.includes(audio.path) || !evidence.includes(audio.sha256)) {
      throw new Error(`Missing audio file evidence: ${audio.id}.`);
    }
    if (audio.reviewDecision === 'D-089') {
      const modification = Array.isArray(review.modifications)
        ? review.modifications.find(change => change.decision === 'D-089' && change.assetId === audio.id)
        : undefined;
      if (audio.transformation !== 'first-20-percent-lossless-pcm-trim'
        || audio.sourceReviewDecision !== 'D-088'
        || !Number.isSafeInteger(audio.sourceBytes) || audio.sourceBytes <= audio.bytes
        || !Number.isFinite(audio.sourceDurationSeconds) || audio.sourceDurationSeconds <= audio.durationSeconds
        || !/^[0-9a-f]{64}$/.test(audio.sourceSha256 ?? '') || audio.sourceSha256 === audio.sha256
        || !evidence.includes(audio.sourceSha256)
        || modification?.transformation !== audio.transformation
        || modification?.sourceSha256 !== audio.sourceSha256
        || modification?.sha256 !== audio.sha256) {
        throw new Error(`Invalid owner-authorized audio edit: ${audio.id}.`);
      }
    }

    if (audio.reviewDecision === 'D-125') {
      const modification = Array.isArray(review.modifications)
        ? review.modifications.find(change => change.decision === 'D-125' && change.assetId === audio.id)
        : undefined;
      if (extension !== 'mp3' || !audio.category.startsWith('ambience/')
        || modification?.transformation !== 'owner-supplied-mp3-encoding'
        || modification?.sha256 !== audio.sha256
        || !/^[0-9a-f]{64}$/.test(modification?.sourceSha256 ?? '')
        || modification.sourceSha256 === audio.sha256 || !evidence.includes(modification.sourceSha256)) {
        throw new Error(`Invalid owner-supplied ambience encoding: ${audio.id}.`);
      }
    }

    const bytes = await readFile(join(publicDir, audio.path));
    if (bytes.length !== audio.bytes || createHash('sha256').update(bytes).digest('hex') !== audio.sha256) {
      throw new Error(`Audio bytes differ from reviewed inventory: ${audio.id}.`);
    }
    ids.add(audio.id);
    paths.add(path);
    allowed.add(path);
  }
  return manifest.assets.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await checkAssets(); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
