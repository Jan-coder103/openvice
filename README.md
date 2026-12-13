# Open-world sandbox game

An original, Florida-inspired, fully 3D top-down single-player crime sandbox, developed incrementally with coding agents. Desktop web first, mobile later. TypeScript and Three.js. Intended for public GitHub distribution and community contributions, without a required hosted game server.

The island is playable on foot, swimming, in cars, on a sport motorcycle, by boat and aircraft, with taxis, local AI traffic and sidewalk residents. See the [roadmap](game-development-docs/FEATURE_ROADMAP.md) and [progress log](game-development-docs/PROGRESS.md) for phase status and verification. Code and documentation are in English; the owner discusses design in German.

## Local development

Use Node.js 22.12 or newer (verified with Node 26.13.0 and npm 11.20.0).

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The page initializes the asset registry, Three.js and Rapier, then opens the game at viewport size. In **Developer tools**, Stop scene releases its graphics and physics resources; Start scene creates a fresh session. This requires JavaScript and WebAssembly; no hosted game server or external assets are needed. Firefox is the primary target and Chrome is also supported. F003 checks production startup/reload in Playwright Firefox and branded Google Chrome; exact browser versions and backend limitations are recorded in PROGRESS.md.

```sh
npm run check       # typecheck, dependency/startup tests, production build
npm audit           # current registry advisories for the complete dependency tree
npm run preview     # serve the production build locally after building
```

Individual commands: `npm run typecheck`, `npm test`, `npm run build`. Commit the lockfile with dependency changes and use `npm ci` for repeatable installs. Dependencies use exact versions. Production output is in ignored `dist/`; deploy all of it over HTTP(S), including the hashed WebAssembly file. Serving `.wasm` as `application/wasm` enables streaming compilation; Rapier falls back to ordinary compilation if the server uses another MIME type.

Normal startup creates a WebGPURenderer main scene with automatic WebGL 2 fallback, the authored island and an elevated north-up walking camera. The simulation runs at a fixed 60 Hz independently of rendering. Production builds load Rapier's WebAssembly separately after verifying that it matches the binary embedded in the pinned compatibility package; development retains the package's original embedded path. The model files are supplied by Polyfork; see model credits and licensing below.

## CI and browser smoke checks (F003)

```sh
npm ci
npx playwright install --with-deps firefox chrome
npm run check
npm run test:browser
```

`test:browser` requires a current production build from `check` or `build`. Playwright owns a preview server on port 4173 and refuses to reuse an existing server. It uses its matching Firefox build and installed branded Chrome (`channel: chrome`); installing Chrome can require system permissions. To inspect a supported local GPU interactively, use `npm run test:browser -- --headed`. Do not enable unsafe GPU flags just to obtain a pass.

The suite opens the real main page, verifies dependency startup and reload, checks automatic backend selection and forced WebGL 2, reads back a red pixel from a small noninteractive fixture, and verifies a simulated unavailable-GPU failure. F004 checks registry startup failures and all 107 shipped model hashes and credits in both browser projects. F005 checks advancing frames, resize, three stop/start cycles, page lifecycle events, delayed initialization cancellation and context loss/restart. F006 additionally drives the real main scene at controlled 30/60 FPS timestamps and verifies equal marker motion and physics cleanup. Startup, reload, resize and repeated teardown share one lifecycle test per browser; both backend modes still have independent smoke probes. The long terrain-streaming test keeps the same physics route at four fixed steps per rendered frame. Separate 30/60 FPS parity and real-time benchmark checks still run. No second playable world or render loop is introduced. Manual equivalents are `/?smoke=auto` and `/?smoke=webgl2` on the same application. Normal startup runs the main scene without running that extra probe.

The HTML report in ignored `playwright-report/` includes JSON attachments with browser versions, API/adapter availability, WebGL renderer strings, selected backend and pixel results. Actual rendering failures fail the suite. If independent capability checks find neither usable backend, that combination is explicitly skipped with blocker evidence rather than claimed as rendered. An automatic WebGL fallback pass does not imply a WebGPU pass. Software-rendered smoke results do not satisfy integrated-GPU performance requirements.

