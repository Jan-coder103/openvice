# Feature roadmap — v0.2

Single authoritative execution queue. F001/F002/F003/F004/F005/F006/F007/F008/F009/F010/F011/F012/F065 are verified; F013 is implemented but awaits the owner hardware baseline. See PROGRESS.md for actual evidence and limitations. IDs are permanent; new entries receive new IDs even if inserted earlier. Table order is execution order, not ID magnitude. Default dependency: preceding unfinished entry; explicit deviations require owner approval. Phases and task granularity are proposed, not a deadline or fixed feature count. Before starting, agent presents next feature, affected paths, dependencies and verification plan; wait for explicit approval. Use `[ ]` pending, `[~]` in progress, `[!]` blocked, `[x]` verified complete. Never erase completed rows; link evidence in PROGRESS.md or Git. Blocked work is logged and not silently skipped. Broad features may be split into linked child tasks. Preserve all requirements.

| Status | ID | Phase | Feature | Requirements | Acceptance check |
|---|---|---|---|---|---|
| [x] | F001 | 0 | Repository and dependency bootstrap | R027,R028,R032,R034,R056,R060,R061 | Validate and pin TypeScript/Three.js/Rapier package choices, compatibility and security advisories; local startup, typecheck and production build pass. |
| [x] | F002 | 0 | Module boundaries and conventions | R032 | Document ownership and typed contracts; check dependency direction. |
| [x] | F065 | 0 | Model folder organization | R002,R020,R026 | Owner-approved categories; all 58 GLBs moved unchanged; file inventory and shipping credits recorded. |
| [x] | F003 | 0 | CI and main-world smoke test | R024,R032,R060,R061 | Automated checks use main world; record Firefox/Chrome WebGPU availability and forced WebGL 2 fallback smoke results or blockers. |
| [x] | F004 | 0 | Asset registry and license inventory | R002,R020 | Register asset metadata and block unverified redistribution. |
| [x] | F005 | 1 | Main scene and render loop | R001,R003,R010,R060,R061 | Main world starts/tears down cleanly with WebGPURenderer automatic WebGL 2 fallback; test both backends in Firefox/Chrome and record compatibility blockers. |
| [x] | F006 | 1 | Fixed-step physics adapter | R017,R056 | Rapier adapter owns bodies/colliders and cleanup; equivalent motion at 30 and 60 rendered FPS. |
| [x] | F007 | 1 | Input action mapping | R027,R035 | Keyboard actions are independent of device and simulation. |
| [x] | F008 | 1 | Walking controller and collisions | R006,R010,R035,R037 | WASD moves on land; obstacles block motion. |
| [x] | F009 | 1 | Fixed walking camera | R035,R055 | Elevated downward perspective with narrow configurable FOV; north-up view remains fixed while walking. |
| [x] | F010 | 1 | World context and tile identity | R005,R048 | Stable IDs; future context separation documented. |
| [x] | F011 | 1 | Tile streaming lifecycle | R005,R042 | Tiles load/unload with bounded resources and safe collision. |
| [x] | F012 | 1 | F3 diagnostic overlay | R023 | FPS, triangles, draw calls, tile/actor counts and collision toggles work. |
| [!] | F013 | 1 | Opt-in profiling and benchmark route | R016,R023,R059,R061 | Opt-in profiler toggles work; early owner integrated-GPU laptop profile: record hardware, resolution, Firefox/Chrome backend availability, forced fallback comparisons and frame-time baseline; exact budgets remain open. |
| [ ] | F014 | 2 | Island layout and bridges | R004,R011,R033,R036,R057,R058 | Designed roads connect across tiles on approximately 800 m Florida Keys island; both bridge approaches safe; confirm width/coastline before final layout. |
| [ ] | F015 | 2 | Roads sidewalks and surface types | R036,R040 | Asphalt and dirt identified consistently across tiles. |
| [ ] | F016 | 2 | Buildings and recognizable landmarks | R011,R036,R057,R058 | Designed gas station, supermarket and marina recur; fixed-seed placement yields at least 20 residential houses and several small shops without overlaps. |
| [ ] | F017 | 2 | Water beaches and dock geometry | R004,R036,R041,R057 | Florida Keys coast, beaches and usable dock exist; walking-only boundary safe. |
| [ ] | F018 | 2 | Fixed warm directional lighting | R003,R019,R043 | Colorful low-angle lighting stable across reload. |
| [ ] | F019 | 2 | Bottom-left minimap | R044 | Position and north-up map agree with world coordinates. |
| [ ] | F020 | 3 | Seeded trees and bushes | R012,R033,R057,R058 | Fixed-seed gardens, palms, trees and bushes follow placement rules and reproduce across reloads. |
| [ ] | F021 | 3 | Instancing culling and resource cache | R005,R016,R059 | Repeated route shows bounded resource counts. |
| [ ] | F022 | 3 | Adaptive quality controller | R021,R059 | Under load optional quality drops and recovers without oscillation. |
| [ ] | F023 | 3 | Local ambient litter and lazy loading | R022,R045,R058 | Trash appears locally, defers at speed, unloads offscreen. |
| [ ] | F024 | 4 | Shared vehicle data and lifecycle | R007,R008,R041 | Vehicle strategies share occupancy and lifecycle contracts. |
| [ ] | F025 | 4 | Local parked car spawning | R039 | Cars spawn in valid nearby sites and unload safely. |
| [ ] | F026 | 4 | Vacant vehicle entry and exit | R037,R047 | Only empty vehicles enterable; safe exit positions. |
| [ ] | F027 | 4 | Semi-realistic car dynamics | R040,R056 | Accessible arcade handling over Rapier demonstrates mass/inertia, speed/braking understeer and throttle oversteer where appropriate. |
| [ ] | F028 | 4 | Surface-dependent traction | R040 | Dirt has measurably lower grip than asphalt. |
| [ ] | F029 | 4 | Driving camera and minimap | R035,R044,R055 | Heading-follow rotation while driving; north-up restored on foot. |
| [ ] | F030 | 4 | Vehicle damage state and smoke | R046 | Damage reduces acceleration and eventually disables driving. |
| [ ] | F031 | 4 | Boat physics and docking | R041,R056 | Boat can be accessed from dock, turns, drifts and coasts. |
| [ ] | F032 | 4 | Interactive prop registry | R049 | New model can be registered via data with collider and physical attributes. |
| [ ] | F033 | 4 | Knockable lights fences and bins | R049,R056 | Vehicle impacts activate suitable physics props. |
| [ ] | F034 | 4 | Transient prop reset and cleanup | R042,R050 | Offscreen unload and return restores ordinary props without pop-in. |
| [ ] | F035 | 5 | Traffic lane graph | R013 | Routes connect across tile boundaries. |
| [ ] | F036 | 5 | Local NPC vehicle traffic | R013,R039 | Traffic follows lanes and despawns beyond relevance. |
| [ ] | F037 | 5 | Traffic intersection behavior | R013 | Benchmark route avoids routine deadlocks. |
| [ ] | F038 | 5 | NPC navigation and population | R014,R051 | Pedestrians spawn locally and navigate sidewalks; owner confirms scope. |
| [ ] | F039 | 5 | Pedestrian activity variants | R014,R051 | Owner approves activity scope before implementation; retain phone/jog/bench candidates. |
| [ ] | F040 | 6 | Material and texture upgrades | R020,R061 | Models accept improved materials without gameplay changes. |
| [ ] | F041 | 6 | Lighting shadows and visual polish | R003,R019,R061 | Visual upgrade passes measured performance budget. |
| [ ] | F042 | 6 | Swimming locomotion | R006,R037 | Enter/exit water safely using new locomotion state. |
| [ ] | F043 | 6 | Motorcycle dynamics | R007 | Distinct controllable handling and safe transitions. |
| [ ] | F044 | 6 | Helicopter flight | R008 | Controlled flight and safe landing with streaming. |
| [ ] | F045 | 6 | Plane flight | R008 | Takeoff, flight, landing and streaming verified. |
| [ ] | F046 | 6 | Passenger taxi mode | R009 | Ride as passenger without taking driver controls. |
| [ ] | F047 | 6 | Alligators and wildlife | R004 | Owner-approved wildlife scope works in local simulation. |
| [ ] | F048 | 6 | Vehicle entry animations | R018 | Animations synchronize with occupancy state. |
| [ ] | F049 | 6 | Day night cycle | R043 | Lighting changes continuously without breaking visibility. |
| [ ] | F050 | 6 | NPC reactions and random events | R018 | Approved reactions/events occur locally and clean up. |
| [ ] | F051 | 7 | Occupied vehicle takeover | R047 | NPC removal and transfer of control work with valid states. |
| [ ] | F052 | 7 | Weapons and combat | R052 | Owner-approved combat scope works with collision and damage. |
| [ ] | F053 | 7 | Health HUD | R044,R052 | Health reflects combat state; no initial HUD regression. |
| [ ] | F054 | 7 | Police and wanted system | R052 | Owner-approved escalation and reset behavior works. |
| [ ] | F055 | 7 | Audio integration | R053 | Licensed owner-supplied sounds play and release resources. |
| [ ] | F056 | 7 | Sandbox performance and detail gate | R016,R029,R045,R053,R059 | Living world is playable without missions; agreed benchmarks pass. |
| [ ] | F057 | 8 | Economy and money rewards | R030,R054 | Reward transactions work; owner approves money uses. |
| [ ] | F058 | 8 | Reusable mission framework | R030,R054 | Data-driven mission lifecycle and cleanup verified. |
| [ ] | F059 | 8 | Repeatable theft delivery missions | R030 | Vehicle acquisition/delivery rewards correctly; free roam stays optional. |
| [ ] | F060 | 9 | Optional limited story | R031 | Story scope owner-approved; free roam independent. |
| [ ] | F061 | 9 | Interior world context transitions | R048 | Exterior unloads safely and restores stable world on exit. |
| [ ] | F062 | 9 | First enterable building interiors | R048 | Interior access works after missions; owner approves content. |
| [ ] | F063 | 10 | Desktop release and contributor readiness | R028,R032,R060 | License clearance, setup docs, tests and benchmark evidence complete. |
| [ ] | F064 | 10 | Mobile input and performance support | R027 | Touch controls and measured mobile target pass agreed checks. |

