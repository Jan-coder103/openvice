import { publicAssetUrl } from './public-url.ts';

export interface ModelAsset {
  readonly id: string;
  readonly path: string;
  readonly category: string;
  readonly originalPath: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly creator: string;
  readonly source: string;
  readonly license: 'CC-BY-4.0';
  readonly licenseUrl: 'https://creativecommons.org/licenses/by/4.0/';
  readonly attribution: string;
  readonly licenseEvidence: 'embedded-metadata-and-provider-policy'
    | 'owner-provided-polyfork-origin-and-provider-policy'
    | 'original-codex-authored-owner-approved'
    | 'original-openvice-prefab-owner-approved'
    | 'original-openvice-zoning-authored';
  readonly modified: boolean;
  readonly redistribution: Readonly<{
    status: 'approved';
    reviewedOn: string;
    decision: string;
    evidencePath: string;
    sha256: string;
  }>;
}

export interface AssetRegistry {
  readonly models: readonly ModelAsset[];
  getModel(id: string): ModelAsset;
  getModelUrl(id: string): string;
}

const categories = new Set([
  'buildings', 'characters', 'vegetation', 'wildlife',
  'vehicles/land', 'vehicles/water', 'vehicles/air',
  'props/street', 'props/garden', 'props/beach', 'props/marina', 'props/small',
  'props/industrial', 'props/interior',
]);

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Asset metadata must be an object.');
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Missing asset ${field}.`);
  }
  return value;
}

function date(value: unknown): string {
  const result = text(value, 'review date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result) || !Number.isFinite(Date.parse(result))
    || new Date(result).toISOString().slice(0, 10) !== result) {
    throw new Error('Invalid asset review date.');
  }
  return result;
}

function parseModel(value: unknown): ModelAsset {
  const model = record(value);
  const id = text(model.id, 'ID');
  const path = text(model.path, 'path');
  const category = text(model.category, 'category');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !categories.has(category)
    || !path.startsWith(`models/${category}/`)
    || !/^models\/(?:[a-z]+\/)+[a-z0-9-]+\.glb$/.test(path)) {
    throw new Error(`Invalid model ID, category or path: ${id}.`);
  }
  const sha256 = text(model.sha256, 'SHA-256');
  if (!/^[a-f0-9]{64}$/.test(sha256) || !Number.isSafeInteger(model.bytes)
    || (model.bytes as number) <= 0 || typeof model.modified !== 'boolean') {
    throw new Error(`Invalid model integrity metadata: ${id}.`);
  }
  const source = text(model.source, 'source');
  const url = new URL(source);
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error(`Invalid asset source URL: ${id}.`);
  }
  if (model.license !== 'CC-BY-4.0'
    || model.licenseUrl !== 'https://creativecommons.org/licenses/by/4.0/') {
    throw new Error(`Unsupported or unverified asset license: ${id}.`);
  }
  if (model.licenseEvidence !== 'embedded-metadata-and-provider-policy'
    && model.licenseEvidence !== 'owner-provided-polyfork-origin-and-provider-policy'
    && model.licenseEvidence !== 'original-codex-authored-owner-approved'
    && model.licenseEvidence !== 'original-openvice-prefab-owner-approved'
    && model.licenseEvidence !== 'original-openvice-zoning-authored') {
    throw new Error(`Missing recognized license evidence: ${id}.`);
  }
  const review = record(model.redistribution);
  if (review.status !== 'approved' || review.sha256 !== sha256
    || typeof review.decision !== 'string' || !/^D-\d{3}$/.test(review.decision)
    || typeof review.evidencePath !== 'string'
    || !/^asset-licenses\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.md$/.test(review.evidencePath)) {
    throw new Error(`Redistribution not approved for these model bytes: ${id}.`);
  }
  return Object.freeze({
    id, path, category, originalPath: text(model.originalPath, 'original path'),
    bytes: model.bytes as number, sha256, creator: text(model.creator, 'creator'), source,
    license: model.license, licenseUrl: model.licenseUrl,
    attribution: text(model.attribution, 'attribution'), licenseEvidence: model.licenseEvidence,
    modified: model.modified,
    redistribution: Object.freeze({
      status: 'approved', reviewedOn: date(review.reviewedOn), decision: review.decision,
      evidencePath: review.evidencePath, sha256,
    }),
  });
}

/** R002/R020: validate once, then resolve stable IDs without exposing mutable engine state. */
export function createAssetRegistry(manifest: unknown): AssetRegistry {
  const data = record(manifest);
  if (data.schemaVersion !== 2 || !Array.isArray(data.models) || data.models.length === 0) {
    throw new Error('Unsupported or empty model manifest.');
  }
  const models = Object.freeze(data.models.map(parseModel));
  const byId = new Map<string, ModelAsset>();
  const paths = new Set<string>();
  for (const model of models) {
    if (byId.has(model.id) || paths.has(model.path)) {
      throw new Error(`Duplicate model ID or path: ${model.id}.`);
    }
    byId.set(model.id, model);
    paths.add(model.path);
  }
  const getModel = (id: string): ModelAsset => {
    const model = byId.get(id);
    if (!model) throw new Error(`Unknown model ID: ${id}.`);
    return model;
  };
  return Object.freeze({ models, getModel, getModelUrl: (id: string) => publicAssetUrl(getModel(id).path) });
}

/** Fetch metadata only. Model decoding, GPU allocation and caching belong to later consumers. */
export async function loadAssetRegistry(): Promise<AssetRegistry> {
  const response = await fetch(publicAssetUrl('models/manifest.json'));
  if (!response.ok) throw new Error(`Asset manifest request failed: HTTP ${response.status}.`);
  return createAssetRegistry(await response.json());
}
