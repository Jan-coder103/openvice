# OpenVice

Original Florida Keys-inspired, top-down 3D single-player sandbox: explore two islands on foot, in cars, on a motorcycle, by boat or by air. Build your own city and drive it. No account or required game server.

[Play on GitHub Pages](https://jan-coder103.github.io/openvice/) · [Roadmap](game-development-docs/FEATURE_ROADMAP.md) · [Current progress](game-development-docs/PROGRESS.md)

## Play

| Action | Controls |
|---|---|
| Walk/swim | **WASD** relative to camera; **Shift** sprint on land. Use natural beaches to enter/exit water. |
| Camera/map | **← / →** orbit, hold **Z** close-up; **M** or minimap click full north-up map. |
| Interact | **E** vehicle, door, job/service; safe near-stop exit. **Shift+E** bypass workshop or take over eligible idle taxi. |
| Drive car/bike/boat | **W** accelerate, **S** brake/reverse, **A/D** steer; boat coasts, safe dock/open-water exit. |
| Taxi | **E** hail/board when stopped, select reachable stop on map, **E** early stop. |
| Fly | **E** board; **Space** climb, **Shift** descend, **W/S/A/D** travel/steer. Plane runway speed/landing; helicopter clear supported landing. |
| Loadout | Hold **Q** hands/pistol/snowball, **LMB** fire/throw, **RMB** aim, **R** reload. |
| Pause | **Esc** Resume, Exit, Settings (graphics, sound, reflections, reset); **V** wireframe. |

Touch: left stick; right context/sprint or gas/brake; camera buttons, magnifier, Loadout, Aim/Fire/Reload and top-left minimap. Fullscreen browser-dependent. Dedicated mobile boat/flight controls still unfinished.

- Purple diamonds: supermarket→marina parcel $150, beach vehicle delivery $200, optional repeatable deliveries; no story required. **W** workshop ($100 repair/$50 paint, one shared garage slot). **IN** walk-in doors and green exit mats; jobs/wanted can block entry/service.
- Earn money, visit dealer/charter/motel/hospital, find golden palms or enjoy ordinary free roam. Map shows places, jobs, cash and health; police use line of sight/search ring, stars fade out of sight.
- Normal game saves durable progress and last safe exterior position locally; transient vehicles/actors/current jobs regenerate. Browser profile/site origin own saves; no cloud sync. Benchmarks and inspection never overwrite normal save.
- Exterior loading uses background tile preparation/cache and a 16-tile live cap. High/Balanced/Low remain manual saved presets (Balanced removes optional details/sun shadows; Low also uses 75% render scale).

### City editor

Title **City editor (3D)**: create 512 m, 1 km or 2 km named cities, or **Cities → Copy Original World** (harbor/both islands). Actual 3D terrain and approved assets, bottom Terrain/Roads/Zones/Objects/Demolish toolbar and nonblocking notices; free camera, snaps, undo/redo, save/import/export JSON, optional car traffic. Set valid spawn, **Play**, walk/drive, **Return to editor** with history intact. No construction money/demand, no autonomous editor pedestrians. Laptop-first editing; native acceptance pending and original-copy fidelity/transport limits in [editor guide](game-development-docs/MAP_EDITOR_V2.md).

**Roads → Reshape:** select an existing road, drag a turquoise bend or gold junction handle, then confirm/cancel the preview. **Roundabout:** set a 12–48 m radius, click the center, confirm, then connect streets to its outside edge with road snapping. Circulating cars have priority; arrows and yield triangles are part of the shared road art. Widening or splitting zoned streets previews affected frontage and building footprints; manual/pinned assets stay protected.

**Zones:** Low / Medium / High use distinct native-size homes, apartment blocks/towers, shops/multi-storey retail, workshops/logistics buildings and offices. New occupied plots gain fitting paths, connected parking/driveways, lawns and planting; actual density or fallback is shown in Inspect parcel. Existing lots keep their models until a confirmed zoning edit or **Regrow building**. Pin/manual ownership and undo remain protected.

Original **Start game** remains independent. The former 2D editor and standalone custom sandbox are retired (D-192). Use **City editor (3D)** for all editing and **Play** for test gameplay. Existing v1 saves and JSON remain readable via migration to separate named cities (including seeded vegetation). The old slot is not deleted or overwritten. Cities retains copy, rename, delete with confirmation and compile check. Export JSON to share a map across devices; original world and normal save untouched.

## Develop and test

Node.js **22.12 or newer** (Pages Node 24).

```sh
npm ci
npm run dev         # open Vite URL
npm run check       # typecheck, Node tests, production build
npm run test:isolated  # original per-file isolation for order-dependence debugging
npm run check:assets
npx playwright install --with-deps firefox chrome
npm run test:browser
```

Playwright tests the production preview on port 4173; HTML report includes failure traces and backend evidence. WebGPU preferred, automatic WebGL 2 fallback; fixed 60 Hz simulation. Vite emits verified Rapier WASM; serve all of `dist/` over HTTP(S) with WASM MIME type. Software/forced fallback/emulated touch is not native GPU/device evidence.

**Pages:** Settings → Pages → Source: GitHub Actions. Main workflow builds/deploys complete output; no committed build. Local subpath check: `npm run build -- --base=/openvice/`, then `npm run preview -- --base=/openvice/`.

## Diagnostics and benchmarking (F012/F013)

**Test modes** from Pause/title/Developer tools lists startup options and quick starts, combines flags and copies/launches URLs. **Normal game** clears flags. **F3** or Developer tools → Diagnostics shows counters, collision/hitboxes, traffic topology, zoom/streaming overview; touch shortcut `?debug=1`.

**Record performance (30 s)** during normal play with F3 closed; reopen → **Export performance trace**. `?debug=1&trace=1` captures startup. F3 trace is the recording path. `?profile=benchmark` real-load Downtown/market/Portside/control route with live traffic/residents/weather; records its own traces. Keep viewport/DPR/settings/focus/route and deployed commit fixed for A/B; inspect p95/p99 and frames >33.3/≥100 ms. CPU submit may include waits, nested spans overlap, missing GPU samples are unavailable, not zero.

| Test mode / option | What it compares |
|---|---|
| `profile=resolution` / `resolution-drive` | Matched High Downtown 100%/75%, fixed view or eight simulation-second drive; no live actors. |
| `profile=upscaling-drive` | Ten mirrored native 100%, plain 75/50%, FSR 1 75/50% drives; WebGPU only. |
| `profile=ground-comparison` | A procedural, B packed maps (default), C optimized material paths; six dry mirrored 20 s routes, High/100%, same geometry. |
| `profile=npc-stress` + `npc-geometry=near` or `far` | Same Civic Square 10→20→50→10 crowd, L2/L3; animation/render only. |
| `profile=vehicle-stress` | Same 10→20→50→10 mixed moving fleet, no traffic AI/wheel/collision. |
| `profile=rain-comparison` | Old/new/new/old wet gas station, ~40 s; SSR off in comparison unless `reflections=fast` for both on WebGPU. |
| `profile=ocean-comparison` | Matched South Beach camera flight; ocean/shore finish, no live actors. |

For a matched backend use `backend=webgl2`. Material prep A/B: normal automatic all five loader families + initial view, `material-preparation=variants` targeted previous wet/direct, `legacy` direct only; pair startup/first-use material events, readiness and renderer resources. No full-world preload or guaranteed shadow/runtime variant elimination. Compare normal play separately; isolated benchmark fixtures don't prove live performance.

CPU parity benchmarks:
- `node --experimental-strip-types scripts/benchmark-ground-queries.mjs --reference ../base-checkout` (or A1 reference + `--index-only`).
- `node --experimental-strip-types scripts/benchmark-cpu-hotpaths.mjs --reference ../previous-checkout`.
- `node --experimental-strip-types scripts/benchmark-city-zoning.mjs`.

Test modes offers every current inspection start and reference (code: [launch catalog](src/debug/launch-options.ts)); e.g. `?inspect=1&start=downtown&time=day`, `&weather=drying`, `&ground=maps`, `&reflections=off`. Inspections are not normal-play performance baselines. [Problems](game-development-docs/PROBLEMS.md) has measured baselines and remaining native checks.

## Credits and project docs

Code MIT; model files separately CC BY 4.0 (98 Polyfork including two reviewed variants, 111 original OpenVice models). [Shipping credits](public/models/ATTRIBUTION.txt), [model approval records](asset-licenses/README.md), [audio intake](asset-licenses/2026-12-10-freesound-audio.md), [current audio catalog](public/audio/manifest.json), [engine permission](asset-licenses/2026-12-15-engine-permission.md). Build rejects unreviewed/altered public files; asset checks verify recorded rights evidence, not new permission.

- [Game design](game-development-docs/GAME_DESIGN.md), [development plan](game-development-docs/GAME_DEVELOPMENT_PLAN.md)
- [Architecture](game-development-docs/ARCHITECTURE.md), [file map](game-development-docs/FILE_MAP.md), [editor](game-development-docs/MAP_EDITOR_V2.md), [catalog inventory](game-development-docs/EDITOR_ASSET_INVENTORY.md)
- [Requirements](game-development-docs/REQUIREMENTS.md), [decisions](game-development-docs/DECISIONS.md), [problems](game-development-docs/PROBLEMS.md)

Use [AGENTS.md](AGENTS.md) for scope approval and contributions. English code/docs; German design discussion.
