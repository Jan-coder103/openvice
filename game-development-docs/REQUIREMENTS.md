# Requirements traceability

All rows are planned, not implemented. N01–N18 refer to the 18 original note lines in order; D refers to confirmed discussion decisions in DECISIONS.md. Coverage means represented in planning, not verified in code.

| ID | Source | Requirement | Planned coverage |
|---|---|---|---|
| R001 | N01–02 | GTA-inspired top-down fully 3D world | F005 |
| R002 | N03–04 | Mainly Polyfork assets; simpler models appropriate to camera distance | F004 |
| R003 | N05 | Use suitable Three.js lighting and graphics capabilities | F005, F018, F041 |
| R004 | N06 | Florida look: water, beaches, colors, boats, alligators | F014, F017, F047 |
| R005 | N07 | Tile-based load/unload for FPS | F010, F011, F021 |
| R006 | N08 | Walking and swimming | F008, F042 |
| R007 | N08 | Cars and motorcycles | F024, F043 |
| R008 | N08 | Boats, helicopters and planes | F024, F044, F045 |
| R009 | N08 | Taxi passenger mode | F046 |
| R010 | N09 | Engine basics and player control first | F005, F008 |
| R011 | N09,D005 | Empty stable road/building map before decorative greens; seeded generation allowed | F014, F016 |
| R012 | N09 | Procedural bushes/trees to reduce disk storage | F020 |
| R013 | N09 | Cars with independent traffic logic before NPCs | F035, F036, F037 |
| R014 | N09 | NPC walking, phone idle, jogging, sitting on benches | F038, F039 |
| R015 | N09,N12 | Detail later; story last | Phases 6–9 |
| R016 | N10 | 60 FPS target, stable 30 FPS acceptable | F013, F021, F056 |
| R017 | N11 | Physics largely independent of rendering FPS | F006 |
| R018 | N12 | Later vehicle entry animations, NPC reactions and random events | F048, F050 |
| R019 | N13 | Good visual quality despite simpler models | F018, F041 |
| R020 | N14 | Later texture/material upgrades on initial models | F004, F040 |
| R021 | N15 | Adaptive FPS safety net removes optional small details such as grass/trash | F022 |
| R022 | N15 | At high speeds defer small details; lazy loading when slow/stopped | F023 |
| R023 | N16 | F3 collision/hitboxes, FPS, triangles, optional profiler and extra metrics | F012, F013 |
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
| R035 | D007 | Fixed north-up walking camera and WASD; heading-follow driving camera | F007, F008, F009, F029 |
| R036 | D008 | Small Florida island with two bridges, main/side/connecting roads, shops, homes and marina | F014, F015, F016, F017 |
| R037 | D009 | Early land walking and cars; swimming and other transport deferred except boats | F008, F026, F042 |
| R038 | D012 | Persistent ordered feature queue with owner approval, tests and completion tracking | AGENTS.md, FEATURE_ROADMAP.md |
| R039 | D010 | Nearby parked cars first; later local traffic; distant actors despawn | F025, F036 |
| R040 | D013 | Mass, inertia, oversteer, understeer and surface-specific grip | F015, F027, F028 |
| R041 | D015 | Early boats with shared lifecycle and distinct drift/coasting/propulsion | F017, F024, F031 |
| R042 | D020 | Aggressive safe distance/offscreen unloading and reconstruction | F011, F034 |
| R043 | D011 | Fixed colorful morning/evening light; day/night later | F018, F049 |
| R044 | D017 | Small bottom-left minimap north-up walking and heading-up driving; health HUD later | F019, F029, F053 |
| R045 | D018,D020 | Rich ambient details and living city before missions; local litter streaming | F023, F056 |
| R046 | D014 | Visual damage, smoke, acceleration loss until disabled | F030 |
| R047 | D016 | Vacant vehicles first; later NPC removal and takeover | F026, F051 |
| R048 | D021 | Exterior first; interiors after missions with exterior unloading and separate contexts | F010, F061, F062 |
| R049 | D019 | Early data-driven knockable lights, fences, bins and extensible physics props | F032, F033 |
| R050 | D020 | Ordinary damaged props reset automatically after unloading or delay | F034 |
| R051 | D022 | Defer detailed NPC behavior decisions; preserve original activity ideas | F038, F039 |
| R052 | D009,D017 | Weapons and police later, not initial sandbox | F052, F053, F054 |
| R053 | D018 | Initially silent; audio later using owner-sourced assets | F055, F056 |
| R054 | D009,D018 | No initial economy or missions; add after living sandbox | F057, F058 |

When implementing a requirement, add linked task/commit and verification evidence. Do not delete requirements without owner approval; mark deferred or superseded with rationale. Original notes remain preserved separately.
