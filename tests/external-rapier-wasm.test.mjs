import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { externalizeRapierWasm } from '../scripts/external-rapier-wasm.mjs';

const require = createRequire(import.meta.url);
const directory = dirname(require.resolve('@dimforge/rapier3d-compat'));

test('production extraction verifies the pinned embedded WASM bytes and layout', async () => {
  const code = await readFile(join(directory, 'rapier.mjs'), 'utf8');
  const bytes = await readFile(join(directory, 'rapier_wasm3d_bg.wasm'));
  const result = externalizeRapierWasm(code, bytes, 'asset_reference');
  assert(result.includes('import.meta.ROLLUP_FILE_URL_asset_reference'));
  assert(result.length < code.length - bytes.length);
  assert.throws(() => externalizeRapierWasm(code, Buffer.from('different'), 'asset_reference'), /WASM differ/);
  assert.throws(() => externalizeRapierWasm('unexpected package layout', bytes, 'asset_reference'), /WASM layout/);
});
