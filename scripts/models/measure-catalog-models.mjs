import { readFile, writeFile } from 'node:fs/promises';
import { Box3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAssetRegistry } from '../../src/assets/index.ts';

const publicRoot = new URL('../../public/', import.meta.url);
const registry = createAssetRegistry(JSON.parse(await readFile(new URL('models/manifest.json', publicRoot), 'utf8')));
const prefabs = JSON.parse(await readFile(new URL('../../src/assets/catalog-prefab-bounds.json', import.meta.url), 'utf8'));
const loader = new GLTFLoader();
const geometry = {};

for (const model of registry.models) {
  if (model.licenseEvidence === 'original-openvice-prefab-owner-approved') {
    // The pinned prefab exporter owns these dimensions and placement metadata.
    if (prefabs[model.id]?.sha256 !== model.sha256) throw new Error(`Prefab metadata is stale: ${model.id}.`);
    continue;
  }
  const bytes = await readFile(new URL(model.path, publicRoot));
  const { scene, animations } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  const bounds = new Box3().setFromObject(scene, true);
  if (bounds.isEmpty()) throw new Error(`Empty model: ${model.id}`);
  const round = value => Math.round(value * 1e6) / 1e6;
  const materials = new Set();
  scene.traverse(object => {
    if (!object.isMesh) return;
    for (const material of [object.material].flat()) if (material.name) materials.add(material.name);
  });
  geometry[model.id] = { animations: animations.map(clip => clip.name), materials: [...materials], sha256: model.sha256, min: bounds.min.toArray().map(round),
    max: bounds.max.toArray().map(round) };
}

const output = new URL('../../src/assets/catalog-model-bounds.json', import.meta.url);
const serialized = JSON.stringify(geometry, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (await readFile(output, 'utf8') !== serialized) throw new Error('Model catalog geometry is stale.');
} else {
  await writeFile(output, serialized);
}