Issue #1 planning integration (D-023–D-030, R055–R061) refines existing features in place: F001/F003/F005/F006 establish selected backends and checks before dependent world, camera and handling work. Queue order and all pending statuses are preserved. No new feature is introduced; larger urban expansion remains deferred without a scheduled feature. This documentation update does not approve F001 implementation.

F001 verification (2026-12-06): clean install, typecheck, two dependency integration tests, production build, zero known npm advisories, and Chrome development/production bootstrap startup passed; see PROGRESS.md. This verifies package/bootstrap compatibility only, not GPU rendering. F002 was subsequently approved and verified; F003 now awaits separate owner approval.

F002 verification (2026-12-06; R032): typed startup ports and module ownership documented; imports reviewed with no cycles; typecheck, six tests, production build and Chrome main-page startup/reload passed. See PROGRESS.md and D-032. F003 is next.

F065 (owner-approved insertion, 2026-12-06): the owner explicitly requested organizing supplied models before continuing the feature queue, then checking Git ignore safety, crediting Polyfork, committing and pushing. Placed after F002 and before F003 because this file-only preparation depends on existing project conventions and supplied files, not CI or runtime loading. Scope: categories, inventory, license evidence and docs; no runtime registry, new gameplay or F004 completion. F003 remains the next implementation feature; F004 still owns runtime registry and automated redistribution enforcement.