`.github/workflows/check.yml` runs clean install, typecheck, unit/integration tests, build and both browser projects on pushes and pull requests using Node 22.12.0. Reports/traces are retained as CI artifacts for 14 days. The hosted workflow must run after publication; local checks do not prove a hosted run succeeded. F004 also enforces reviewed public assets during every production build.

## Procedural materials (F040)

Asphalt, deck boards and selected plaster walls use a shared generated finish; no texture downloads are needed. Compare the same harbor camera at `/?inspect=1&start=quay&backend=webgl2` and with `&materials=original`. The latter changes only the material treatment, not scene placement, collision, or lighting.

## Walking, driving camera and minimap (F019/F029)

Use WASD to walk or hold either **Shift** to sprint. Hold **← / →** to orbit the outdoor camera. On foot, movement follows the view; while driving, the camera follows the vehicle’s facing with the chosen orbit offset. The minimap shows the area around you, rotates with the camera, and has a small icon for sunrise, day, sunset or night. **W** on the map marks the workshop and garage. Press **M** or tap the minimap for the full north-up map; dismiss it with **M**, **Esc** or Close.

## Graphics quality (F022)

**Auto** is the normal gameplay default. Sustained load first hides small cosmetic props (Balanced), then lowers the 3D drawing resolution (Low). It restores quality when frames remain fast. Roads, buildings, dock rails, walking and collision do not change. Choose a fixed preset under **Developer tools → Graphics quality** to override it, or add `?quality=high`, `?quality=balanced` or `?quality=low` to compare. F3 shows the current tier. Inspection and profiling default to High for comparability; explicitly use `?inspect=1&quality=auto` to observe changes. High additionally enables the sun shadow pass (F041); Balanced and Low keep it off.

## Street detail and parked vehicles (F023–F025)

The standard scene draws nearby litter in High quality and streams stationary empty vehicles with their local bays. Open `/?inspect=1&start=parking` to see the first delivery van and minivan, or add `&car=parked:8` to inspect the pickup approach. Parked cars have collision. Press E near a vacant car to enter, and E again to exit when there is a safe spot. When seated, W accelerates, S brakes (then reverses), and A/D steer. Slow down before exiting. Hard crashes leave visible wear; serious damage produces smoke and reduces engine power until the car cannot accelerate. Braking and safe exit still work. Damage stays with a resident car across entry/exit and resets when an ordinary distant car respawns.

## Traffic signals (F068)

The boulevard crossings near x=218 and x=301 have working traffic lights and white stop lines. NPC traffic waits for green and room beyond the junction. Green permits entry when the existing reservation is available; cars already committed continue through amber/red. An all-red interval holds until they clear. Other junctions keep their existing priority rules. The signals remain visible at every quality tier, with a simple lit fallback if the model fails to load. They do not add fines or change player or police controls.

Inspect the same island at `/?inspect=1&start=signals&backend=webgl2`. Three actual cars demonstrate side-road passage, boulevard waiting and release. `/?inspect=1&start=junction&signals=1&backend=webgl2` retains the player-blocked exit fixture with signals enabled. Legacy inspections omit signals unless requested; ordinary play enables them. Audio and increased traffic density remain separate features.

## Sport motorcycle (F043)

One original sport bike is parked beside the northern local road near x=316, z=-193. Inspect the same island at `/?inspect=1&start=motorcycle`. Walk within reach and press **E** to mount. **W** accelerates, **S** brakes then backs slowly, and **A/D** steers. The bike responds faster than cars, limits turning at speed and visually banks into corners. The rider remains visible. Slow down before **E** to dismount onto supported clear ground; reentry keeps the same bike and damage. Missing bike or rider art uses visible fallbacks. This first arcade pass has no wheel animation, wheelies or rider ejection.

## Fishing boat (F031)

Walk to the west side of the T-dock's wide end, or inspect with `/?inspect=1&start=boat`. Press E when **Board boat** appears. W applies forward thrust, S applies reverse thrust to slow or back up, and A/D steer the rudder. The boat keeps drifting and coasting when controls are released. Camera and minimap follow its heading.

Return alongside the same boarding point, parallel to the dock, and nearly stop before pressing E for the supported dock exit. Away from the dock, nearly stop and press E to swim if there is clear water beside the boat. Moving, obstructed and out-of-bounds water exits are refused. Swim back beside the hull and press E to reboard. Shore, dock and outer water limits block the hull. The unoccupied boat is moored; walking far away unloads it, and returning restores a fresh boat. Missing art uses a visible fallback. Stop/start resets the boat with the rest of the world.

