import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// The pinned compat package ships the same WASM both embedded and as a binary.
// Refuse a changed package layout or mismatched bytes instead of guessing.
const embeddedWasm = /\w+\.toByteArray\("([A-Za-z0-9+/=]{100000,})"\)\.buffer/g;

export function externalizeRapierWasm(code, bytes, reference) {
  const matches = [...code.matchAll(embeddedWasm)];
  if (matches.length !== 1) throw new Error('Unexpected Rapier embedded WASM layout.');
  if (!Buffer.from(matches[0][1], 'base64').equals(bytes)) {
    throw new Error('Embedded and external Rapier WASM differ.');
  }
  return code.replace(embeddedWasm, `import.meta.ROLLUP_FILE_URL_${reference}`);
}

/** Production only: keep the compat API but stream its verified binary asset. */
export function externalRapierWasm() {
  let transformed = false;
  return {
    name: 'external-rapier-wasm',
    apply: 'build',
    buildStart() { transformed = false; },
    transform(code, id) {
      if (!id.replaceAll('\\', '/').endsWith('/@dimforge/rapier3d-compat/dist/rapier.mjs')) return null;
      const bytes = readFileSync(join(dirname(id), 'rapier_wasm3d_bg.wasm'));
      const reference = this.emitFile({ type: 'asset', name: 'rapier_wasm3d_bg.wasm', source: bytes });
      const result = externalizeRapierWasm(code, bytes, reference);
      transformed = true;
      return { code: result, map: null };
    },
    buildEnd(error) {
      if (!error && !transformed) this.error('Rapier WASM was not externalized.');
    },
  };
}