F003 verification (2026-12-06; R024,R032,R060,R061): owner-approved CI workflow, production main-page browser suite and disposable backend probe. Typecheck, six dependency/startup tests, build and eight browser checks passed. Firefox 159.0 and branded Chrome 158.0.8127.107 passed automatic WebGL 2 fallback and forced WebGL 2 pixel readback. Firefox WebGPU API absent; Chrome API present but no adapter. These are recorded compatibility blockers, not WebGPU passes or GPU performance evidence; see PROGRESS.md/P-003. Hosted CI has not run. F004 is next and requires separate owner approval.

F004 verification (2026-12-06; R002,R020): owner directly approved implementation. Schema-2 metadata registry and main startup integration, hash-bound D-033 review records and public-file build gate implemented. `npm run check:assets` verified all 58 unchanged model hashes/credits; strict typecheck, 33 Node tests, production build and 14 Firefox/Chrome production-page checks passed. Negative coverage includes unapproved metadata, changed/missing bytes, missing credit/evidence, unregistered assets, symlinks and direct Vite build rejection before copying. Existing evidence distinctions remain P-001; no new model decoding, caching or rights determination. Phase 0 queue complete; F005 is next, requiring separate owner approval.

F005 verification (2026-12-07; R001,R003,R010,R060,R061): directly owner-approved main scene/render lifecycle implemented. Strict typecheck, 37 Node tests, production build with asset gate and 22 Firefox/Chrome production-page checks passed. Both browsers start and render the persistent scene through automatic WebGL 2 fallback and forced WebGL 2, resize, complete three stop/start cycles with zero tracked GPU bytes/no canvas after each stop, recover from actual context loss, and cancel delayed backend startup. Synthetic page lifecycle checks pass; screenshots inspected. WebGPU unavailable on this host, explicitly retained as P-003 rather than a pass. No physics/input/player/island system added. F006 is next, requiring separate owner approval.

