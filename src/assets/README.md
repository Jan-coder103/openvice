# Asset ownership

`index.ts` owns the immutable reviewed registry: schema validation, stable ID lookup, base-aware URLs. No engine handles, timers, listeners or global cache.

```ts
const registry = await loadAssetRegistry();
const model = registry.getModel('palm-tree-a307da');
const url = registry.getModelUrl(model.id);
```

`loadAssetRegistry` fetches only the manifest before engine startup; `createAssetRegistry(unknown)` validates local fixtures. Unknown IDs throw, no arbitrary URL fallback. Rendering owns model decoding/cache/instances; world/physics own placement/collision. The editor catalog layers role, footprint and support/variant metadata over the same reviewed IDs; 271 direct GLBs including 150 D-177/D-200 original prefabs and 12 D-198 zoning buildings. F141 fixed model art is canonical, variable facade/site geometry stays in code. See [catalog inventory](../../game-development-docs/EDITOR_ASSET_INVENTORY.md).

Schema 2 binds approved categorized paths, size, SHA-256, source/creator/credit, license, review basis and exact redistribution approval. `npm run check:assets` and Vite pre-copy guard verify coverage, bytes, shipping attribution and evidence; not the legal truth of a claim. New/changed assets need individual review. [License records](../../asset-licenses/README.md) distinguish embedded notices, matched pages, owner/provider evidence, original authorship and audio permissions; no inferred rights.

F144 derived thumbnails inherit the existing model attribution in `public/models/ATTRIBUTION.txt`. To regenerate after reviewed model/catalog changes, run Vite at 127.0.0.1:5173, then `node --experimental-strip-types scripts/models/generate-thumbnails.mjs` (installed Chrome, or explicit CHROMIUM_PATH). The fixed offline camera, lights, fitted aliases and exact source/output hashes produce 18 content-addressed atlas sheets; the build gate rejects missing/stale/extra files. No runtime model load for browsing.
