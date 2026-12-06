# File map

Use repository-relative paths grouped by subsystem, one line per file. The description is exactly four English words; the path carries the detailed name. Keep the index updated when files change. Exclude generated files, dependencies and bulk assets; index their manifests instead. Split into subsystem indexes only when this file grows too large. Do not list proposed source paths as existing files.

## Project documents (existing in planning package)

| Path | Four-word purpose |
|---|---|
| .gitignore | Excludes generated local files |
| LICENSE | Defines project redistribution terms |
| README.md | Introduces project and documentation |
| AGENTS.md | Defines coding agent rules |
| game-development-docs/ORIGINAL_NOTES.txt | Preserves original owner notes |
| game-development-docs/GAME_DESIGN.md | Describes gameplay and vision |
| game-development-docs/ARCHITECTURE.md | Defines proposed technical boundaries |
| game-development-docs/GAME_DEVELOPMENT_PLAN.md | Orders implementation milestone gates |
| game-development-docs/FEATURE_ROADMAP.md | Queues ordered implementation features |
| game-development-docs/REQUIREMENTS.md | Tracks original requirement coverage |
| game-development-docs/PROGRESS.md | Records latest development progress |
| game-development-docs/PROBLEMS.md | Tracks unresolved project issues |
| game-development-docs/DECISIONS.md | Records decisions and questions |
| game-development-docs/FILE_MAP.md | Indexes repository file responsibilities |

## Foundation configuration

| Path | Four-word purpose |
|---|---|
| .npmrc | Enforces exact compatible dependencies |
| package.json | Defines dependencies and commands |
| package-lock.json | Locks reproducible dependency tree |
| tsconfig.json | Configures strict TypeScript checks |
| index.html | Hosts main application entry |

## Source code

| Path | Four-word purpose |
|---|---|
| src/main.ts | Wires application startup modules |
| src/core/index.ts | Coordinates typed startup dependencies |
| src/rendering/index.ts | Checks graphics dependency availability |
| src/physics/index.ts | Initializes shared physics dependency |
| src/ui/index.ts | Presents application startup status |
| src/style.css | Styles foundation startup screen |
| src/assets/README.md | Documents future asset ownership |

## Automated checks

| Path | Four-word purpose |
|---|---|
| tests/dependencies.test.mjs | Verifies graphics physics dependencies |
| tests/startup.test.mjs | Verifies startup boundary behavior |

Future subsystem directories are described in ARCHITECTURE.md; add them only when implemented.

## Model files and evidence

| Path | Four-word purpose |
|---|---|
| public/models/manifest.json | Inventories categorized model files |
| public/models/ATTRIBUTION.txt | Credits redistributed Polyfork models |
| asset-licenses/README.md | Records model licensing evidence |
| public/models/vehicles/air/.gitkeep | Preserves future aircraft directory |

Bulk GLBs are indexed by the model manifest rather than individual file rows.