F006 verification (2026-12-07; R017,R056): directly owner-approved. Provisional 60 Hz core clock, eight-step catch-up bound with retained debt, owned Rapier bodies/colliders/world cleanup and interpolated main marker/floor integration implemented (D-037). Strict typecheck, all 42 named Node tests, production build with asset gate and final 24 Firefox/Chrome production-page checks passed, zero skipped. Controlled 30/60 FPS main-world trajectories match exactly over 180 steps; repeated scene stops/context loss/stale startup release physics ownership. Floating-point step-boundary residue found in the initial browser run was corrected and the complete suite rerun. WebGPU unavailable on this host remains P-003; no hardware performance claim. F007 is next, requiring separate owner approval.

F007 verification (2026-12-07; R027,R035): directly owner-approved after local F006 commit `7714e09`, with no push. Typed device-independent movement actions, immutable non-consuming snapshots, default WASD/copyable code bindings and an owned keyboard adapter integrated into main scene sessions (D-038). Editing/shortcuts/composition/focus/visibility safeguards and disposal implemented. Strict typecheck, 49 named Node tests, production build with asset gate and 26 Firefox/Chrome production-page checks passed, zero skipped. Actual keyboard/textarea behavior, synthetic shortcut/blur events, neutral stop/restart and removed listener cancellation verified. Walking is not implemented here. F008 is next and requires separate owner approval.

F008 verification (2026-12-07; R006,R010,R035,R037): directly owner-approved after local F007 commit `57baf67`, without pushing. Fixed-step screen-aligned 4 m/s capsule walking, normalized diagonals/opposing cancellation, gravity and Rapier contacts/CCD integrated into the main scene with visible obstacle/boundaries (D-039). Initial KCC floor experiments were replaced by a rotation-locked dynamic body; final walking tests pass within recorded tolerances. Typecheck, 56 named Node tests, production build and all 26 Firefox/Chrome production-page checks passed, zero skipped. Identical current/interpolated 30/60 FPS walking poses, sustained obstacle blocking, thin-wall/land-boundary tests and repeated cleanup verified; screenshots inspected. Camera remains provisional; F009 is next and requires separate owner approval.