## Swimming (F042)

Walk into the sea from a natural beach or bank. WASD swims relative to the camera; release to float. Swimming has a fixed speed and Shift does not increase it. Approach a clear natural shore to walk ashore automatically. Built quay and dock rails stay solid. The boat's supported dock exit remains available; a nearly stopped boat also allows checked open-water exits and reboarding. The prone player uses alternating crawl strokes in the water, or a horizontal capsule if its model is unavailable. Outer water boundaries remain solid.

Inspect the existing beach at `/?inspect=1&start=beach&backend=webgl2`, or the boat at `/?inspect=1&start=boat&backend=webgl2`.

## Helicopter (F044)

Open the map with **M** and look for the **H** pads. The helicopter starts at the pad just south of the central boulevard; `/?inspect=1&start=helicopter` opens beside it. Press **E** at the cabin to board. **Space** climbs, **Shift** descends, **W/S** moves forward/back and **A/D** turns. Release the controls to hover. Land on a pad or another clear, supported patch of ground. Stop and press **E** when there is a safe place to stand beside the cabin. The pilot cannot exit in midair.

## Light plane (F045)

The **RWY** landmark on the island map marks the airstrip; `/?inspect=1&start=plane` opens beside the plane. Board with **E**. Build speed with **W** along the runway and hold **Space** to lift off. **A/D** steers, **S** slows, and **Shift** descends. For landing, line up with the marked strip from either end, slow down, and descend. Stop on the runway before exiting with **E**.

## Taxi passenger (F046)

Look for the yellow roof sign on a minivan. **E** hails a nearby taxi, then **E** boards when it is stopped and within reach. The NPC drives; movement keys do not steer it. Boarding opens the full map. Tap or click a destination; it snaps to a reachable road stop, closes the map, and the taxi drives there. Press **E** to request a safe stop early, or to get out at a safe stop. There is no fare. Try the same main-world behavior from the nearby sidewalk with `/?inspect=1&start=taxi`.

## Shoreline wildlife (F047)

Look for a sideways-walking shore crab on the sand and a crocodile on the grassy bank of the outer beach, or open `/?inspect=1&start=wildlife` in the same island. Both animals stay ashore and do not change walking, swimming or vehicle behavior.

## Vehicle entry and exit animation (F048)

Successful transfers show a short reach, crouch and sit/stand motion using the existing player rig. The vehicle's normal controls and safety checks still apply; requesting a taxi stop or attempting an unsafe exit does not animate an exit. A missing player model uses the same path with the capsule fallback. No new animation download is required.

## Day and night (F049)

Normal play starts at dawn and loops through dawn, day, dusk and a cool, playable night in eight minutes. Each of the four lighting poses holds for 118 seconds and eases to the next over two seconds. At High quality the same shadow pass follows the active light, with less contrast under the moon. Balanced and Low retain the lighting cycle without realtime shadows.

Compare a fixed harbor camera with `/?inspect=1&start=quay&time=dawn`; change `time` to `day`, `dusk` or `night`. To preview a transition without waiting, try `/?inspect=1&start=quay&time=117&clock=run` (dawn to day) or `time=357&clock=run` (dusk to night). Add `&shadows=original` for the same lighting without real shadows. Existing inspection routes without a time and the automated benchmark retain the original fixed light.

## Pedestrian reactions and occupied cars (F050/F051)

Pedestrians have solid collision. They walk away after walking contact; sprint contact makes them fall, recover, then run. They also sprint away from a car driving toward them onto the sidewalk. Inspect a deterministic resident with `/?inspect=1&start=pedestrian-reactions`.

Press **E** near a reachable, nearly stopped NPC car to take it over. The driver falls by a clear side door, gets up, and flees; if neither side is safe the takeover is rejected. **E** still hails or boards a taxi normally. **Shift+E** explicitly takes over an idle taxi if it has no passenger or active stop. Try the ordinary-car interaction in the main island with `/?inspect=1&start=takeover`.

## Loadout and aiming (F052)

