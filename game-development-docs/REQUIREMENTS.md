# Requirements traceability

Rows describe planned coverage; partial implementation evidence is recorded below. A feature contribution does not imply the complete requirement is satisfied. N01–N18 refer to the 18 original note lines in order; D refers to confirmed discussion decisions in DECISIONS.md. D-023–D-030 derive from [owner issue #1](https://github.com/Jan-coder103/openvice/issues/1). Coverage means represented in planning, not verified in code.

| ID | Source | Requirement | Planned coverage |
|---|---|---|---|
| R001 | N01–02 | GTA-inspired top-down fully 3D world | F005 |
| R002 | N03–04 | Mainly Polyfork assets; simpler models appropriate to camera distance | F004 |
| R003 | N05 | Use suitable Three.js lighting and graphics capabilities | F005, F018, F041, F078 |
| R004 | N06 | Florida look: water, beaches, colors, boats, alligators | F014, F017, F047 (first wildlife pass; distinct alligator deferred per D-077), F090 |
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
| R021 | N15 | Fixed graphics presets are selected in Settings and saved independently of progress; frame timing never changes the preset (D-143 supersedes N15’s automatic behavior) | F022 |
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
| R041 | D015 | Early boats with shared lifecycle and distinct drift/coasting/propulsion | F017, F024, F031, F042, F084 |
| R042 | D020 | Aggressive safe distance/offscreen unloading and reconstruction | F011, F034 |
| R043 | D011 | Warm low-angle dawn/dusk and readable moonlight in a four-phase eight-minute cycle, with subtle short midday shadows | F018, F049, F078, F089 |
| R044 | D017 | Player-centered camera-up minimap (top-left on touch), four-phase clock and mapped garage; full north-up map on M or minimap click; separate health footer | F019, F029, F053 |
| R045 | D018,D020 | Rich ambient details and living city before missions; local litter streaming | F023, F068, F069, F056, F090 |
| R046 | D014 | Visual damage, smoke, acceleration loss until disabled | F030 |
| R047 | D016 | Vacant vehicles first; later NPC removal and takeover | F026, F051 |
| R048 | D021 | Exterior and missions first in development; interiors use separate contexts and unload the exterior | F010, F061, F062, F071 |
| R049 | D019 | Early data-driven knockable lights, fences, bins and extensible physics props | F032, F033 |
| R050 | D020 | Ordinary damaged props reset automatically after unloading or delay | F034 |
| R051 | D022 | Defer detailed NPC behavior decisions; preserve original activity ideas | F038, F039 |
| R052 | D009,D017 | Weapons and police later, not initial sandbox | F052, F053, F054 |
| R053 | D018 | Initially silent; owner-sourced audio, procedural NPC engines (D-109), supplied player engines with legacy retained until listening approval (D-128) | F055, F056, F076, F095, F096 |
| R054 | D009,D018 | No initial economy or missions; add after living sandbox | F057, F058 |
| R055 | D023 | Elevated downward-angled perspective camera with narrow configurable FOV; preserve walking/driving orientation | F009, F029 |
| R056 | D024 | Official Rapier 3D JS/WASM bindings for bodies, collisions, forces and props; game-specific vehicle/boat handling above adapter; pin dependencies and check advisories | F001, F006, F027, F031, F033 |
| R057 | D025 | Dense Florida Keys island, approximately 800 m long; at least 20 houses, several shops, gas station, supermarket, marina, beaches and greenery; larger urban area deferred | F014, F016, F017, F020 |
| R058 | D026 | Designed roads/major landmarks; fixed-seed rule-based houses, gardens, vegetation and smaller decoration | F014, F016, F020, F023 |
| R059 | D027, superseded by D-118 | Target device is the owner phone/modern hardware; the old integrated-GPU laptop is best effort, not an acceptance gate; retain 60/30 FPS goals | F013, F021, F022, F056 |
| R060 | D028 | Firefox primary and Chrome officially targeted from start; Safari deferred until testing possible | F001, F003, F005, F063 |
| R061 | D029 | Three.js WebGPURenderer with automatic WebGL 2 fallback; prefer cross-backend TSL shaders; early forced fallback and backend performance comparisons | F001, F003, F005, F013, F040, F041 |
| R062 | D098 | Use earned cash for workshop repair and repainting; store and retrieve one vehicle at a recognizable open-bay garage with cross-restart persistence | F072, F074 |
| R063 | D098 | Brief tropical showers with rain audio, wet asphalt, modestly reduced asphalt grip and drying; local surface water and main-road gutter flow (D-139); no flooding | F073, F089 |
| R064 | D098,D102 | Local resume from a safe exterior location with durable progress and the stored garage vehicle; regenerate ambient actors. Pause menu provides resume, exit, settings, and confirmed progress reset; independent audio category levels persist (D-129) | F074, F096 |
| R065 | D098,D117 | Separate map editor and sandbox: water-first land mask, surface and height brushes, Bézier roads with generated traffic, placeable props, seeded lasso vegetation, and local/JSON persistence. Keep the original map and save | F075 |
| R066 | D-114 | Make the supermarket, café, snack stand and boulevard food truck feel inhabited. Bound nearby staff and customer routines; leave random events separate | F077 |
| R067 | D-122 | Living world before story: NPC daily routines, fixed ambient scenes, player reactions and fuller beach life, all bounded by streaming/residency | F079, F080, F081, F090 |
| R068 | D-122 | Places with purpose and a simple economy: fuel/refuelling, car dealership, harbor boat sales/rental and supermarket delivery jobs paid in earned cash | F082, F083, F084, F087 |
| R069 | D-122 | Coastal and air landmarks/activities: lighthouse, small airport on the existing runway and player fishing | F085, F086, F088 |
| R070 | D-122 | Atmosphere and coast polish: lightning/fog weather, cheaper realistic water and a proper promenade | F089, F091, F092 |
| R072 | D-127 | Ground reads textured instead of flat: procedural variation for grass, sand, dirt, asphalt and concrete at no asset cost, tier-scaled and shimmer-safe | F094 |
| R073 | D-130 | Tile size is measured, not guessed: an automatic 20/40/60 m comparison plus 20 m warm-cache control and 10/80 m extremes over one route with area-scaled budget reports frame percentiles, streaming cost, tile loads and residency | F097 |
| R071 | D-124 | Raised curbs and believable player-car handling: per-wheel grip, load transfer, drivetrain character and surface grip for the driven vehicle only, at no NPC cost | F093 |
| R074 | D-131 | Extend the east/northeast bridge into a second island roughly as long as the original and twice as wide; rural approach and prison near arrival, downtown at the far end. The prison has a walkable exterior yard and two open gates; interiors are separate. Preserve the opposite bridge, original island and free-roam continuity; expand before story and release | F098, F099, F100, F101 (parent brief) |
| R075 | D-133,D-134 | Plan a connected far-end downtown with a dense avenue-and-cross-street grid, drivable streets, legible walking links, a recognizable skyline, public spaces, two select shop interiors, public parking and bounded local activity. Preserve the existing world/save scope and verify dense-scene pacing on the target phone and fallback correctness before claiming acceptance | F102, F103, F104, F105, F106, F107, F108 |
| R076 | D-141 | Second world-filling pass before story/release: jet ski rental, buyable motel safehouse with night-skip bed, hospital death respawn, paid emergency callouts, golden palm collectibles and a weekly civic-square market, reusing rental/save/routine systems within existing caps | F115, F116, F117, F118, F119, F120 |
| R077 | D-142 | Third world-filling pass before story/release: industrial district, wind farm, quarry, coast guard base, village, courthouse/police headquarters, viewpoint hill and reservoir as original Florida landmark districts within existing streaming/caps | F121, F122, F123, F124, F125, F126, F127, F128 |
| R078 | D-144 | Improve static exterior shadows and indirect lighting with reusable baked data; retain local dynamic shadows and coherent actor lighting, the four time-of-day states and short transitions, and a working fallback for unbaked maps. Qualify visual quality, frame cost, load time and memory before expanding beyond the prototype | F129 |

R057 width remains unconfirmed at approximately 300 m; suggested 20–30 houses and 4–6 shops are not fixed counts. D-030 reconfirms R013 traffic-before-pedestrian sequencing and R043 initial lighting; no new feature or queue reordering is introduced. Existing F001/F003/F005/F006 establish dependencies before camera, world, handling and polish work; these requirements refine their existing scope.

When implementing a requirement, add linked task/commit and verification evidence. Do not delete requirements without owner approval; mark deferred or superseded with rationale. Original notes remain preserved separately.

## Verification index

Use the feature IDs above with [current progress](PROGRESS.md), [architecture](ARCHITECTURE.md) and [the historical requirement evidence](https://github.com/Jan-coder103/openvice/blob/57a77cdcdb96a08c5737a207d06563d63b93327b/game-development-docs/REQUIREMENTS.md) for individual build and browser runs.

- **Foundation F001–F013/F065:** pinned toolchain; reviewed assets; backend fallback; resource cleanup and context-loss recovery; fixed-step collision and pose parity; stable tile identity, bounded loading and opt-in diagnostics.
- **Movement and world F029–F043:** camera/minimap parity, damage without losing safe exit, clear boat and swim transfers, streamed props, collision-safe crossings, traffic/resident fallbacks and the first sport bike.
- **Traffic and sound F055/F068:** live signal timing and blocked exit checks; trusted audio unlock, bounded playback, mute/volume and cleanup. Later procedural voices replace sampled footsteps, police siren and collision cues (D-121). P-013 remains open for listening.

F041/F056 acceptance evidence (2026-12-13; R003,R016,R019,R045,R053,R059,R061, D-118): the owner closed both gates on target-device evidence — a 30 s Pixel 10a/Chrome native-WebGPU High capture with shadows (DPR 2.625, 923x411) covering city and coast, walking/running and stealing/driving at midday without rain held mean 16.65 ms, p95 16.7 ms, p99 16.8 ms, maximum 17.1 ms and no frame above 33.3 ms. R016 (60 FPS target) is met on the target device and R003/R019/R045 are accepted with the F041/F056 closure; R053 remains open only for the P-013 listening review. R061 native WebGPU is verified on the target device with sampled GPU pass timestamps; no fair same-hardware backend comparison is claimed, and the owner laptop remains WebGL 2 fallback only.