F009 verification (2026-12-07; R035,R055): directly owner-approved after completed F008. Configurable elevated north-up perspective follows the same interpolated position as the main player, with fixed yaw/pitch and exact cardinal walking basis (D-040). Defaults are provisional 30° vertical FOV, 55° downward pitch and 50 m distance; finite tuning is validated before GPU allocation. Strict typecheck, 59 named Node tests, production build with asset gate and all 26 Firefox/Chrome production-page checks passed, zero skipped. Real projection fixtures verify north/east and centered targets across positions/aspects; main-world checks verify fixed orientation, resize, exact 30/60 FPS camera/player trajectories and existing lifecycle cleanup. Screenshots inspected. WebGPU/hardware limits remain P-003; F010 is next and requires separate owner approval.

F010 verification (2026-12-07; R005,R048): directly owner-approved after local F009 commit `bb7d1c4`, without pushing. Added immutable versioned world definitions and per-session context validity, canonical namespace/revision/coordinate tile IDs, half-open grid bounds and finite/safe representability checks (D-041). Main player tile updates from authoritative fixed-step poses; stop/restart preserves definition identity while invalidating old queries. Future exterior/interior transition ownership is documented. Typecheck, 65 named Node tests, production build with asset gate and all 28 Firefox/Chrome production-page checks passed, zero skipped. Exact/immediately adjacent seams, shared bounds, immutable copies, independent contexts and serialized/restarted IDs verified. Real main-world east/west seam crossings and tile/pose trajectories match exactly at controlled 30/60 FPS; lifecycle, context-loss and cancelled-start cleanup pass. Screenshots inspected. Grid size/seed are provisional foundation metadata; no streaming, generation or interior implemented. F011 is next and requires separate owner approval.

F011 verification (2026-12-07; R005,R042): directly owner-approved after local F010 commit `0a02717`, without pushing. Bounded requested/loading/active/inactive/unload ownership, detached async preparation, budgeted transactional activation, stale cancellation and awaited cleanup integrated into the actual main world (D-042). Same foundation subdivided into 64 ten-meter cells under main revision 2; player/rotating-marker footprints remain protected independently of visibility, and missing collision backpressures fixed steps without consuming elapsed debt. Typecheck, 72 named Node tests, production build with asset gate and final 30 Firefox/Chrome production-page checks passed, zero skipped. Repeated main-world travel measured 35–40 resident cells, 55 loads/20 unloads and peak 40 against cap 64 in both browsers; terrain seams remain grounded and 30/60 FPS trajectories match. Final screenshots inspected after repairing Chrome subpixel cracks with shared overlapping visual planes; collider edges remain exact. Stop/context-loss/cancelled-start cleanup reaches zero tile instances, pending loads, bodies/colliders and tracked GPU bytes. Final full browser rerun took 6.4 minutes on this software-backed host; no hardware performance claim. Island/high-speed/vehicle relevance remains P-007/future features. F012 is next and requires separate owner approval.


F012 verification (2026-12-07; R023): the production main-scene browser test exercises F3, the fallback button, live metrics, independent world-collision/actor outlines, cleanup and restart. Passed with Chrome Headless Shell 159.0.8154.6 using WebGL 2 software rendering. Physical browser/OS F3 interception remains an owner check; the fallback does not depend on key delivery.

F013 implementation verification (2026-12-07; R016,R023,R059,R061): the same browser run exercised manual sampling, real-time automatic and forced-WebGL 2 benchmark routes, JSON downloads and foreground-loss cancellation. Both routes used software WebGL 2 on this host. Firefox could not allocate a usable graphics context; the five new tests skipped explicitly. F013 remains blocked only on acceptance evidence from the owner integrated-GPU laptop; no native WebGPU or hardware performance pass is asserted. See PROGRESS.md and P-002/P-003.
