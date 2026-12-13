# Requirements traceability

Rows describe planned coverage; partial implementation evidence is recorded below. A feature contribution does not imply the complete requirement is satisfied. N01–N18 refer to the 18 original note lines in order; D refers to confirmed discussion decisions in DECISIONS.md. D-023–D-030 derive from [owner issue #1](https://github.com/Jan-coder103/openvice/issues/1). Coverage means represented in planning, not verified in code.

| ID | Source | Requirement | Planned coverage |
|---|---|---|---|
| R001 | N01–02 | GTA-inspired top-down fully 3D world | F005 |
| R002 | N03–04 | Mainly Polyfork assets; simpler models appropriate to camera distance | F004 |
| R003 | N05 | Use suitable Three.js lighting and graphics capabilities | F005, F018, F041, F078 |
| R004 | N06 | Florida look: water, beaches, colors, boats, alligators | F014, F017, F047 (first wildlife pass; distinct alligator deferred per D-077) |
| R005 | N07 | Tile-based load/unload for FPS | F010, F011, F021 |
| R006 | N08 | Walking and swimming | F008, F042 |
| R007 | N08 | Cars and motorcycles | F024, F043 |
| R008 | N08 | Boats, helicopters and planes | F024, F044, F045 |
| R009 | N08 | Taxi passenger mode | F046 |
| R010 | N09 | Engine basics and player control first | F005, F008 |
| R011 | N09,D005 | Empty stable road/building map before decorative greens; seeded generation allowed | F014, F016 |
| R012 | N09 | Procedural bushes/trees to reduce disk storage | F020 |
| R013 | N09 | Cars with independent traffic logic before NPCs | F035, F036, F037, F068 |
| R014 | N09 | NPC walking, phone idle, jogging, sitting on benches | F038, F039 |
| R015 | N09,N12 | Detail later; optional story is a late content layer | F060; see D-098 for queue order |
| R016 | N10 | 60 FPS target, stable 30 FPS acceptable | F013, F021, F056 |
| R017 | N11 | Physics largely independent of rendering FPS | F006 |
| R018 | N12 | Later vehicle entry animations, NPC reactions and separately scoped random events | F048, F050, F070 |
| R019 | N13 | Good visual quality despite simpler models | F018, F041, F078 |
| R020 | N14 | Later texture/material upgrades on initial models | F004, F040, F068 |
| R021 | N15 | Adaptive FPS safety net removes optional small details such as grass/trash | F022 |
| R022 | N15 | At high speeds defer small details; lazy loading when slow/stopped | F023 |
| R023 | N16 | F3 collision/hitboxes, FPS, triangles, optional camera calibration, chunk overview and performance trace | F012, F013 |
| R024 | N17 | Develop in main game world; avoid endless test worlds | AGENTS.md, F003 |
| R025 | N18 | Phased development plan, short progress log, unresolved problems log | Operational documents |
| R026 | N18 | File overview with four-word descriptions for efficient agent navigation | FILE_MAP.md |
| R027 | D001 | Desktop first, mobile later, web, TypeScript/Three.js | F001, F007, F064 |
| R028 | D002 | Single-player, no required server, public GitHub community project | F001, F063 |
| R029 | D003 | Crime sandbox, driving, fun and destruction, free roam without missions | F056 |
| R030 | D003 | Repeatable structured vehicle theft/delivery missions with money rewards | F057, F058, F059 |
| R031 | D003 | Limited story rather than story-driven design | F060 |
| R032 | D004 | Modular stable architecture, monthly agent iterations, contributor extensibility | F001, F002, F003, F063 |
| R033 | D005 | Stable recognizable places, fixed seed allowed, prioritize performance | F014, F020 |
| R034 | D006 | English development and documents, German discussion | AGENTS.md, F001 |
| R035 | D007 | Default north-up walking camera; arrow-key orbit and view-relative WASD, hold Shift to sprint; heading-follow driving camera with device-specific speed-based zoom and a held close-up | F007, F008, F009, F029 |
| R036 | D008 | Small Florida island with two bridges, main/side/connecting roads, shops, homes and marina | F014, F015, F016, F017 |
| R037 | D009 | Early land walking and cars; swimming and other transport deferred except boats | F008, F026, F042 |
| R038 | D012 | Persistent ordered feature queue with owner approval, tests and completion tracking | AGENTS.md, FEATURE_ROADMAP.md |
| R039 | D010 | Nearby parked cars first; later local traffic; distant actors despawn | F025, F036 |
| R040 | D013 | Accessible semi-realistic arcade handling: mass, inertia, throttle oversteer where appropriate, speed/braking understeer and less grip on dirt | F015, F027, F028 |
| R041 | D015 | Early boats with shared lifecycle and distinct drift/coasting/propulsion | F017, F024, F031, F042 |
| R042 | D020 | Aggressive safe distance/offscreen unloading and reconstruction | F011, F034 |
| R043 | D011 | Warm low-angle dawn/dusk and readable moonlight in a four-phase eight-minute cycle, with subtle short midday shadows | F018, F049, F078 |
| R044 | D017 | Player-centered camera-up minimap (top-left on touch), four-phase clock and mapped garage; full north-up map on M or minimap click; separate health footer | F019, F029, F053 |
| R045 | D018,D020 | Rich ambient details and living city before missions; local litter streaming | F023, F068, F069, F056 |
| R046 | D014 | Visual damage, smoke, acceleration loss until disabled | F030 |
| R047 | D016 | Vacant vehicles first; later NPC removal and takeover | F026, F051 |
| R048 | D021 | Exterior and missions first in development; interiors use separate contexts and unload the exterior | F010, F061, F062, F071 |
| R049 | D019 | Early data-driven knockable lights, fences, bins and extensible physics props | F032, F033 |
| R050 | D020 | Ordinary damaged props reset automatically after unloading or delay | F034 |
| R051 | D022 | Defer detailed NPC behavior decisions; preserve original activity ideas | F038, F039 |
| R052 | D009,D017 | Weapons and police later, not initial sandbox | F052, F053, F054 |
| R053 | D018 | Initially silent; audio later using owner-sourced assets; procedural engine sound approved under D-109 | F055, F056, F076 |
| R054 | D009,D018 | No initial economy or missions; add after living sandbox | F057, F058 |
| R055 | D023 | Elevated downward-angled perspective camera with narrow configurable FOV; preserve walking/driving orientation | F009, F029 |
| R056 | D024 | Official Rapier 3D JS/WASM bindings for bodies, collisions, forces and props; game-specific vehicle/boat handling above adapter; pin dependencies and check advisories | F001, F006, F027, F031, F033 |
| R057 | D025 | Dense Florida Keys island, approximately 800 m long; at least 20 houses, several shops, gas station, supermarket, marina, beaches and greenery; larger urban area deferred | F014, F016, F017, F020 |
| R058 | D026 | Designed roads/major landmarks; fixed-seed rule-based houses, gardens, vegetation and smaller decoration | F014, F016, F020, F023 |
| R059 | D027, superseded by D-118 | Target device is the owner phone/modern hardware; the old integrated-GPU laptop is best effort, not an acceptance gate; retain 60/30 FPS goals | F013, F021, F022, F056 |
| R060 | D028 | Firefox primary and Chrome officially targeted from start; Safari deferred until testing possible | F001, F003, F005, F063 |
| R061 | D029 | Three.js WebGPURenderer with automatic WebGL 2 fallback; prefer cross-backend TSL shaders; early forced fallback and backend performance comparisons | F001, F003, F005, F013, F040, F041 |
| R062 | D098 | Use earned cash for workshop repair and repainting; store and retrieve one vehicle at a recognizable open-bay garage with cross-restart persistence | F072, F074 |
| R063 | D098 | Brief tropical showers with rain audio, wet asphalt, modestly reduced asphalt grip and drying; no puddles or flooding initially | F073 |
| R064 | D098,D102 | Local resume from a safe exterior location with durable progress and the stored garage vehicle; regenerate ambient actors. Pause menu provides resume, exit, settings, and confirmed progress reset | F074 |
| R065 | D098,D117 | Separate map editor and sandbox: water-first land mask, surface and height brushes, Bézier roads with generated traffic, placeable props, seeded lasso vegetation, and local/JSON persistence. Keep the original map and save | F075 |
| R066 | D-114 | Make the supermarket, café, snack stand and boulevard food truck feel inhabited. Bound nearby staff and customer routines; leave random events separate | F077 |

R057 width remains unconfirmed at approximately 300 m; suggested 20–30 houses and 4–6 shops are not fixed counts. D-030 reconfirms R013 traffic-before-pedestrian sequencing and R043 initial lighting; no new feature or queue reordering is introduced. Existing F001/F003/F005/F006 establish dependencies before camera, world, handling and polish work; these requirements refine their existing scope.

When implementing a requirement, add linked task/commit and verification evidence. Do not delete requirements without owner approval; mark deferred or superseded with rationale. Original notes remain preserved separately.

F001 evidence (2026-12-06; R027,R028,R032,R034,R056,R060,R061): exact package pins and lockfile, English TypeScript startup, no required hosted game server, clean install, two dependency integration fixtures, typecheck/build and zero known npm advisories verified. Chrome bootstrap startup passed. See PROGRESS.md and D-031. Firefox/backend rendering, production physics ownership, mobile and hardware performance remain pending in their scheduled features.

F002 evidence (2026-12-06; R032): core startup ports, engine adapter ownership, UI view and main composition are implemented and documented. Dependency direction manually reviewed without cycles. Strict typecheck, six tests, production build and Chrome main-page startup/reload passed; see PROGRESS.md, ARCHITECTURE.md and D-032. Later gameplay contracts remain in their scheduled features.

F065 evidence (2026-12-06; R002,R020,R026): 58 owner-supplied Polyfork GLBs categorized under public/models, original bytes and filenames retained, SHA-256 inventory and shipping attribution added. License evidence distinguishes 50 embedded declarations and eight provider-policy cases. This prepares R002/R020 without completing F004's runtime registration and enforcement. FILE_MAP.md indexes the bulk files through their manifest.

F003 evidence (2026-12-06; R024,R032,R060,R061): CI configuration and main-production-page browser checks implemented; typecheck, six existing tests, build and eight Firefox/Chrome browser checks passed. Automatic WebGL 2 fallback and forced WebGL 2 pixel readback verified. WebGPU unavailable on this host (Firefox API absent; Chrome adapter absent), recorded in P-003/PROGRESS.md. No separate playable world, hardware benchmark or hosted CI success is claimed. F005/F013 retain rendering lifecycle and performance acceptance.

F004 evidence (2026-12-06; R002,R020): schema-2 reviewed metadata, immutable stable-ID/URL lookup and main-page integration implemented for all 58 existing models. Build gate rejects unapproved/unregistered public assets, changed bytes and missing shipping evidence. Typecheck, 33 Node tests, build, standalone asset check and 14 Firefox/Chrome browser checks passed, including every shipped model hash/credit. R020's stable metadata/visual lookup boundary is prepared; actual material upgrades remain F040. Existing licensing evidence limitations remain P-001; approval is carried forward from D-033, not inferred from a license label.

F005 evidence (2026-12-07; R001,R003,R010,R060,R061): persistent original 3D main scene, provisional elevated perspective, basic Three.js lighting, frame scheduler, resize and clean session teardown implemented. Strict typecheck, 37 Node tests, build and 22 Firefox/Chrome production browser checks passed. Real context-loss restart and delayed initialization cancellation verified alongside repeated cleanup and forced fallback. WebGPU/hardware availability remains P-003; no GPU performance claim. R010 player control remains F008, camera tuning F009 and full island/lighting F014/F018.

F006 evidence (2026-12-07; R017,R056): Rapier adapter owns fixed/dynamic cuboid bodies, attached colliders and world disposal; core advances a provisional 60 Hz simulation independent of rendered FPS, bounding per-frame work while retaining time debt. Main-world marker/floor integration uses copied/interpolated poses and cleans physics on scene stop/cancellation/context loss. Strict typecheck, all 42 named Node tests, build and final 24 Firefox/Chrome browser checks passed. Node moving/contact fixtures and controlled main-world 30/60 FPS timestamps produce identical trajectories and 180 steps over three simulated seconds; teardown reports zero owned bodies/colliders. See D-037, ARCHITECTURE.md and PROGRESS.md for evidence and simulation-debt/hardware limitations. Forces/queries, vehicles, boats and interactive props remain in their scheduled features; no measured performance claim.

F007 evidence (2026-12-07; R027,R035): logical moveUp/moveDown/moveLeft/moveRight snapshots and a separately owned physical WASD keyboard adapter implemented in the main-world lifecycle. Pure actions contain no device events, frame timing or engine handles. Immutable polling, held-key/repeat/alias behavior, safe editing/shortcuts and focus/visibility/disposal resets verified. Strict typecheck, all 49 named Node tests, production build and 26 Firefox/Chrome browser checks passed; see D-038 and PROGRESS.md for evidence limits. This prepares R035 input; walking, camera orientation and driving remain F008/F009/F029. Mobile controls remain F064.

F008 evidence (2026-12-07; R006,R010,R035,R037): land walking now consumes logical actions in the main world at fixed steps, using camera-projected horizontal directions and normalized diagonal intent. Rotation-locked Rapier capsule, gravity, contact/CCD collision, static obstacle and visible land boundary walls implemented. Strict typecheck, 56 named Node tests, build and 26 Firefox/Chrome browser checks pass; controlled 30/60 FPS player poses/interpolation match, blocking and cleanup are verified. See D-039/PROGRESS.md for provisional speed, geometry, test tolerances and host limits. R006 swimming remains F042; R035 final north-up walking camera remains F009 and driving F029; R037 vehicles remain queued.

F009 evidence (2026-12-07; R035,R055): north-up walking perspective follows the interpolated main player while holding pitch/yaw constant; world north is -Z and east +X. Copied configuration provides provisional narrow 30° vertical FOV, 55° pitch and 50 m distance; tuning is validated and resize preserves FOV/orientation. Strict typecheck, 59 named Node tests, build and all 26 Firefox/Chrome browser checks passed, zero skipped. Projection tests verify screen north/east and centering across targets/aspects; controlled main-world 30/60 FPS camera/player trajectories match exactly. Existing collision, input and resource teardown checks remain passing. See D-040 and PROGRESS.md. Walking coverage is verified; driving orientation remains F029 and final artistic tuning remains adjustable. Hardware/WebGPU limits remain P-003.

F010 evidence (2026-12-07; R005,R048): dependency-free world definitions and session contexts implement stable namespace/revision/coordinate tile keys and half-open ground bounds with exact shared seams, negative-coordinate/zero normalization and representability validation. Main tracks the player's authoritative tile after each fixed step and invalidates context queries on teardown; restarting the same serialized definition preserves IDs. Future separate interior namespaces and root-owned transition/resource cleanup are documented in ARCHITECTURE.md/D-041. Strict typecheck, 65 named Node tests, build and all 28 Firefox/Chrome browser checks passed, zero skipped; controlled main-world seam crossings and tile/pose trajectories match exactly at 30/60 FPS. This establishes R005 addressing and R048 separation boundaries; tile loading/unloading remains F011/F021 and actual interior transitions/content remain F061/F062. Provisional foundation grid/seed are not final island or performance decisions.

F011 evidence (2026-12-07; R005,R042): foundation terrain now loads/activates/unloads through bounded per-context streaming, protected player/marker collision, view/prefetch/retention relevance, abortable detached preparation and stale-result disposal. Main revision 2 subdivides the same foundation into 10 m cells; initial visible/collision ground is ready before simulation. A blocked fixed step retains all elapsed debt. Typecheck, 72 named Node tests, build and final 30 Firefox/Chrome browser checks passed, zero skipped. Delayed-load fixtures verify no physics advance without collision, drained debt, seam contact, bounded work/resources, cancellation and ownership cleanup. Actual main-world four-leg travel produces 55 loads/20 unloads, 35–40 resident cells and peak 40 (cap 64) in both browsers; 30/60 FPS poses agree and teardown reaches zero owned resources. Final screenshots verify clean visual seams; one-millimeter visual overlap does not alter collider bounds. See D-042/PROGRESS.md. This verifies R005/R042 foundation streaming; full-world budgets, island content, vehicles/high-speed relevance and prop reconstruction remain F014/F021/F034 and later integrations.

F012 implementation (2026-12-07; R023): the F3/button panel presents delivered-frame, rendering, streaming and actor diagnostics. World collider and actor hitbox outlines are independently toggled and disposed without changing physics; see D-043.

F013 evidence (2026-12-07; R016,R023,R059,R061): opt-in manual and main-world route profiling reports frame-time percentiles, CPU system measurements, backend/renderer evidence and resolution in a local JSON file. Owner Firefox 160 integrated-GPU auto and forced-WebGL 2 reports were recorded at 1152×334 CSS pixels, DPR 1.2. Both selected WebGL 2; Firefox exposed no WebGPU API/adapter. Mean frame intervals were 16.803/16.856 ms, p95 18 ms, and p99 25/26 ms. The owner approved Firefox-only coverage for the current F013 baseline and deferred Chrome comparison (D-045/P-002); no Chrome or native WebGPU result is claimed, and exact performance budgets remain open (P-003). See PROGRESS.md.


F029 evidence (2026-12-08; R035,R044,R055): camera and minimap consume one interpolated fixed-step heading, smoothly following occupied-car facing and returning to north on foot. Preserve perspective tuning, cardinal walking controls and protected collision; request the rotated ground view before rendering. Projection, shortest angular wrap, minimap fit and 30/60 FPS parity pass. Strict typecheck, all 119 named Node checks, asset-gated build and 36 production checks per browser pass (Firefox 159.0 WebGL 2 and Chromium 156.0.8078.4 SwiftShader WebGL 2; Chromium completed across batches). Main-world entry/turning/seam/exit/restart and repeated streaming checks pass. See [PROGRESS.md](PROGRESS.md) and D-060 for local execution details and provisional reverse/smoothing tuning. No native WebGPU or new owner-hardware performance result is claimed.


F030 evidence (2026-12-08; R046): immutable resident damage drives visible wear, smoke and reduced forward/reverse propulsion until disabled, preserving brakes, coasting, collision and safe exit. Actual Rapier contacts damage both the controlled chassis and struck fixed parked cars; health survives seat changes and resets with a fresh resident instance. Original bounded instanced effects use separate shared resources and remain at Low quality. Strict typecheck, all 126 named Node checks, asset-gated build, all 38 Firefox production checks and seven targeted Chromium production checks pass. Fixtures verify actual parked trimesh contact identity, no damage from ordinary braking or sustained low-speed pressure, 30/60 FPS damage/motion parity, disabled propulsion and effect cleanup. Main-world crashes verify smoke, re-entry and restart. See [PROGRESS.md](PROGRESS.md) and D-061 for execution details and provisional tuning; native WebGPU and owner-hardware performance remain unverified.


F031 evidence (2026-12-08; R002,R041,R056): the already reviewed fishing boat is playable from the existing dock, with separate Rapier-backed stable floating, thrust/reverse thrust, rudder, drag, drift and long coast-down. Supported boarding and near-stopped parallel docking preserve walking rails and reject open-water exit. Camera/minimap follow the occupied hull; protected collision, finite water limits, nearby residency, distant eviction, fallback visuals and fresh return/restart are verified. Strict typecheck, all 131 named Node checks and asset-gated build pass. All 40 unique Firefox production checks and ten targeted Chromium production checks pass across completed runs/batches. Boat fixtures verify real island contacts and equal 30/60 FPS motion; browser routes verify actual boating, safe return, Low quality, resource cleanup and walking away/return. See [PROGRESS.md](PROGRESS.md) and D-062 for execution details and provisional tuning. Native WebGPU and owner-hardware performance remain unverified; no asset bytes or approvals changed.


F032 (R002,R049): seven reviewed lights, fences and bins now have immutable gameplay definitions with independently authored cuboids, physical attributes, activation thresholds and reset policy. Main startup validates the catalog. `npm run check` passed; all 134 named Node checks passed with test isolation disabled. Registry-specific production startup/restart passed in Firefox 159.0 and Chromium 156.0.8078.4; the Firefox main lifecycle regression also passed. Full browser regression suite was not rerun for this metadata-only feature. Native WebGPU/hardware performance remain unverified; the existing bundle warning remains P-011. No package or asset bytes changed. F033 (knockable lights, fences and bins) is next and requires owner approval. See D-063 and ARCHITECTURE.md for ownership and provisional tuning.


F033 evidence (2026-12-08; R049,R056): fixed-seed street-light, rail-fence and wheelie-bin placements are checked clear of terrain features and used in the main world. Real Rapier vehicle contacts activate all three catalog types above threshold and topple/move them; low-speed pressure stays inactive and 30/60 FPS results match. Approved GLBs fit their colliders and visible moving fallbacks remain at Low quality or when art fails. `npm run check`, 137 named Node checks and the asset-gated build passed; 12 focused production checks passed across Chromium 156.0.8078.4 SwiftShader WebGL 2 and Firefox 159.0 WebGL 2, covering driving, impact, fallback and teardown. See [PROGRESS.md](PROGRESS.md), D-064 and ARCHITECTURE.md. Thresholds and impulse transfer are provisional (P-008); distance reset/eviction is F034. Native WebGPU and owner-hardware performance remain unverified.

F034 evidence (R042,R050): the existing knockable props release owned physics and art only when their original and displaced poses are no longer relevant. Re-admission restores the same authored pose and fixed collider without a reset timer. See [PROGRESS.md](PROGRESS.md) for the island return route and verification.


F035/F036 evidence (R013,R039): stable directed lane edges follow the island through tile seams. Bounded nearby traffic follows them from actual Rapier poses, avoids occupied spawn points, and unloads collision and art when distant and offscreen. Intersection behavior remains F037. See [PROGRESS.md](PROGRESS.md) for verification.


F037 evidence (R013): real northeast traffic preserves the same waiting vehicle while its exit is blocked, lets a through vehicle clear, and completes two paved turns after the player clears the exit. Test coverage also exercises turn geometry, exclusive ownership, rear clearance and deterministic aging. See [PROGRESS.md](PROGRESS.md).

F038/F039 evidence (R002,R014,R051): local bounded residents navigate authored, supported concrete routes independently of art. Existing clips cover idle, walking and the owner-approved occasional jogging. Phone and bench remain candidates, not part of this pass. See [PROGRESS.md](PROGRESS.md) for executable checks.

F041 progress evidence (R003,R019,R061, D-071): one shared WebGPU shadow pass renders for the fixed sun; unlit terrain multiplies out only its baked direct-sun term through a per-vertex exposure attribute, and fitted 2048×1024 windows track visible ground with off-screen caster reach. Strict typecheck, 164 Node checks and the asset-gated build passed; two new lighting browser checks plus the rerun materials/ambient/profiling batches passed on SwiftShader WebGL 2 (host Chromium 156). Matched inspection captures show changed, only-darker pixels with equal camera, placement, lighting and superset collision, and quality tiers switch the pass off and back on. Provisional budget: mean no worse than 17.5 ms, p95 ≤ 18 ms, p99 ≤ 26 ms at High on the owner laptop versus `&shadows=original` (D-071); that measurement is pending, so F041 stays in progress. See [PROGRESS.md](PROGRESS.md).

F042 (R006,R037,R041, D-073): walking/swimming transitions, fixed-step flotation and normalized swim movement are integrated into the main island. Slow boat exits prefer supported docking, then require clear resident in-bounds water; swimmers can reboard the same hull. Quay/dock rails, car/boat shoreline containment, finite water limits and owned cleanup are retained. Verification is recorded in PROGRESS.md; F041/F067 remain in progress under the owner's explicit deferral.

F043 (R007,R018,R037,R040,R042, D-086): the original sport bike resumes the previously asset-deferred motorcycle scope. One appended main-island bay uses distinct fixed-step handling, an upright narrow Rapier proxy, cosmetic banking and a visible rider. Reuse shared occupancy, damage, safe exit/reentry, camera and tile ownership. Verification is recorded in PROGRESS.md; tuning remains provisional.

F068 (R013,R020,R045, D-087): selected existing boulevard junctions use registered traffic-light art, visible stop lines and fixed-step phases. AI admission requires green plus the existing exclusive reservation and clear exit. Committed traffic clears before conflicting release; unsignalized priority, the four-car cap and existing routes remain unchanged. Functional fallback and resource ownership apply at every quality tier. Verification is recorded in PROGRESS.md; F069 owns traffic density.

F055 (R053, D-090): registered owner-confirmed CC0 audio plays from existing gameplay events and local ambience, including continuous on-foot footsteps. Trusted-input activation, accessible mute/volume, bounded concurrency and scene teardown are covered by Node and Firefox/Chrome main-world checks with actual media playback. `bullet_impacts.wav` remains unused; rain, explosion and reload cues await corresponding gameplay. See PROGRESS.md for verification and P-013 for the remaining acoustic review limitation.

F041/F056 acceptance evidence (2026-12-13; R003,R016,R019,R045,R053,R059,R061, D-118): the owner closed both gates on target-device evidence — a 30 s Pixel 10a/Chrome native-WebGPU High capture with shadows (DPR 2.625, 923x411) covering city and coast, walking/running and stealing/driving at midday without rain held mean 16.65 ms, p95 16.7 ms, p99 16.8 ms, maximum 17.1 ms and no frame above 33.3 ms. R016 (60 FPS target) is met on the target device and R003/R019/R045 are accepted with the F041/F056 closure; R053 remains open only for the P-013 listening review. R061 native WebGPU is verified on the target device with sampled GPU pass timestamps; no fair same-hardware backend comparison is claimed, and the owner laptop remains WebGL 2 fallback only.
