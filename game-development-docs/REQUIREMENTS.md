# Requirements traceability

- Planned coverage only; feature contribution ≠ complete requirement satisfied; partial evidence below. Coverage = represented in planning, not verified in code.
- N01–N18 = 18 original note lines in order; D = confirmed discussion decisions DECISIONS.md; D-023–D-030 from [owner issue #1](https://github.com/Jan-coder103/openvice/issues/1).
- Implementing: add linked task/commit + verification evidence. Never delete requirements without owner approval; mark deferred/superseded + rationale. Original notes preserved separately.
- R057 width unconfirmed ~300 m; 20–30 houses / 4–6 shops not fixed counts. D-030 reconfirms R013 traffic-before-pedestrians + R043 initial lighting, no new feature/reorder. F001/F003/F005/F006 dependencies before camera/world/handling/polish; requirements refine existing scope.

| ID | Source | Requirement | Planned coverage |
|---|---|---|---|
| R001 | N01–02 | GTA-inspired top-down fully 3D world | F005 |
| R002 | N03–04,D177 | Mainly Polyfork assets; simpler models OK at camera distance; owner-approved original prefab exports | F004,F132 |
| R003 | N05 | Suitable Three.js lighting/graphics | F005, F018, F041, F078 |
| R004 | N06 | Florida look: water, beaches, colors, boats, alligators | F014, F017, F047 (first wildlife pass; distinct alligator deferred per D-077), F090 |
| R005 | N07 | Tile load/unload for FPS | F010, F011, F021 |
| R006 | N08 | Walking + swimming | F008, F042 |
| R007 | N08 | Cars + motorcycles | F024, F043 |
| R008 | N08 | Boats, helicopters, planes | F024, F044, F045 |
| R009 | N08 | Taxi passenger mode | F046 |
| R010 | N09 | Engine basics + player control first | F005, F008 |
| R011 | N09,D005 | Empty stable road/building map before greens; seeded generation allowed | F014, F016 |
| R012 | N09 | Procedural bushes/trees, less disk storage | F020 |
| R013 | N09 | Independent car traffic before NPCs; local directed junction choices, bounded admission and existing conflict gates (D-157); safe local bypass and collision rejoin (D-158) | F035, F036, F037, F068 |
| R014 | N09 | NPC walking, phone idle, jogging, bench sitting | F038, F039 |
| R015 | N09,N12 | Detail later; optional story late layer | F060; see D-098 for queue order |
| R016 | N10 | 60 FPS target, stable 30 acceptable | F013, F021, F056 |
| R017 | N11 | Physics largely render-FPS independent | F006 |
| R018 | N12 | Later entry animations, NPC reactions, separately scoped random events | F048, F050, F070 |
| R019 | N13 | Good visuals despite simpler models | F018, F041, F078 |
| R020 | N14,D177 | Later texture/material upgrades initial models; review hashes and shipping credits for original prefab exports | F004,F040,F068,F132 |
| R021 | N15 | Fixed graphics presets Settings-selected, saved independent progress; frame timing never switches preset (D-143 supersedes N15 auto) | F022 |
| R022 | N15 | High speed defer small detail; lazy load slow/stopped | F023 |
| R023 | N16 | F3 collision/hitboxes, FPS, triangles, optional camera calibration, chunk overview, directed traffic arrows, performance trace | F012, F013 |
| R024 | N17 | Develop main world; no endless test worlds | AGENTS.md, F003 |
| R025 | N18 | Phased plan, short progress log, unresolved problems log | Operational documents |
| R026 | N18 | File overview, four-word descriptions, efficient agent navigation | FILE_MAP.md |
| R027 | D001 | Desktop first, mobile later, web, TypeScript/Three.js | F001, F007, F064 |
| R028 | D002 | Single-player, no required server, public GitHub community | F001, F063 |
| R029 | D003 | Crime sandbox/driving/fun/destruction, free roam no missions | F056 |
| R030 | D003 | Repeatable vehicle theft/delivery missions, money rewards | F057, F058, F059 |
| R031 | D003 | Limited story, not story-driven | F060 |
| R032 | D004 | Modular stable architecture, monthly agent iterations, contributor extensibility | F001, F002, F003, F063 |
| R033 | D005 | Stable recognizable places, fixed seed allowed, performance priority | F014, F020 |
| R034 | D006 | English development/docs, German discussion | AGENTS.md, F001 |
| R035 | D007 | North-up walking camera default; arrow orbit + view-relative WASD, Shift sprint; heading-follow driving camera, device speed zoom, held close-up | F007, F008, F009, F029 |
| R036 | D008 | Small Florida island two bridges, main/side/connecting roads, shops, homes, marina | F014, F015, F016, F017 |
| R037 | D009 | Early land walking + cars; swimming/other transport deferred except boats | F008, F026, F042 |
| R038 | D012 | Persistent ordered feature queue, owner approval, tests, completion tracking | AGENTS.md, FEATURE_ROADMAP.md |
| R039 | D010 | Nearby parked cars first; local traffic later; distant actors despawn | F025, F036 |
| R040 | D013 | Accessible semi-realistic arcade handling: mass/inertia, throttle oversteer apt, speed/braking understeer, dirt less grip | F015, F027, F028 |
| R041 | D015 | Early boats shared lifecycle, distinct drift/coast/propulsion | F017, F024, F031, F042, F084 |
| R042 | D020 | Aggressive safe-distance/offscreen unloading + reconstruction | F011, F034 |
| R043 | D011 | Warm low dawn/dusk, readable moonlight, four-phase 8-minute cycle, subtle short midday shadows | F018, F049, F078, F089 |
| R044 | D017 | Player-centred camera-up minimap (top-left touch), four-phase clock, mapped garage; full north-up map M/minimap click; separate health footer | F019, F029, F053 |
| R045 | D018,D020 | Rich ambient/living city before missions; local litter streaming | F023, F068, F069, F056, F090 |
| R046 | D014 | Visual damage, smoke, acceleration loss until disabled | F030 |
| R047 | D016 | Vacant vehicles first; NPC removal/takeover later | F026, F051 |
| R048 | D021 | Exterior/missions first development; interiors separate contexts, exterior unloaded | F010, F061, F062, F071 |
| R049 | D019 | Early data-driven knockable lights/fences/bins, extensible physics props | F032, F033 |
| R050 | D020 | Ordinary damaged props auto-reset after unload/delay | F034 |
| R051 | D022 | Defer detailed NPC decisions; preserve original activity ideas | F038, F039 |
| R052 | D009,D017 | Weapons/police later, not initial sandbox | F052, F053, F054 |
| R053 | D018 | Initially silent; owner audio, procedural NPC engines (D-109), supplied player engines legacy retained until listening approval (D-128) | F055, F056, F076, F095, F096 |
| R054 | D009,D018 | No initial economy/missions; after living sandbox | F057, F058 |
| R055 | D023 | Elevated downward perspective, narrow configurable FOV; walking/driving orientation preserved | F009, F029 |
| R056 | D024 | Official Rapier 3D JS/WASM bodies/collisions/forces/props; game vehicle/boat handling above adapter; pin deps, check advisories | F001, F006, F027, F031, F033 |
| R057 | D025 | Dense Florida Keys island ~800 m; ≥20 houses, several shops, gas station, supermarket, marina, beaches, greenery; larger urban deferred | F014, F016, F017, F020 |
| R058 | D026 | Designed roads/landmarks; fixed-seed houses/gardens/vegetation/decoration | F014, F016, F020, F023 |
| R059 | D027, superseded by D-118 | Target owner phone/modern hardware; old integrated-GPU laptop best effort not gate; 60/30 FPS goals (D-118 superseded laptop target) | F013, F021, F022, F056 |
| R060 | D028 | Firefox primary + Chrome targeted start; Safari deferred until testable | F001, F003, F005, F063 |
| R061 | D029 | WebGPURenderer automatic WebGL 2 fallback; prefer cross-backend TSL; early forced fallback + backend comparisons | F001, F003, F005, F013, F040, F041 |
| R062 | D098 | Earned cash workshop repair/repaint; store/retrieve one vehicle recognizable open-bay garage, cross-restart persistence | F072, F074 |
| R063 | D098 | Brief tropical showers rain audio, wet asphalt, modest grip cut, drying; local surface water + main-road gutter flow (D-139); no flooding | F073, F089 |
| R064 | D098,D102 | Local resume safe exterior, durable progress + stored garage vehicle; ambient actors regenerate; pause resume/exit/settings/confirmed reset; independent audio categories persist (D-129) | F074, F096 |
| R065 | D098,D117,D175,D192 | Separate map editor/sandbox: water-first land mask, surface/height brushes, Bézier roads generated traffic (shared directed adjacency/choice D-157), placeable props, seeded lasso vegetation, local/JSON persistence; original map/save kept; v1 saved data retained and migrated/imported into v2; retired v1 UI/standalone sandbox (D-192) | F075, F132–F141 |
| R066 | D-114 | Supermarket/café/snack stand/food truck inhabited; bounded staff/customer routines; random events separate | F077 |
| R067 | D-122 | Living world before story: daily routines, fixed ambient scenes, player reactions, fuller beach; streaming/residency bounded | F079, F080, F081, F090 |
| R068 | D-122 | Purposeful places + simple economy: fuel, dealership, harbor boat sales/rental, supermarket delivery jobs, earned cash | F082, F083, F084, F087 |
| R069 | D-122 | Coastal/air landmarks: lighthouse, small airport existing runway, player fishing | F085, F086, F088 |
| R070 | D-122 | Atmosphere/coast polish: lightning/fog, cheaper realistic water, proper promenade | F089, F091, F092 |
| R071 | D-124 | Raised curbs + believable player-car handling: per-wheel grip/load transfer/drivetrain/surface grip driven vehicle only, no NPC cost | F093 |
| R072 | D-127,D-167 | Textured not flat ground: procedural grass/sand/dirt/asphalt/concrete variation, no downloaded asset, bounded generated mipmaps, tier-scaled, shimmer-safe | F094 |
| R073 | D-130 | Tile size measured: automatic 20/40/60 m + 20 m warm-cache control + 10/80 m extremes one route, area-scaled budget, frame percentiles/streaming/loads/residency reported | F097 |
| R074 | D-131 | East/northeast bridge → second island ~original length 2× wide; rural + prison arrival, downtown far end; prison walkable yard two open gates, interiors separate; opposite bridge/original island/free-roam preserved; expand before story/release | F098, F099, F100, F101 (parent brief) |
| R075 | D-133,D-134 | Connected far-end downtown dense avenue/cross-street grid, drivable streets, legible walking links, skyline, public spaces, two shop interiors, public parking, bounded activity; world/save scope preserved; dense pacing target phone + fallback verified before acceptance claim | F102, F103, F104, F105, F106, F107, F108 |
| R076 | D-141 | Second world-filling before story/release: jet ski rental, buyable motel safehouse night-skip bed, hospital death respawn, paid emergency callouts, golden palms, weekly civic-square market; reuse rental/save/routine systems existing caps | F115, F116, F117, F118, F119, F120 |
| R077 | D-142 | Third world-filling before story/release: industrial district, wind farm, quarry, coast guard base, village, courthouse/police HQ, viewpoint hill, reservoir; original Florida districts existing streaming/caps | F121, F122, F123, F124, F125, F126, F127, F128 |
| R078 | D-144 | Static exterior shadows/indirect light reusable baked data; local dynamic shadows + coherent actor lighting, four day states + short transitions, unbaked-map fallback; qualify visual/frame/load/memory before beyond-prototype expansion | F129 |
| R079 | D175,D177 | Creative standalone 3D editor, actual shared art and assets (all approved assets individually placeable), bottom categorized tools, free camera, no money/demand, laptop input first; reusable GLB prefabs with behavior/collision data, procedural geometry retained | F132,F133,F134,F137,F138,F140,F141 |
| R080 | D175 | Terrain raise/lower/smooth/level/slope and material painting; straight/curved/freehand/grid/upgrade road profiles including one-way, multi-lane, dirt, footpaths and bridges; independent snapping, auto furniture and manual overrides, safe grade-aware upgrades | F135,F136,F137 |
| R081 | D175 | Residential/commercial/industrial/office zones and densities, automatic deterministic frontage-fit growth without economic prerequisites, persistent generated buildings/manual placement, pinning and conflict preview | F138 |
| R082 | D175 | Multiple independent named 512/1024/2048 m cities, v1 migration + autosave and portable validated JSON, optional cars/no ambient pedestrians in editor, same-world build/play, later original-world copies, bounded tile/asset lifecycle; original gameplay/save safe | F133,F139,F140 |

| R083 | D190 | Existing road/junction geometry editable with control handles and connected roundabouts; previewed, confirmed safe generated frontage adjustment; manual/pinned protection and shared graph/collision/undo | F142 |
| R084 | D190 | Visibly distinct low/medium/high density zoning with reviewed native-size variants, deterministic compatible lot dressing, fitting access and ownership; no economy | F143 |
| R085 | D190 | Recognizable generated asset thumbnails, full searchable catalog, persistent favorites/recents and placed-model eyedropper; bounded loading without live catalog rendering | F144 |
| R086 | D190 | Object rectangle/multi-selection, atomic group transform/copy/delete and reusable validated named object templates across independent cities | F145 |

| R087 | D-203 | Main-menu Play list: original world + all saved maps (name/size/date/spawn status, invalid marked), title screen first, editor Save → menu → play without editor detour; shared WorldSource wiring (original behaviour-identical), day/night, weather/rain/fog, wet ground/puddles, lamp/vehicle light, base sound, swimming, health/death→spawn, wallet + own save per map, minimap/large map from document, pause, complete touch, benches | F147 |
| R088 | D-203 | Custom-map life: ambient pedestrians on foot lanes (density by zone/day phase/rain, junction turns), actor markers as fixed figures/animals, player-near traffic with more models/variants and animated signals, police/wanted/arrest on city lanes, weapons/combat, ambience sources from zones/placements, generic NPC reactions | F148 |
| R089 | D-203 | Complete custom-map vehicles: wheel physics with profiles, motorcycle/bicycle, operable boat/jet ski, helicopter with terrain-relative altitude, damage/explosion/wreck, fuel use, traffic-car takeover, wet grip | F149 |
| R090 | D-203 | Placeable POI roles in editor (hospital/shop/workshop/fuel station/marina/motel/bus stop), generated missions/jobs/deliveries/ambulance/fishing, generated interiors, refuel/repair, generic cutaway, window light on catalog buildings, functional markers/signs | F150 |

## Verification index

- Evidence: feature IDs above + [PROGRESS.md](PROGRESS.md), [ARCHITECTURE.md](ARCHITECTURE.md), [historical requirement evidence](https://github.com/Jan-coder103/openvice/blob/57a77cdcdb96a08c5737a207d06563d63b93327b/game-development-docs/REQUIREMENTS.md) individual build/browser runs.
- Foundation F001–F013/F065: pinned toolchain; reviewed assets; backend fallback; resource cleanup/context-loss recovery; fixed-step collision/pose parity; stable tile identity, bounded loading, opt-in diagnostics.
- Movement/world F029–F043: camera/minimap parity, damage + safe exit, boat/swim transfers, streamed props, collision-safe crossings, traffic/resident fallbacks, first sport bike.
- Traffic/sound F055/F068: signal timing, blocked-exit checks; trusted audio unlock, bounded playback, mute/volume, cleanup; later procedural voices replace sampled footsteps/siren/collision (D-121); P-013 listening open.
- F041/F056 acceptance 2026-12-13 (R003,R016,R019,R045,R053,R059,R061, D-118): owner closed both gates target-device evidence — 30 s Pixel 10a/Chrome native WebGPU High+shadows DPR 2.625 923x411 city+coast walk/run + steal/drive midday dry: mean 16.65 ms, p95 16.7, p99 16.8, max 17.1, none >33.3 ms. R016 met target device; R003/R019/R045 accepted with closure; R053 open only P-013 listening; R061 native WebGPU verified target device sampled GPU timestamps, no fair same-hardware backend comparison, owner laptop WebGL 2 fallback only.
