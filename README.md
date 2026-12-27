# OpenVice

An original, Florida Keys-inspired, top-down 3D sandbox. Explore the island on foot, in cars, on a motorcycle, by boat or by air. There is no account or required game server.

[Play on GitHub Pages](https://jan-coder103.github.io/openvice/) · [Roadmap](game-development-docs/FEATURE_ROADMAP.md) · [Current progress](game-development-docs/PROGRESS.md)

## Play

| Action | Controls |
|---|---|
| Walk or swim | **WASD** relative to the camera. Hold **Shift** to sprint on land. Enter and leave water at natural beaches. |
| Camera and map | **← / →** orbit. Hold **Z** for a close-up. **M** or a minimap click opens the north-up island map. The rotating minimap shows health, cash, nearby markers and the time of day. |
| Interact | **E** enters vehicles, uses doors and operates nearby jobs or services. Exit vehicles at low speed with clear space beside them. **Shift+E** bypasses workshop service, or takes over an eligible idle taxi instead of hailing it. |
| Drive a car, bike or boat | **W** accelerates, **S** brakes/reverses, **A/D** steers. Boats drift; a nearly stopped boat allows a clear dock or open-water exit. |
| Ride a taxi | Hail with **E**, then board with **E** once stopped. Pick a point on the map; the taxi snaps it to a reachable road stop. **E** requests an early stop. |
| Fly | **E** boards; **Space** climbs, **Shift** descends, **W/S** and **A/D** control travel and steering. The plane needs runway speed before lifting off and must land on the strip. A helicopter can land on clear supported ground. |
| Loadout | Hold **Q** to choose hands, pistol or snowball. **Left click** fires or throws; **right click** aims more tightly and slows walking with the pistol. |
| Pause | **Esc** opens Resume, Exit and Settings. Settings includes volume, mute, version and a confirmed progress reset. |

On touch devices, the left stick moves or steers; right-side buttons handle sprint, gas, brake and interactions. Use **Loadout**, hold the magnifier for a close-up, or tap the top-left minimap. Fullscreen depends on the browser. Dedicated touch aim/fire and boat/flight controls are still pending.

### Places, jobs and saves

- **Purple diamond:** collect a parcel at the supermarket and bring it to the marina office (**$150**); or accept a beach vehicle job, stop the assigned vehicle in the drop-off area and press **E** (**$200**, repeatable).
- **W:** visit the Beachside Workshop. Stop a car in the bay and press **E** for repairs (**$100**), paint (**$50**) or one-car storage. Retrieve it on foot with the bay clear.
- **IN:** enter buildings using **E** at the door, then use **E** at the green exit mat. Jobs and wanted responses can block room entry and workshop service.
- **H / RWY:** helipads and runway. **C / F:** café and roadside food. The north side has the marina and fishing boat.
- Wanted stars fade when you stay out of sight. The blue ring marks the incident or last sighting. Police search on foot and in a cruiser; walls block sight.
- The loading screen shows real preparation work. Exterior terrain is prepared in a background worker; a small in-memory cache can reuse data when revisiting a tile or reopening an unchanged custom island. Live exterior residency stays capped at 16 tiles.
- Normal play auto-saves cash, completed jobs, a stored vehicle and the last safe on-foot location. Current jobs, checked-out cars and ambient actors are not saved. Saves are local to the browser profile and site origin. Inspection and benchmarks do not write the normal save.

### Custom map editor

Choose **Esc → Exit → Map editor**. Start with **Sand island**. **Shift + mouse wheel** changes brush size; right-drag pans. Paint surfaces and heights inside the land mask, draw roads through Bézier knots, place house/car props and lasso vegetation. Blue arrows show generated vehicle routes, orange dots mark dead ends and red shows invalid roads. Set a clear start point, then **Test map**; **Esc** returns to the draft.

**Save locally**, **Export JSON** and **Import JSON** operate on the custom map only. **Play custom map** opens the saved version; **Start game** keeps the original island and original save.

## Develop and test

Use Node.js **22.12 or newer**; Pages uses Node 24.

```sh
npm ci
npm run dev         # open the Vite URL
npm run check       # typecheck, Node tests and production build
npm run check:assets
npx playwright install --with-deps firefox chrome
npm run test:browser
```

Playwright tests the production build on port 4173 with Firefox and branded Chrome. The HTML report in `playwright-report/` includes browser traces and graphics capability evidence. A reported skip or software/WebGL 2 fallback is not native GPU performance evidence.

The game prefers WebGPU with automatic WebGL 2 fallback and runs a fixed 60 Hz simulation. Vite emits a locally served Rapier WASM file verified against the pinned package; `application/wasm` enables streaming compilation. Serve the full `dist/` over HTTP(S), not selected files. **Developer tools** has Start/Stop. Change **Graphics quality** in the pause menu under **Settings**. Stop releases the scene; graphics context loss permits a clean restart.

### Deploy to GitHub Pages

Set **Settings → Pages → Build and deployment → Source → GitHub Actions**. The Pages workflow builds from `main` and deploys all of `dist/`; no committed build or `gh-pages` branch is needed. To check the subpath locally, run `npm run build -- --base=/openvice/`, then `npm run preview -- --base=/openvice/`.

## Diagnostics and benchmarking (F012/F013)

Open **Test modes** from Pause, the title screen or **Developer tools**. Search and combine the current URL options, pick a quick start, and copy or launch the resulting link. Use **Normal game** to clear test options. Existing URLs still work.

**F3** or **Developer tools → Diagnostics (F3)** shows FPS, render counters, tiles, actors and physics timing; on touch use `?debug=1`. Toggle world colliders and actor hitboxes independently. The optional camera calibration controls start at **100%** in five-point steps; wide views stay within the streaming budget. The chunk overview has a **Fit island** view that does not change loading.

- **Record performance (30 s)** works during normal play with F3 closed; reopen F3 and **Export performance trace**. Use `?debug=1&trace=1` to capture startup. Reports stay local.
- **Material preparation comparison**: normal startup prepares the initially loaded visible world. All five GLB loader families prepare their actual decoded/processed source before presentation (High WebGPU: direct and wet beauty variants), sharing scene-owned sources instead of eagerly downloading the island. `?trace=1&material-preparation=variants` retains D-170 initial-scene + targeted templates, `material-preparation=legacy` retains direct-only targeted templates, and `?trace=1` uses automatic preparation. Compare startup wall time, `initial-world` and per-source `material-prepare` elapsed, `material-build` events and renderer resource counters at the same camera/settings. Terrain and runtime-specific/shadow variants can still build; no full-world preload.
- `?profile=1` opens manual profiling. `?profile=benchmark` runs the fixed four-leg route; add `&backend=webgl2` for the forced fallback. The route is not representative of the full live game.
- **Test modes → Ground shader comparison**, or `?profile=ground-comparison` (`&backend=webgl2` for fallback). A = original noise, B = generated packed maps, C = maps + cheaper material paths. Six mirrored dry High runs at 100% scale, each fresh scene, 3 s warm-up and 1200 fixed steps (20 simulation seconds); actual wall time may vary. Traffic/residents/audio/weather are disabled to isolate the renderer. Keep the viewport, DPR and tab focus fixed; download one compact JSON for all runs (frame intervals and GPU samples retained). Original/optimized GPU times must be compared on the same backend. For visual checks in inspection: `?inspect=1&start=downtown&time=day&ground=maps` (B), `ground=optimized` (C), or `ground=original` (A). B (packed maps) is the default in ordinary gameplay and inspection without an override; A/B/C comparison remains available.
- **Wheel ground-query CPU comparison (#161)**: run `node --experimental-strip-types scripts/benchmark-ground-queries.mjs` to compare the old wheel caller with the new one on the same point queries; add `--reference ../base-checkout` (same authored map, installed dependencies) for a cumulative pre-A1 comparison, or `--reference ../a1-checkout --index-only` for the index change alone. Outputs exact surface/height/curb/traction parity, candidate/call counts, index payload bytes and mirrored median timings over 488 synthetic Downtown wheel contacts. This is not a game FPS or GC benchmark.
- **Recurring CPU work (#163)**: `node --experimental-strip-types scripts/benchmark-cpu-hotpaths.mjs --reference ../previous-checkout` compares exact four-corner camera bounds, unchanged vehicle scar updates (old renderer module), and narrow resident track feed against the full diagnostic snapshot. Reports mirrored isolated elapsed times, ray count, requested matrix uploads and record checksums. No native FPS/GC claim; use normal F3 traces for matched live routes.
- **Test modes → Render resolution comparison** (or `?profile=resolution`) runs 100% and 75% twice at the same Downtown camera, with High and shadows on. Keep the tab focused and its size fixed for roughly 36 seconds, then download the combined JSON. This diagnoses pixel-dependent cost; it does not change player graphics settings.
- **Test modes → Driving resolution comparison** (or `?profile=resolution-drive`) automatically drives the same Downtown boulevard at both scales. Each run starts a fresh scene and drives for the same eight simulation seconds. The JSON includes route checkpoints, crossed tiles, tile activations and collision waits; leave the tab in the foreground until export is ready. This is a fixed traffic-free diagnostic, not a graphics preset or normal-play FPS test. The JSON also includes one-second simulation sections and the slowest sampled frames. Counts of submitted surface, blended, cutout, skinned, instanced and other draws help locate workload changes; they are not per-material GPU timings.
- **Test modes → Driving upscaling comparison** (or `?profile=upscaling-drive`) runs the same drive twice each at native 100%, plain 75% and 50%, and 75% and 50% with Three.js FSR 1 (ten drives total). Requires WebGPU; the separate two-scale benchmark still works on WebGL 2. Keep the tab in the foreground at a fixed size and download the one combined JSON. This does not enable upscaling in normal play.
- **Test modes → NPC stress test** and **Distant NPCs (stress test)** run the same 10 → 20 → 50 → 10 walking crowd with Level 2 and Level 3 geometry, respectively, at the same dry Civic Square camera on High. Keep the tab focused and its size fixed for roughly 46 seconds per run after loading. Both JSON exports include the geometry level, animation and draw timing, and available GPU timings (`?profile=npc-stress&npc-geometry=near` or `far`). These tests isolate rendering and animation, not NPC AI or collisions.
- **Test modes → Rain comparison** (or `?profile=rain-comparison`) captures the original and revised rain in one JSON, in original → revised → revised → original order. It keeps the same wet gas-station view, High and fixed viewport for about 40 seconds. SSR is off by default; add `reflections=fast` for an equal SSR opt-in in both variants on WebGPU. The export contains full traces and per-run CPU/GPU summaries. This rendering benchmark excludes gameplay traffic and audio.
- **Test modes → Vehicle stress test** runs the same 10 → 20 → 50 → 10 sequence on the airstrip with moving minivans, pickups, delivery vans, buses, refuse trucks and ambulances. Every ten vehicles repeat the same model proportions. The report lists each fleet and compares frame cadence and rendering without traffic AI, wheel physics or collisions.
- For stutters, record normal play without inspection or benchmark modes. Compare **p95/p99 and frames over 33.3 ms** at matched viewport, quality and scene conditions. CPU submission can include driver waits and nested spans overlap. WebGL 2 can report whole-render GPU timing; supported hardware WebGPU can report individual pass timing. Missing measurements are unavailable, not zero.
- **High**, **Balanced** and **Low** are fixed presets. The game remembers your selection. Balanced disables optional detail and sun shadows; Low also uses a 75% render scale. Pin quality, for example `?quality=high`, when comparing. The current hardware baseline is recorded under D-118 in [progress](game-development-docs/PROGRESS.md).

### Inspection shortcuts

Use `?inspect=1` and append these options. Inspections can disable live systems and are not gameplay performance baselines.

| What to inspect | Options |
|---|---|
| Transport | `start=parking`, `motorcycle`, `boat`, `beach`, `helicopter`, `plane`, `taxi` |
| Island | `start=quay`, `dock`, `harbor`, `crossing`, `west`, `east`, `supermarket`, `fuel-station`, `marina`; `?overview=1` is the separate north-up rendered view |
| Street life | `start=signals`, `junction&signals=1`, `wildlife`, `props&car=parked:4`, `pedestrian-reactions`, `takeover`; `police=1` enables the wanted response |
| Doors and jobs | `start=door-marina`, `door-supermarket`, `delivery&missions=1`, `vehicle-job&missions=1` |
| Day and weather | `time=dawn`, `day`, `dusk` or `night`; `time=117&clock=run` previews a transition. `weather=rain`, `cycle` or `drying` shows wet conditions. |
| Graphics comparison | `backend=webgl2`, `shadows=original`, `materials=original`, `scenery=original`, `scenery-batches=original`, or `lighting=neutral` at a fixed camera. `?smoke=auto` and `?smoke=webgl2` run an additional startup probe. |

## Credits and project docs

Code is MIT. The 98 Polyfork models and 111 original OpenVice models are CC BY 4.0; see [shipping credits](public/models/ATTRIBUTION.txt) and [model approval records](asset-licenses/README.md). Audio uses reviewed CC0 recordings and procedural voices; see the [audio intake](asset-licenses/2026-12-10-freesound-audio.md) and [current catalog](public/audio/manifest.json). The production build rejects missing, altered or unreviewed public files. A clean asset check verifies existing records, not new legal permissions.

- [Game design](game-development-docs/GAME_DESIGN.md) and [development plan](game-development-docs/GAME_DEVELOPMENT_PLAN.md)
- [Architecture](game-development-docs/ARCHITECTURE.md) and [file map](game-development-docs/FILE_MAP.md)
- [Requirements](game-development-docs/REQUIREMENTS.md), [decisions](game-development-docs/DECISIONS.md) and [open problems](game-development-docs/PROBLEMS.md)

Use [AGENTS.md](AGENTS.md) for contributions and scope approval. Code and docs are in English; design discussion is in German.