On foot, hold **Q** to open the weapon wheel. Choose empty hands, a pistol or a snowball by pointing and releasing **Q**, clicking, or using the arrow keys and **Enter**. With the pistol equipped, the character faces the mouse. **Left click** fires or throws; hold **right click** with the pistol to tighten the crosshair and walk slower. A shot stops at the first collision and can move existing interactive scenery; NPC combat, police and ammo management are not part of this first pass. Opening the full map or a vehicle transfer interrupts gameplay input.

## Player health (F053)

The green HP strip below the minimap tracks the player, separately from vehicle damage. Strong road-vehicle collisions and crashes in a driven car lower HP; changing seats does not reset it. Restarting a scene starts a fresh player session. This pass does not add armor, regeneration, death/respawn, or NPC combat.

## Main scene lifecycle (F005)

The main page runs the persistent scene automatically. Open **Developer tools** for Start/Stop and other developer controls. Stop scene cancels its pending frame, disconnects resizing, disposes geometry/materials and renderer resources, then removes the canvas. Start scene creates one fresh session. Page hide stops it; page show can recreate it. Startup cancellation and repeated commands cannot leave overlapping sessions. A lost graphics context stops the scene and enables a clean restart; failed dependency/asset startup instead requires page reload.

Use `/?backend=webgl2` to force the main scene's fallback backend, and `/?inspect=1` for opt-in lifecycle evidence (frame count, dimensions, pixel ratio and renderer-tracked bytes). The default page has no continuous diagnostic output. These lifecycle checks are separate from the F3 menu and profiler. The existing `?smoke=auto`/`?smoke=webgl2` parameters still run an additional disposable pixel probe on the same page; `backend` selects the persistent scene backend independently.

Browser reports include main-view screenshots and lifecycle snapshots. The headless host currently proves fallback behavior only. GPU memory counters are engine tracking, not driver memory measurements; hardware performance, actual browser back/forward-cache behavior and Safari remain unverified. A host without the requested graphics backend produces an explicit blocker attachment/skip instead of a rendering pass.

## Models and credits

