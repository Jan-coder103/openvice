# Polyfork model evidence

The owner supplied 58 GLBs in the original intake from [Polyfork](https://polyfork.dev/). On 2026-12-09, the owner supplied another 41 files; 38 distinct models were added to the catalog and three exact duplicates were left in the source folder. The registered inventory now contains 96 models. Original filenames, embedded notices and file bytes are preserved; sorting does not modify meshes, materials or textures.

These models are recorded under **CC BY 4.0**, separately from the repository's MIT code license. The provider's [licensing page](https://polyfork.dev/licensing), checked on 2026-12-09, offers free low-poly mesh files under CC BY 4.0, including redistribution with attribution. See the [license terms](https://creativecommons.org/licenses/by/4.0/) and [legal code](https://creativecommons.org/licenses/by/4.0/legalcode.en).

- [Model inventory](../public/models/manifest.json): original/current paths, source URLs, SHA-256 checksums, sizes, credit and evidence basis for each file.
- [Shipping attribution](../public/models/ATTRIBUTION.txt): credits and license links copied by Vite with the models into production output.
- Seventy-two GLBs contain embedded Polyfork source, attribution and dual-license metadata. CC BY 4.0 is selected from those alternatives.
- Twenty-four GLBs lack embedded attribution. The original eight are boardwalk deck run, colonial house, fish crate, modern cube house, open-front picking bin, shopfront house, shore crab and slipway ramp. Their Polyfork origin was supplied by the owner; seven matching source pages were accessible during review, and the slipway page could not be retrieved. Do not describe that page as independently verified. Sixteen models in the 2026-12-09 intake lack embedded notices; each was matched to its individual Polyfork page by unchanged model slug and matching published triangle count. The page links and counts are recorded in [the intake review](2026-12-09-model-intake.md).

F004 adds schema-2 approval records, the runtime metadata registry and automated public-file packaging checks. D-033 covers the original 58 models; D-072 covers the 38 models added on 2026-12-09. The legal review remains manual; automated checks verify its records and byte identity. Future assets must be reviewed individually before redistribution; do not extend these findings to HD editions or source modules. Record added models and changed geometry in both the manifest and attribution file. Keep the 24 models without embedded notices distinct from the 72 embedded-metadata models.

## Review and registration workflow (F004; R002,R020)

1. Establish redistribution permission for the specific model file and edition. Keep the creator, source URL, license URL and attribution. Record evidence and any uncertainty here (or another Markdown file under `asset-licenses/`), and record the review decision in `DECISIONS.md`. Do not infer permission for another edition from an existing file.
2. Add the GLB under its approved `public/models/` category and assign a permanent ID in `manifest.json`. Retain the ID when replacing a visual file so future gameplay consumers can keep resolving it. Record the original path, current size, SHA-256, modification status and evidence basis.
3. Set `redistribution.status` to `approved` only after review. Record the actual review date, decision ID, evidence path and approved SHA-256 separately from the current file hash. New/changed bytes without corresponding reviewed approval fail validation. Records refer to the applicable D-033 or D-072 review; the slipway source limitation from the original intake remains unchanged.
4. Add the exact model path and attribution as consecutive lines in `public/models/ATTRIBUTION.txt`, plus the license URL. Update credits when geometry or attribution changes. Run `npm run check:assets`, `npm run check` and `npm run test:browser`.

The model registry accepts CC BY 4.0 GLBs and the recorded model evidence bases. A separate audio catalog accepts WAV, FLAC and MP3 files only under the owner-confirmed CC0 1.0 basis recorded by D-088. A different license, asset format or review basis needs an explicit policy/code update rather than a permissive default. Unsupported, missing or pending approval blocks the build. A license string alone never approves redistribution.

The build checks every file in `public/`: approved models and audio, their manifests, model shipping attribution and empty `.gitkeep` placeholders are allowed. Other files (including textures outside reviewed model folders), changed bytes, missing assets or evidence and symlinks are rejected. This protects the managed public-asset pipeline; code dependencies and assets embedded through source code still require normal contribution/license review. The checker does not contact license servers, decide copyright questions or prove source-page availability.

The [D-126 animation trim](2026-12-15-wildlife-animation-trim.md) records the later owner-supplied Crow and Shore Crab replacements.

## Original Codex models (2026-12-10)

The catalog also includes eleven original models created by Codex with Three.js, bringing the total to 107. The owner selected CC BY 4.0 for these model files, superseding the initial MIT request. They use distinct original-author evidence rather than Polyfork provenance. See [model details and reproduction](2026-12-10-codex-models.md), D-085, the manifest and shipping credits. Generator code remains MIT.

## Freesound CC0 audio (2026-12-10)

D-088 records the owner's request to catalog 17 audio files and confirmation that each came from Freesound and was manually checked as CC0 1.0. The files were initially moved byte-for-byte under `public/audio/`; the catalog records their source platform, license basis, SHA-256, byte count and media metadata. Individual Freesound sound IDs and page URLs were not included with the source folder, so the review record does not invent them. Automated validation confirms the inventory, recorded approval and file identity; it does not independently establish a source page or license. This is an asset intake only; audio playback remains F055 work.

D-089 records the later owner-authorized lossless 20% duration trim of `raining_background.wav`. Its original and trimmed WAV hashes, durations and sizes remain in the [intake evidence](2026-12-10-freesound-audio.md). D-125 records the four owner-supplied MP3 replacements, including that trimmed rain track, without changing the batch CC0 basis.

The [Freesound audio intake](2026-12-10-freesound-audio.md) contains the per-file record. The audio manifest is separate from the model registry because no runtime audio-loading interface is introduced by this catalog task.

### Standard resident detail variants (D-146)

The owner selected two comparison exports derived from Polyfork's
[Suburban Resident](https://polyfork.dev/asset/suburban-resident-a9db9c). They
retain its CC BY 4.0 attribution and license. The variants simplify indexed
geometry with the existing Three.js Meshopt simplifier, preserving the original
bone bindings, keyframes and material. The unchanged original remains public
and is the player's model. The manifest binds both modified files to their own
SHA-256 hashes.

## Editor prefab exports (2026-12-27)

- D-177 owner approval for 100 original OpenVice GLBs under CC BY 4.0.
- [Exact hashes and approval](2026-12-27-editor-prefabs.md); shipping credits in `public/models/ATTRIBUTION.txt`.
- 209 reviewed GLBs after intake; generated art source remains in the project code.

## Landmark follow-up (2026-12-31)

D-200: 50 original F126–F128 fixed-art exports, hash-bound in the [civic](2026-12-31-civic-prefabs.md), [ridge](2026-12-31-palm-ridge.md) and [reservoir](2026-12-31-reservoir-prefabs.md) records. Original source licensed under the established D-177 catalog policy; no third-party art or separate runtime copies. Owner approved the matched images on 2026-12-31 before opening the PR.
