import { createHash } from 'node:crypto';
import { readdir, readFile, lstat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAssetRegistry } from '../src/assets/index.ts';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));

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
  for (const file of files) {
    if (allowed.has(file)) continue;
    if (file.endsWith('/.gitkeep') && (await readFile(join(publicDir, file))).length === 0) continue;
    throw new Error(`Unregistered public file would be redistributed: ${file}.`);
  }
  return registry.models.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(`Asset checks passed: ${await checkAssets()} reviewed models.`); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
