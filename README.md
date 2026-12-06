# Open-world sandbox game

An original, Florida-inspired, fully 3D top-down single-player crime sandbox, developed incrementally with coding agents. Desktop web first, mobile later. TypeScript and Three.js. Intended for public GitHub distribution and community contributions, without a required hosted game server.

Phase 0 has started: F001/F002 provide a runnable dependency bootstrap with typed module boundaries, not yet a playable game. All project work and documentation use English. The owner discusses design in German. Rapier 3D and Three.js WebGPURenderer are pinned and pass dependency integration checks. WebGPU/WebGL 2 rendering and Firefox compatibility remain unverified until F003/F005. See [issue #1](https://github.com/Jan-coder103/openvice/issues/1) and the decision log. Integrated-GPU laptop performance remains a later measurement gate.

## Local development

Use Node.js 22.12 or newer (verified with Node 26.13.0 and npm 11.20.0).

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The page reports Three.js and Rapier initialization. This requires JavaScript and WebAssembly; no hosted game server or external assets are needed. Firefox is the primary target and Chrome is also supported by design; only Chrome bootstrap startup has been checked so far.

```sh
npm run check       # typecheck, dependency/startup tests, production build
npm audit           # current registry advisories for the complete dependency tree
npm run preview     # serve the production build locally after building
```

Individual commands: `npm run typecheck`, `npm test`, `npm run build`. Commit the lockfile with dependency changes and use `npm ci` for repeatable installs. Dependencies use exact versions. Vite needs no custom configuration for this bootstrap; production output is in ignored `dist/`. Deployments should serve those files over HTTP(S).

The bootstrap imports the selected renderer API without creating a GPU context; this does not establish backend availability or rendering performance. Rapier embeds its WASM, producing a large bundle currently tracked in P-011. The model files are supplied by Polyfork; see model credits and licensing below.

## Models and credits

The 58 models currently included are from **[Polyfork](https://polyfork.dev/)** and are used under **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**. They were supplied by the project owner and sorted without modifying model contents. Individual credits and source links are in [ATTRIBUTION.txt](public/models/ATTRIBUTION.txt); provenance and license evidence are recorded in [asset-licenses/README.md](asset-licenses/README.md). The MIT license covers project code; it does not replace these model licenses. Polyfork does not endorse this project.

```text
public/models/
  buildings/
  characters/
  vegetation/
  vehicles/{land,water,air}/
  props/{street,garden,beach,marina,small}/
  wildlife/
  manifest.json
  ATTRIBUTION.txt
src/assets/       # Future registry, loading and caching
asset-licenses/   # License evidence and instructions
```

The [model inventory](public/models/manifest.json) records all paths, source URLs, sizes and checksums. Model filenames are preserved. These assets are organized for later integration; the current startup does not load or render them. Vite copies the public files and credits into production output.

## Source boundaries

`src/main.ts` wires the application together. Core sequences startup through typed callbacks; rendering and physics own their engine dependencies; UI owns presentation. See the [implemented boundaries and conventions](game-development-docs/ARCHITECTURE.md#f002-implemented-boundaries-r032) before adding modules. Tests use Node's built-in TypeScript stripping for source imports; the separate typecheck validates the contracts.

## Reading order
1. `AGENTS.md` — operating rules for coding agents.
2. [`GAME_DESIGN.md`](game-development-docs/GAME_DESIGN.md) — product scope and gameplay.
3. [`ARCHITECTURE.md`](game-development-docs/ARCHITECTURE.md) — technical boundaries and performance approach.
4. [`GAME_DEVELOPMENT_PLAN.md`](game-development-docs/GAME_DEVELOPMENT_PLAN.md) — ordered milestones and acceptance gates.
5. [`FEATURE_ROADMAP.md`](game-development-docs/FEATURE_ROADMAP.md) — ordered feature queue; next task requires owner approval.
6. [`REQUIREMENTS.md`](game-development-docs/REQUIREMENTS.md) — traceability to the original notes and later decisions.
7. [`PROGRESS.md`](game-development-docs/PROGRESS.md), [`PROBLEMS.md`](game-development-docs/PROBLEMS.md), [`FILE_MAP.md`](game-development-docs/FILE_MAP.md) — living operational records.
8. [`DECISIONS.md`](game-development-docs/DECISIONS.md) — confirmed decisions and open questions.
9. [`ORIGINAL_NOTES.txt`](game-development-docs/ORIGINAL_NOTES.txt) — original English notes, preserving wording and typos.

GTA is a design reference, not a license to copy its maps, names, characters or assets. Third-party asset rights must be verified before redistribution; project code uses the existing MIT license.
