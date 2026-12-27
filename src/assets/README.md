# Asset ownership

F004 implements a metadata registry in `index.ts`. It owns schema validation, immutable reviewed metadata, stable-ID lookup and model URL resolution. It imports no engine or application module and creates no GPU resources, timers, listeners or global cache.

```ts
const registry = await loadAssetRegistry();
const model = registry.getModel('palm-tree-a307da');
const url = registry.getModelUrl(model.id);
```

`loadAssetRegistry(): Promise<AssetRegistry>` fetches `models/manifest.json` under the configured Vite base, rejects unsuccessful HTTP responses and validates the data. `createAssetRegistry(unknown): AssetRegistry` provides the same validation for local tooling and fixtures. `getModel` and `getModelUrl` throw for unknown IDs; callers cannot mutate the registry's model list or nested approval records. There is no fallback to an arbitrary URL.

The main composition root loads this registry before initializing engine dependencies and reports its count through UI. The public file inventory is the single metadata source; no duplicate model list is bundled. The registry itself fetches only metadata. The F020 rendering adapter resolves and decodes the first three vegetation models independently of startup terrain; retain stable IDs when changing visual files later (R020). Physical behavior remains outside this module.

Schema 2 requires IDs, safe categorized GLB paths, sizes, SHA-256, source/creator/credit, CC BY 4.0, evidence basis and a hash-bound redistribution approval. D-033 covers the original 58 models; D-072 covers 38 additional models. The 24 models without embedded notices remain distinct from the 72 embedded-notice models: eight earlier owner/provider-policy cases and sixteen new page-and-mesh-matched cases. Validation checks recorded approval, not the legal truth of a claim.

`npm run check:assets` verifies public-file coverage, actual hashes, shipping credits and referenced review evidence. A Vite build plugin calls the same checker before copying public files, including direct `vite build` invocations. See [license evidence and review workflow](../../asset-licenses/README.md). New models must be individually reviewed before they can be distributed.

D-085 adds eleven original Codex models under the owner-selected CC BY 4.0 license (107 total). `original-codex-authored-owner-approved` distinguishes original creation evidence from the unchanged Polyfork evidence. The accepted model license remains CC BY 4.0.

D-177 adds 100 owner-approved original OpenVice prefab GLBs (209 total). The catalog resolves the same stable recipe IDs to approved model URLs and retains placement metadata. The build checks each new GLB against the hash-bound evidence and shipping credit.

D-179: fixed exterior catalog GLBs are canonical; world placements stream through the tile CPU mesh path, box/market/wind/beach visuals use the same approved sources. Remaining dimensional facade recipes stay parametric; 209 approved files and hashes unchanged. The exporter verifies and copies canonical bytes and regenerates only remaining recipes.
