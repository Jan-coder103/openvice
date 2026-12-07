# Polyfork model evidence

The owner supplied the 58 GLB files in this inventory from [Polyfork](https://polyfork.dev/). Original filenames, embedded notices and file bytes are preserved. No meshes, materials or textures were changed while sorting.

These models are recorded under **CC BY 4.0**, separately from the repository's MIT code license. The provider's [licensing page](https://polyfork.dev/licensing), checked on 2026-12-06, offers free low-poly mesh files under CC BY 4.0, including redistribution with attribution. See the [license terms](https://creativecommons.org/licenses/by/4.0/) and [legal code](https://creativecommons.org/licenses/by/4.0/legalcode.en).

- [Model inventory](../public/models/manifest.json): original/current paths, source URLs, SHA-256 checksums, sizes, credit and evidence basis for each file.
- [Shipping attribution](../public/models/ATTRIBUTION.txt): credits and license links copied by Vite with the models into production output.
- Fifty GLBs contain embedded Polyfork source, attribution and dual-license metadata. CC BY 4.0 is selected from those alternatives.
- Eight GLBs lack embedded attribution: boardwalk deck run, colonial house, fish crate, modern cube house, open-front picking bin, shopfront house, shore crab and slipway ramp. Their Polyfork origin was supplied by the owner; evidence is the provider's general free low-poly mesh policy rather than an embedded file notice. Seven matching source pages were accessible during review; the slipway source page could not be retrieved. Do not describe that page as independently verified. Source URLs for those eight are constructed from their unchanged filenames.

F004 adds schema-2 approval records, the runtime metadata registry and automated public-file packaging checks. The legal review remains manual; automated checks verify its records and byte identity. Future assets must be reviewed individually before redistribution; do not extend these findings to HD editions or source modules. Record added models and changed geometry in both the manifest and attribution file. The eight external-evidence cases should retain this provenance distinction.

## Review and registration workflow (F004; R002,R020)

1. Establish redistribution permission for the specific model file and edition. Keep the creator, source URL, license URL and attribution. Record evidence and any uncertainty here (or another Markdown file under `asset-licenses/`), and record the review decision in `DECISIONS.md`. Do not infer permission for another edition from an existing file.
2. Add the GLB under its approved `public/models/` category and assign a permanent ID in `manifest.json`. Retain the ID when replacing a visual file so future gameplay consumers can keep resolving it. Record the original path, current size, SHA-256, modification status and evidence basis.
3. Set `redistribution.status` to `approved` only after review. Record the actual review date, decision ID, evidence path and approved SHA-256 separately from the current file hash. New/changed bytes without corresponding reviewed approval fail validation. Current records refer to D-033's existing approval; no new license determination or slipway source verification is claimed by F004.
4. Add the exact model path and attribution as consecutive lines in `public/models/ATTRIBUTION.txt`, plus the license URL. Update credits when geometry or attribution changes. Run `npm run check:assets`, `npm run check` and `npm run test:browser`.

The current validator accepts CC BY 4.0 GLBs and the two recorded evidence bases only. A different license, asset format or review basis needs an explicit policy/code update rather than a permissive default. Unsupported, missing or pending approval blocks startup and build. A license string alone never approves redistribution.

The build checks every file in `public/`: approved models, the manifest and shipping attribution are allowed, as are empty `.gitkeep` placeholders. Other files (including textures outside the model folder), changed model bytes, missing files, missing credits/evidence and symlinks are rejected. This protects the managed public-asset pipeline; code dependencies and assets embedded through source code still require normal contribution/license review. The checker does not contact license servers, decide copyright questions or prove source-page availability.