The 96 original models are from **[Polyfork](https://polyfork.dev/)** and are used under **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**. They were supplied by the project owner and sorted without modifying model contents. Eleven additional original models were created by Codex using Three.js and are also licensed CC BY 4.0, as approved by the owner. The catalog now contains 107 models; see [original model details](asset-licenses/2026-12-10-codex-models.md). Individual credits and source links are in [ATTRIBUTION.txt](public/models/ATTRIBUTION.txt); provenance and license evidence are recorded in [asset-licenses/README.md](asset-licenses/README.md). The MIT license covers project code; it does not replace these model licenses. Polyfork does not endorse this project.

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
src/assets/       # Reviewed metadata registry and URL lookup
asset-licenses/   # License evidence and instructions
```

The schema-2 [model inventory](public/models/manifest.json) records stable IDs, paths, source URLs, sizes, checksums and hash-bound redistribution approvals. Main startup validates the metadata; F020 loads a palm and two shrub variants; F066 also fits selected registered buildings, docks and static props without blocking terrain or movement. Model consumers use `getModel(id)` and `getModelUrl(id)` from `src/assets/index.ts` so visual replacements can preserve gameplay identity.

```sh
npm run check:assets  # validate all managed public assets and shipping evidence
```

The Vite build plugin runs this check before public files are copied, so both `npm run build` and direct `vite build` reject unregistered files, changed hashes, unapproved metadata, missing model files, credits/evidence and public symlinks. `npm run check` and CI include it through the build. New files need individual review and registration; instructions are in [asset-licenses/README.md](asset-licenses/README.md). Existing D-033 approval retains its evidence limitations, including the eight models without embedded notices. Automated validation checks approval records and file identity; it does not establish new legal permission.

## Audio catalog (F055 pending)

The owner supplied 17 Freesound recordings and confirmed each was checked as **CC0 1.0**. They are sorted under [`public/audio/`](public/audio/) and indexed with hashes and media metadata in [`manifest.json`](public/audio/manifest.json). The review basis and per-file inventory are recorded in [the audio intake note](asset-licenses/2026-12-10-freesound-audio.md). Individual Freesound page URLs were not included with the drop. The files are cataloged for future use; playback and runtime loading remain pending in F055.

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

## Fixed-step physics (F006)

The main marker starts 8 m above the ground and settles with its center near 1.5 m. Each scene session owns one Rapier world and dynamic marker body/collider; F014 streams matching island collision meshes. Rendering receives interpolated plain poses; Rapier handles stay inside physics. Stopping, context loss and cancelled startup release that session's world; restarting creates a fresh drop.

Core uses the first frame timestamp as its time origin, accumulates elapsed seconds and advances physics at 1/60 s per step. Each frame runs at most eight steps and retains excess time debt; it never skips physics steps to catch up. Sustained overload or a long suspended frame can therefore leave simulation behind wall time until debt drains. `?inspect=1` includes body/collider counts, step count, timing debt, current marker pose and interpolated pose. The initial Firefox F013 run measures the flat foundation only; it does not establish a full-game performance budget. Pagehide/stop/restart starts a fresh clock; ordinary background throttling retains debt.

Node integration tests cover equal 30/60 FPS trajectories, contact settling, interpolation, bounded catch-up, invalid input and stale/foreign body identities. Browser evidence uses controlled frame timestamps to verify the real main-world composition; it does not measure browser throughput. Input, walking and foundation streaming are now integrated; vehicles remain queued.

## Input actions (F007)

While the scene runs, physical W/A/S/D positions map to up/left/down/right actions. Either Shift key holds sprint. Hold **Z** for a close view; release to restore the normal camera. Hold multiple directions together; release clears each action independently. These actions control the player capsule and its animated visual. The original orange marker remains a separate falling physics object. Add `?inspect=1` to inspect logical input booleans in scene diagnostics.

Text fields and browser Ctrl/Meta/Alt shortcuts retain normal behavior. Moving focus into an editor, losing window focus, hiding the page or stopping the scene clears held actions; press again after returning. Each scene owns and removes its keyboard listeners. The pure action state and copied snapshot contract allow later devices to supply actions without exposing keyboard events or simulation timing. Touch/gamepad controls and a rebinding interface remain future work.

## Walking and collisions (F008)

Hold physical W/A/S/D positions to walk the blue capsule up/left/down/right relative to the current view. Diagonals have the same intended speed as cardinal movement (provisional 4 m/s); opposite directions cancel and release stops horizontal motion. Rapier supplies gravity, floor/obstacle contacts and wall sliding. The original F008 test enclosure was replaced in F014 by island shoreline and bridge limits. Stop/start resets the scene and player spawn.

The original marker still drops on the island, away from the boulevard. No models or external artwork are loaded for this geometry. The F009 camera follows the interpolated capsule position with fixed north-up orientation (world north is -Z, east is +X). `?inspect=1` includes player poses and character counts. Swimming is integrated in F042; jumping remains future work.

## Walking camera (F009)

The view translates with the rendered player while keeping its orientation fixed. W moves north/up, D east/right; turning or moving backward does not rotate the view. Perspective defaults are a 30° vertical FOV, 55° downward pitch and 50 m target distance. These are provisional tuning values, configurable through `createMainScene`'s optional `walkingCamera: { fov, pitchDegrees, distance }`; accepted ranges are 10–60°, 10–85° and 5–150 m. There is no runtime zoom UI.

Follow uses the same interpolated position as the capsule with no extra smoothing or frame-dependent lag. Resize changes aspect ratio while preserving vertical FOV and orientation. `?inspect=1` includes copied camera position, target, quaternion, FOV and aspect. F029 adds smooth driving-camera and minimap orientation transitions using the same fixed-step interpolation.

## World identity (F010)

Every main scene session has a fresh world context backed by the same immutable `main-exterior` definition (currently revision 6, seed `island-v1`). Tiles have stable keys such as `main-exterior@6:-1,0`. World north is -Z and east +X; the grid starts at (0,0). Each cell includes its minimum edges and excludes its maximum edges, so a coordinate exactly on a seam has one owner. Negative positions use floor division.

F011 used 10 m foundation cells. F014 streams 20 m cells for the authored island; final hardware budgets remain open. Increment the definition revision when changing seed, cell size or coordinate convention. `?inspect=1` includes the player's tile from the current fixed-step pose, world namespace/revision and context disposal state. Stopping clears that tile; restarting the same definition recreates the same IDs. Context validity and world definitions live in `src/world/index.ts`; adapter resources remain owned by the main session. Foundation streaming is described below; interior transitions remain F061.

## Streaming policy (F011, updated in F014)

The original 80 m foundation used 10 m cells. The island uses the same streamer with 20 m cells and clipped meshes instead of uniform floor boxes. The camera view plus a 2 m buffer requests cells; a 4 m retention buffer reduces churn. Player and marker collision footprints are protected independently of visibility. If required collision is late, physics waits while preserving its full elapsed-time debt. Initial visible/collision ground is ready before walking starts.

At most 64 cells are resident, four preparations run concurrently, and each frame starts, activates or unloads at most four cells of each kind. Asynchronous preparations stay detached until activation; cancelled/stale results are released. Stopping waits for pending work and removes tile bodies/visual instances before their adapters. The primitive provider currently prepares synchronously; controlled deferred providers exercise async ownership in Node integration tests.

`?inspect=1` includes streaming counts, protected/ready cells, load/unload/cancellation totals, peak residency, collision waits and the renderer's terrain-tile count. The renderer shares one vertex-color material; the player and marker are permanent, and streamed tiles only allocate physics bodies where collision exists. Tile limits are walking-speed bounds; model loading, traffic and hardware performance budgets remain later work.


## Diagnostics and benchmarking (F012/F013)

Press **F3** or click **Diagnostics (F3)** in **Developer tools** if the browser reserves the key. The panel shows delivered FPS and frame interval, triangles and draw calls, active tiles and pending loads, actor count, CPU simulation time, and the active graphics backend. Enable world collision shapes or actor hitboxes independently. The lines are visual aids: neither toggle changes collision behavior. Closing the panel removes them. On a touch device, open `/?debug=1` and tap **Debug**; this does not enable the reduced-activity inspection scene.

- **Camera zoom controls** adds ▲/▼ and a percentage to the normal outdoor HUD when F3 is closed. It starts from the **100%** reference and adjusts the real view in five-point steps. A too-wide view backs off before exceeding the terrain budget. Turn it off to resume the calibrated lens: desktop 150% on foot and 140–70% in a car; touch 160% on foot and 125–95% in a car. The camera widens with speed. Hold **Z** or the touch magnifier for a temporary close view.
- **Chunk overview** shows a north-up map of the player, real camera bounds and current chunk states, with dashed outlines for collision protection. Tap **Fit island** to see much farther without changing the game camera or which chunks load.
- **Record performance (30 s)** captures ordinary play, including with F3 closed. Reopen F3, stop if needed, and **Export performance trace**. The report lists slow frames next to chunk activity, CPU timings and model download/decode/install events. Use `/?debug=1&trace=1` to capture terrain and model work from scene start. The capture is local; it does not upload data.

- `/?profile=1` opens the manual profiler. Start recording, move around, and stop to download JSON.
- `/?profile=benchmark` warms up and walks a fixed four-leg route in the main world. The result appears automatically.
- `/?profile=benchmark&backend=webgl2` repeats the same scene using the forced fallback.

For an integrated-GPU baseline, run both benchmark URLs in Firefox and Chrome at the same viewport and zoom. Keep the tab visible and keep diagnostics closed. Use **Hardware / OS notes** to record the laptop model, CPU, GPU and OS. Save all four reports locally, including blocked/unavailable backend outcomes. A report that selected WebGL 2 automatically is not a native WebGPU result. Software-rendered reports are smoke evidence only.

The JSON records the requested and actual backend, WebGPU availability, available renderer information, CSS size and drawing buffer, frame-time percentiles, counts of frames over the 60/30 FPS budgets, and CPU work for streaming, simulation and render submission. Render submission is not GPU execution time. Nothing uploads these reports automatically.

For a stutter comparison, use normal play (no `inspect=1` or `profile=benchmark`). Drive the same route with the same viewport, zoom, graphics preset, weather, light phase and cache state. Keep F3 closed while driving. On the laptop, repeat with recording off and on; compare frame intervals (p95, p99 and counts over 33.3 ms) using the same external frame timing method for both runs if measuring recorder overhead. Use a separate cold-cache trace to investigate first-use spikes.

The trace separates outer render submission, the main render pass and any actual shadow pass, world matrix traversal and actor pose updates. WebGL first-use program/pipeline calls are hints, not exact shader compilation times. CPU-side spans measure elapsed call time (including possible driver waits); nested sections overlap and must not be added together. WebGL 2 reports sparse **whole-render GPU elapsed time** when the browser exposes `EXT_disjoint_timer_query_webgl2`, not separate GPU pass times. Recognized hardware WebGPU can still report sparse main/shadow timestamps. Missing, unsupported or invalid samples are unavailable, never zero.

The current owner baseline uses Firefox auto and forced-WebGL 2 reports; Chrome comparison is deferred by the owner (D-045/P-002). See PROGRESS.md for measured values and the renderer-string limitation.

## First island layout (F014–F018)

The main scene now streams an original Florida Keys-inspired island. Walk with WASD. The island has a four-lane boulevard with shoulders and a green median, two tiers of local roads on each side in the wider northeast, eight staggered main crossings, curved local roads and short cul-de-sacs, a beach, a small cut-in harbor and bridges at both ends. The bridges lead to short protected landings. Asphalt streets, dirt access lanes and flush sidewalks follow the authored layout. The harbor sidewalk joins the quay, and a marked crossing connects the marina office. The gas station, supermarket, marina office, pastel homes and corner shops are exterior-only. Walk from the quay onto the railed timber dock with `/?inspect=1&start=dock`. Wet sand and turquoise shallows follow the existing coast. The fishing boat is accessible from the west side of the pier head; natural shores permit swimming.

Use `/?overview=1` for the north-up rendered layout review, or `/?inspect=1&start=west` / `/?inspect=1&start=east` to walk from a bridge approach in the main game. `/?inspect=1&start=harbor` starts by the quay. The overview is not a benchmark. The F013 reference measurements above used the older foundation, not this island.

Use `/?inspect=1&start=quay` for the sidewalk connection, `/?inspect=1&start=crossing` for the curved boulevard junction, and `start=supermarket`, `start=fuel-station` or `start=marina` with inspection enabled to review the individual landmarks. Inspection reports the current ground surface under the walking capsule.

The F018 reference uses a fixed warm southwest sun. Compare it against neutral lighting at the dock with `/?inspect=1&start=dock&lighting=neutral`. Neutral lighting remains inspection-only. For normal play and fixed time-of-day comparisons, see [Day and night](#day-and-night-f049).

## Knockable roadside props (F033)

A street light, rail fence and wheelie bin stand on the grass beyond the parked:4 pull-off. Vehicle impacts above their configured thresholds make them topple or move. Inspect with `/?inspect=1&start=props&car=parked:4`. Steer around fallen obstacles to reach the next prop. Low graphics quality keeps them visible and collidable; missing art uses a moving fallback. Stop/start restores the group. Distance reset and eviction remain F034.

## Wanted level (F054)

The upper-left stars show an active police response. One star can come from an actual pedestrian knockdown by your car, an aircraft theft, a car theft a nearby civilian witnesses, or ten pistol shots in ten seconds. A shot that hits an NPC starts at two stars. A cruiser begins responding from outside the camera view after roughly 20 seconds of play. A faint ground cone shows where a cruiser or officer can see; solid walls block the view. An officer who catches up stops close, pursues again if you move away, and deals arcade damage at two stars while you remain visible and in range. A vehicle impact can knock the officer down. On losing sight, the officer returns to the last known point and scans in different directions with pauses; one star fades each 30 seconds out of sight. During the search, the blue ring on the minimap and **M** map marks the last sighting or incident. Inspect ordinary play with `/?inspect=1&police=1`; add `&start=helicopter` for the aircraft entry fixture.

## Harbor delivery (F057/F058)

Follow the purple diamond to the supermarket, then press **E** on foot to collect the parcel. The diamond moves to the marina office. Press **E** there for **$150**; any route or mode of transport is fine. Use **Cancel delivery** to start over. The balance is under the minimap, **M** opens the full map, and restarting the scene clears both cash and the completed job. Open `/?inspect=1&start=delivery&missions=1` to try the same mission from its pickup.

## Repeatable vehicle jobs (F059)

Look for the purple job marker near the beach parking bays. On foot, press **E** to accept and enter the assigned vehicle with **E**. Follow the updated marker, stop in the drop-off area, and press **E** to hand off safely for **$200**. No timer. Cancel in the objective panel or roam freely. A disabled or lost car ends the job without pay. Fresh parked cars become available again through normal island streaming. Try `/?inspect=1&start=vehicle-job&missions=1` to begin beside the first offer.

## Enterable buildings (F061/F062)

Open the island map with **M** and look for the **IN** markers at the marina office and supermarket. Other buildings now have generated interiors too: approach their front entrance and press **E** when prompted. Walk back to the green exit mat and press **E** to return outside. Doors are available in free roam, but not during an active job or wanted response. Your cash, health and completed jobs stay with you; local traffic and movable scenery are rebuilt when you return.

To try the same exterior doors directly, use `/?inspect=1&start=door-marina` or `/?inspect=1&start=door-supermarket`.

## Beachside Workshop (F072)

Look for **W** on the island map (open it with **M**). Stop a car or van in the marked bay and press **E** to repair it for **$100**, repaint it for **$50**, or store it in your one-car garage. Use **Shift+E** to leave without opening the workshop. Return on foot, stand clear of the bay and press **E** to retrieve the car. Active jobs and wanted responses block service. The garage lasts for the current playthrough; restarting clears it until F074 adds local saves.

## Tropical showers (F073)

Short showers happen during normal play. You can hear and see the rain, and asphalt stays slippery for a little while after it clears. Other surfaces keep their usual grip. For a quick preview from the same outdoor viewpoint, open `/?inspect=1&start=crossing&weather=rain`. Use `weather=cycle` to watch a shower start or `weather=drying` to see the wet road after the rain.

## Deploy to GitHub Pages

In this repository, select **Settings → Pages → Build and deployment → Source → GitHub Actions** once. The **Deploy OpenVice to Pages** workflow builds the reviewed game from `main` and publishes all of `dist/`, including the models, audio, credits and hashed WebAssembly file. No `gh-pages` branch or committed build directory is needed. The workflow can also be run manually from **Actions** on `main`. Its deployment link is authoritative; for this repository the default project URL is `https://jan-coder103.github.io/openvice/`.

For a local check of the same subpath, run `npm run build -- --base=/openvice/` followed by `npm run preview -- --base=/openvice/`. Local browser saves stay with their origin and do not transfer automatically to Pages.

## Local saves and pause menu (F074)

Open the pause menu with **Esc**. **Resume** continues, **Exit** returns to the title screen, and **Settings** contains volume, mute, the game version and **Reset progress**. Reset requires confirmation and leaves audio preferences alone.

Normal play auto-saves in the current browser profile and site origin. It keeps cash, completed jobs, a car stored in the garage and the last safe on-foot location; current jobs, checked-out cars and ambient actors are not saved. If the location is blocked, the game starts at the regular spawn without removing progress. No online account or cloud save is used. Developer inspections and benchmark profiles do not touch the normal save.

## Touch controls (F064 first pass)

On a touch-first phone, the minimap moves to the upper left and the pause button sits at the upper right. Use the inset left stick to walk and steer. Tap the fullscreen toggle below Pause where the browser supports it, or tap **Loadout** on foot to select hands, pistol or snowball. The right side switches from **Sprint** and context actions on foot to **Gas**, **Brake / reverse**, and car actions at the wheel. Hold the magnifier for the close view and release to return to the calibrated zoom. Tap the minimap to open the island map. Cars, walking, doors and delivery interactions work with touch; touch aiming and firing, dedicated boat and flight controls, and phone performance measurements are still pending. Landscape gives the clearest play area, but the controls also fit in portrait.

### Custom map editor

Press **Esc → Exit → Map editor**. Start with **Sand island** on the water. Use **Shift + mouse wheel** (or the radius slider) to resize the brush, and right-drag to pan. Ground cover and heights only modify land. Draw the main roads first; click knots, then **Finish shape**. Blue arrows preview the generated vehicle routes, orange dots mark dead ends, and invalid roads are shown in red. Place house/car props, then drag a vegetation lasso with a density selected. Set a clear start point and choose **Test map**; **Esc** returns to the draft.

**Save locally**, **Export JSON**, and **Import JSON** operate on the custom map only. Choose **Play custom map** on the title screen to play the saved version. **Start game** still opens the original island and original save.
