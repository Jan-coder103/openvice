# Technical architecture

Full early notes/test records: [pre-cleanup architecture](https://github.com/Jan-coder103/openvice/blob/57a77cdcdb96a08c5737a207d06563d63b93327b/game-development-docs/ARCHITECTURE.md).

## Constraints / direction
- TypeScript, Three.js, desktop web first, no required hosted server. Modularity, ownership, stable typed interfaces primary.
- No new dependency/version without recorded rationale + compatibility check.
- D-023–D-030: Rapier 3D (official Dimforge JS/WASM), Three `WebGPURenderer` + automatic WebGL 2 fallback.
- Three runtime pinned 0.188.0; declarations 0.187.0 until matching release. Rapier 0.21.0; F001 checks D-031/PROGRESS.md.
- Prefer TSL shaders both backends; backend ownership only `physics`/`rendering`.
- Designed roads/landmarks + fixed-seed rule-based houses/gardens/vegetation; first island ~800 m (300 m width unconfirmed); larger urban expansion deferred.

## Modules
- `core` lifecycle/clock/fixed-step/config/contracts; `rendering` scene/camera/lighting/materials/visibility/presets/GPU lifecycle; `world` tiles/generation/manifests/streaming/landmarks/overrides; `physics` collision/rigid bodies/fixed-step/interpolation/queries.
- `input` actions/keyboard/mouse/touch; `player` state/locomotion/interaction; `vehicles` shared interface + land/water/air; `traffic` lane graph/routing/spawn/tiers/behaviour; `npc` navigation/behaviour/tiers.
- `gameplay` missions/economy/destruction/consequences; `assets` registry/loading/cache/licensing; `debug` F3/diagnostics/profiling; `ui` HUD/menus.
- Gameplay state ≠ Three scene objects where practical; typed boundary contracts; no cycles/global mutable state/premature abstraction.
- Composition root wires; modules own cleanup; interfaces only for real separation/substitution.

## Streaming invariants
- Stable tile IDs, versioned seed; randomness tile ID + category, never load order.
- Separate terrain/roads/buildings, collision/navigation, vegetation, cosmetic props; cross-tile road/path/water connectivity.
- Load ahead direction/speed, buffer, unload behind hysteresis; essential geometry/collision before decoration.
- Frame work budget; workers only after profiling (now F011); dispose/ref-count GPU resources; landmarks stable under cosmetic change.
- Persist world changes separately only if approved (F074). Measured tiles: 40 m, 16 resident (D-137); authored placement raster 20 m.

## Rendering / performance invariants
- Target 60 FPS/16.67 ms; stable 30 FPS/33.33 ms acceptable; goals ≠ measurements.
- Top-down ≠ cheap: visible area/shadows/transparency/draw calls dominate. Instancing, culling, LOD, shared materials, mipmaps, reuse, fitted shadows.
- Material/texture upgrades independent gameplay; verify UVs/licenses.
- Quality player-set pause Settings; fixed detail/shadow/resolution presets, no rolling frame-time switches (D-143/F022).
- High speed defer small props, prefetch essential tiles, detail lazily slowing/stopping.
- Never cut gameplay collision/hazards/road visibility/nearby actors for FPS.
- Worst-case benchmarks, record device/browser/resolution; ordinary laptop/iGPU target, no dGPU, no CPU-render target. Firefox baseline F013.
- **Open:** exact target hardware/resolution, full-game budgets.
- Scene params terrain lighting/ground detail/wetness/window glow/water: TSL uniforms shared render group, no per-draw re-upload.
- Unchanged thereby matrices/per-face data/lighting math/shadow cadence. Software WebGL2 uniform counts ≠ GPU time/FPS evidence.

## Simulation / debug / testing invariants
- Fixed 60 Hz, render-independent, accumulator/bounded catch-up/interpolation (F006).
- Physics adapter owns Rapier bodies/colliders/forces/queries/cleanup; handling above it; no custom engine.
- Distance-tier NPC/traffic AI, nearby correctness kept; decoupling ≠ speedup; test 30 + 60 FPS.
- F3: FPS/frame times/triangles/draws/tiles/queue/actors/physics timings/tier/collision boxes/opt-in profiler; off default, disposable; fallback binding if browser F3 conflicts.
- Real main world development; deterministic spawns/benchmark routes/debug controls/small fixtures; no test-world proliferation.
- Test contracts/determinism/seams/cleanup/frame-rate independence. Proposed CI typecheck/lint/unit/build/browser smoke; baselines before features.
- Firefox primary + Chrome, WebGPU + forced WebGL2; record blockers, never claim unsupported pass; Safari deferred.

## v0.2 contracts (proposed unless implemented below)
- `world` immutable definitions vs runtime instances, stable IDs, context ownership; interiors via context transitions (F061/F062); bridge/water exits safe neighbours absent.
- Lifecycle requested→loading→active→inactive→unloaded; render/physics/AI relevance separate; frustum+distance, predictive prefetch, hysteresis; cancel stale loads; bounded shared-asset cache.
- Never unload player/occupied vehicle/required collision; protect mission entities; offscreen ≠ irrelevant if collision/visibility imminent.
- `player` extensible locomotion/input ownership. `vehicles` identity/seat/input/camera/health/lifecycle; land/water dynamics separate.
- Land mass/inertia/steering/slip/friction/traction; F093 player per-wheel model `vehicles/wheel-physics.ts` (friction ellipse, load transfer, Ackermann, drivetrain profiles, analytic curb `world/island.ts`), seeded Rapier velocity entry. #161 A1: shared `sampleWheelGround` one base query/contact; pad asphalt traction, only painted concrete drops curb. A2: closed 20 m X/Z point cells, packed ordered media indices + prefix offsets (union surface/pavement), exact point bounds/polygon and independent ties. Original X bands remain geometry/streaming/quarry ring + fallback outside index/budget. No point cache, combined surface/curb policy or per-query allocation in index.
- NPC/police/parked cheap policies; Rapier position/contacts. Water stable float/thrust/drag/lateral slip/coast; extra strategies reserved.
- Damage→visuals/smoke/power multiplier, clamp disabled; tuning data ≠ sim code.
- Camera/minimap shared orientation, north-up walk, heading-follow drive (F029); minimap map-data, no second render; elevated narrow-FOV perspective; final pitch/FOV/zoom/smoothing/reverse **open**.
- Smooth enter/exit; camera never changes walking controls.
- `props` registry asset/collider/mass/friction/threshold/interaction/reset/variants (F032); static/sleeping default; licensed models validated registration; transient damage discarded unload; deterministic, never respawn in view/on actor.
- `ambient` deterministic cosmetics, density budgets, speed-aware load/unload; cosmetic ≠ collidable; quality cuts never silently remove hazards.
- `traffic` parked sites/budgets, lane AI, offscreen spawn/despawn, no permanent distant sim, clearance + stable nearby IDs.
- `ui` minimap/health; audio/mission/combat/interior boundaries only when built, no empty frameworks.

## Verification
- Travel/return cleanup entity/physics/GPU, prop reset, no overlap/visible removal protected range.
- Handling asphalt/dirt 30/60 FPS, over/understeer, boat coast; entry/exit, camera/minimap, damage scaling/disabled.
- Frame percentiles/resource counts benchmark route; thresholds after baselines (**open**).

## F002 boundaries (R032)
- `src/main.ts` composition root only: mount/view/adapter injection/startup failure/diagnostics, no engine code.
- `core/index.ts` order/clock/lifecycle, no outbound deps: `StartupDependencies`, `DependencyVersions`, `initializeApplication`, F005 ports.
- `rendering/index.ts` Three/backend/scene, core pose types, `three/webgpu`: `checkRenderingDependency()`, `smokeRenderingBackend()`, F005 `createMainScene()`.
- `physics/index.ts` Rapier/world/body/collider, core pose types: `initializePhysicsDependency()`, `createPhysicsSimulation(stepSeconds)`.
- `world/index.ts` definitions/tiles/context/streaming, no outbound: `createWorldDefinition/Context/TileStreamer`.
- `player/index.ts` walking/body, core/input/physics types: `createWalkingController(physics,directions,stepSeconds,position)`.
- `input/index.ts` actions/keyboard, no outbound: `createActionState()`, `createKeyboardInput(window,document,bindings?)`.
- `ui/index.ts` status/state, core types: `StartupView`, `createStartupView(HTMLElement)`, F003 `showBackendSmokeResult(string,boolean)`.
- Graph `main→assets,core,rendering,physics,input,player,world,ui`; `ui,physics,rendering→core`; assets/world/core no outbound; acyclic incl. type-only.
- Review all imports incl. dynamic on boundary change; automated enforcement **not implemented**.
- Rendering check sync, physics init async injected; rendering first, readonly versions, original error rejects.
- Core no DOM/Three/Rapier; view borrows element, no engine state; test package imports may use engines directly, app callers entry points only.
- Conventions explicit types, `import type` data-only, named exports, relative imports, cross-module via `index.ts`, private until caller.
- Adapters depend core contracts; core never adapters/browser/engine; rendering/physics never each other/root; UI never init engines; new edges need architecture update + cycle review.
- Versions strings not handles; ports when needed; no prebuilt frameworks; gameplay data/ports not engine internals.
- Creator owns cleanup unless transfer documented: F005 render session, F003 disposable probe, F006 physics world, UI listeners unbind, rendering canvas, fixtures own resources.
- Erasable TS only; Node ≥22.12 `--experimental-strip-types` tests, `tsc --noEmit`, Vite build; `.ts` test imports, extensionless app; runtime cross-imports may need loader before Node tests.
- Contracts additive approved scope; DECISIONS.md consequential changes; `npm run check` + startup check boundary changes; no new framework.

## Models F065 (R002,R020,R026)
- `public/models/` buildings/characters/vegetation/vehicles land-water-air/props street-garden-beach-marina-small/wildlife; filenames unchanged; Vite `/models/` + production copy.
- F047 wildlife crab/crocodile only. `manifest.json` F065 inventory→F004 schema-2 registry; `ATTRIBUTION.txt` ships; `asset-licenses/README.md` evidence/limits.
- `src/assets/` registry/URL lookup; rendering decode/cache; physics collision.

## F003 smoke/CI (R024,R032,R060,R061)
- Disposable probe `smoke=auto|webgl2`, plain backend/counter/pixel evidence, canvas never DOM.
- Three failed-init renderer disposal safeguard: dispose backend directly, preserve error.
- Playwright production preview Firefox/Chrome, forced/auto backend, red pixel, missing GPU; neither backend skip capability evidence; software ≠ native GPU evidence.

## F004 assets gate (R002,R020)
- F141 / D-179: canonical catalog GLB IDs own fixed exterior art; `catalog-tile-art.ts` demand-decodes reviewed static triangle lists into existing tile clip/finish/upper/rain-cover stream. Byte-bounded 8 MiB immutable cache per preparation context, no full-world load; worker and main fallback prepare before activation. Box fixtures borrow GLB parts, authored solids remain independent; wind components use hub transforms, market assets prepared before lease, beach variants only when feature enabled. No duplicate replaced render geometry, variable facade/site geometry stays parametric; [inventory](EDITOR_ASSET_INVENTORY.md).
- Immutable schema-2 registry: categorized GLB paths, unique ID/path, integrity/source/credit/hash approval; unknown ID throws; main checks pre-startup; stable IDs, no gameplay filenames.
- Build `scripts/check-assets.mjs` pre-copy + `npm run check:assets`: registry validation, reject unregistered/symlinks, size/hash/credits/evidence exact.
- Validates evidence not legal permission: D-035/P-001.

## F005 scene/lifecycle (R001,R003,R010,R060,R061)
- `startFrameLoop` one callback, stop/failure invalidates; `createSessionLifecycle` serializes/coalesces/disposes stale/recovers factory failure.
- Main pagehide/pageshow/HMR; stop cancels frames pre-release; context loss restartable.
- `createMainScene` owns canvas/resize/camera/lights/renderer, plain data/awaited disposal, no handles; tracked bytes ≠ driver memory.
- F091/F094 terrain pass both islands; 4 shore/beach values/vertex split profiles, no extra targets/normals/textures/geometry; finish off custom/interiors; baseline `inspect=1&time=day&coast=original`.
- D-140 soil strips authored footprints, same polygon/sidewalk/entrance clipping, collision/classification unchanged, grass tufts terrain batch; compare `foundations=original`.
- `backend=webgl2`/`inspect=1`/`smoke` remain; evidence resize/stop-start/context-loss/cancel; real bfcache unproven synthetic.

## F006 physics step (R017,R056)
- 60 Hz, first timestamp origin, ≤8 steps/frame, debt kept, alpha ≤1 behind; false step (collision unavailable) debt kept/no advance/no dropped catch-up.
- Rapier behind local tokens; copied poses; stale/foreign reject; permanent fixed no previous pose (D-113), temporary chassis/props yes.
- `getStepCount()` clock-only; removal clears collider; disposal idempotent zero diagnostics.
- Falling cube removed playable D-121; fall/settle/interpolation tests; browser parity/teardown.

## F007 input (R027,R035) / F008 walking (R006,R010,R035,R037) / F009 camera (R035,R055)
- F007 readonly actions/bindings; polling consumes/advances nothing; multi-key hold; unbound/modified/editable/IME browser-owned; blur/pagehide/hidden/focus/composition reset, repeats no resurrect, keyup releases; teardown unbind; touch same contract F064.
- F008 normalized movement renderer camera ground basis; Rapier capsule locked rotation/CCD/vertical velocity/zero friction; checks direction/wall/gravity/footing/30-60 equality; swim extends F042; authored collision main.
- F009 north −Z/east +X, interpolated follow, 30° FOV/55° pitch/50 m, resize aspect only; F029 heading/orbit, D-119 speed lens/hold zoom tracking unchanged; real-math parity.

## F010 context/tiles (R005,R048)
- Frozen definition id/revision/seed/cell; half-open bounds, key `worldId@revision:x,z`; negatives floor, max edge next cell, unsafe reject; order/identity independent.
- Contract change ⇒ revision. Exterior 20 m raster, interiors own namespace.
- D-112 1,024-slot metadata cache full-coordinate verify; disposal clears/invalidates queries not borrowed resources; no handle carry contexts; player tile inspection.

## F061/F062 transfer/rooms (R048)
- Playthrough state ≠ active lifecycle. Doors walking/near/unobstructed/support/capsule; jobs/wanted block; map/wheel input ownership.
- Fade teardown/startup; serialized lifecycle + token, stale start never replaces; failure rebuild previous, never two worlds.
- Exterior full unload; room own namespace/controller/physics/loop/keyboard/HUD, boxes visuals+solids; no retained exterior objects.
- Exit regenerate IDs, load return terrain, floor/capsule check; dynamic actors rebuilt unsaved; money/completion/health/theft/audio settings kept, outdoor clock paused.
- Explicit stop/restart resets progress.

## F075 editor/sandbox (R065)
- F132 (D-176) — catalog over reviewed registry; stable procedural IDs switch to model sources only for matching reviewed hashes and categories. Role-specific support/collision; source bounds and metadata independent of render/physics handles. Static art partitioned at authored emitter boundaries; export tooling shares source and stays outside startup. [Inventory](EDITOR_ASSET_INVENTORY.md).
- V2 downstream design (D-175/F133–F140): [Map Editor 2.0](MAP_EDITOR_V2.md) defines common engine-free city data, asset/prefab metadata, shared chunk compiler/render+collision, dirty revisions, directed road graph, deterministic parcels and separate editor traffic/play lifetime. F140 original-source adapter snapshots canonical v2 terrain/roads, GLB transforms, variable facade parameters and bounded encoded site detail/collision, with explicit coordinate origin and fidelity limits. No direct original-world write; map copies independent. Existing v1 contract below remains current until acceptance.
- F136 (D-183): profile catalogue, deterministic road planning/validation + transactional exact polyline splits, optional deck height and fixture suppression IDs; joined legacy view, collision/render road ribbons and junctions, directed motor/foot lanes and shared signal control, deterministic GLB furniture. Road corridor tile membership/dirty keys cover old and new segments. Bounded preview and road-art reuse, F139 integrates v2 runtime.
- F135 (D-182): local stroke scratch tiles indexed by tile and shared vertex ownership, spatially resampled dabs, protected support bounds, bounded preview, atomic history commit; no canonical state mutation while dragging. Changed chunks plus seam neighbours compile shared render/collision terrain and visible shore faces. Explicit water mask, migrated v1 compatibility, full v2 play F139.
- F139 (D-186): engine-free bounded traffic over F136 lane graph (legal turns, shared signal control, gap/reservation, affected-lane regeneration, immediate disposal, no walkers); play snapshot lifetime reuses compiled chunk/road collision, catalog art, main walking/driving/input with bounded tile/object/vehicle residency and separate test-player state; editor stage/camera/history restored on return, original save untouched.
- F138 (D-185): engine-free frontage lots against sampled road corridors, stable parcel/zone/building references, native catalog footprint/density/access metadata; dry-cell and slope validation, local AABB candidate selection + shared oriented placement checks, deterministic seeded static placement. Persistent vacancy, pin/manual ownership and explicit destructive preview; no economic simulation. Brush/marquee/side fill one bounded delta, dirty polygon extents include intersected chunks. Ground lookup cached per transaction; saved overlay batched editor-only, staggered render growth, no model preloading or gameplay actors. F139 uses the canonical placements and road access; native device acceptance open.
- F134 (D-181): independent city-mode lifetime; F133 sparse compiled chunks adapted directly to shared terrain colors/finishes/collider, explicit water depth (not inferred from signed height). Bounded detailed chunks + coarse visual-only overview; demand-loaded approved GLB instances borrow ref-counted source art, zero placeholder meshes in editor; pending/error state explicit. Editor-only camera/ray picking, pointer ownership, transaction history and serialized autosave. Frozen daylight with no simulation; F075 test path retained only for representable migrated islands.
- Versioned draft land/material grid/heights/knots/props/lasso/seed/spawn; only land/water brush mask; validate/bound pre-allocation.
- JSON known fields only, reject unsupported/oversized; bounded undo/redo editor-local; separate storage key.
- Shared Bézier ribbons/lanes editor+sandbox; invalid support/grade roads excluded; endpoint snap; crossings split connected graph.
- Shore/vegetation colliders/vehicle support custom-local; terrain+Rapier same triangles; seeded lasso reproducible import.
- Custom traffic shares the directed connection index and seeded choice with F037; its existing capped collision-checked preview paths, no original signal/taxi topology.
- Title modes lazy load after original stop; Escape test→draft/title-custom→menu; secondary resources released; original island/save/missions unchanged.

## F070 events (R018,R042,R045) / F081 reactions (R018,R051,R067) / F080 sites (R018,R045,R067)
- F070 exterior scheduler one pending/live roadside event; projected view+height margin, clearance recheck tile ready; low-priority one-cell hint, never displace protected/visible work.
- Adapters own chassis/driver/lamp disposable; interior/restart/teardown release/drop/never save; blocked/view-change cancel; traffic unchanged.
- D-116 scheduler supermarket oranges/pier catch, timeline first approach, ≤1 hint; orange context action no economy; café tile-streamed nearby guests only, rain shelter/return; encounter/breakdown/shelter mutually exclusive.
- F081 close moving vehicle avoidance pose/speech; witness local set skip hit/recovering, nearest phone; throttled; F050 owns movement/recovery; no voice/call sim.
- F080 authored coords/fixtures/poses exterior; ready scene ≤3 rigs; enter/retain hysteresis; no tiles/blocking/save/event slot.

## F079 routines (R014,R045,R051,R067) / F077 retail (R045,R048,R066)
- F079 phase admission targets/preferences not eviction; caps 6/system, driver reserve, occupied taxi protected; dawn/dusk homeside/boulevard bias.
- Retail visit finishes route pre-gap; staff stay; room paused phase. Night ≤3 parked secondary bays hidden/unoccupied/ready, one warming hint, visible persist dawn; solid scenery not enterable; IDs unchanged.
- F077 authored segments + service/browse/seat holds; elapsed seconds only; outside ≤2 frontages buffer/readiness, inside entered only; identity across thresholds; inactive freeze; clerk+1 customer max; non-blocking presentation.
- Rig serving/sitting/cup shared; stand/truck static bodies/box art tile lifecycle, pads off lanes; failed truck fallback/hull; no pathfinding/event/shadow/quality/step/save change.

## F071/F072 rooms/garage (R048,R062)
- Door metadata index; authored override or deterministic generated room plot; no other-building cache; F061 one-world transition; aisle/exit free, furnishings scaled.
- Garage no interior needed; playthrough wallet + one stored-car record; stopped vehicle only; safe exit before body/art removal.
- Spot suppressed garage-owned incl. checkout; retrieval terrain/spawn clearance single resident; repaint private geometry copy, shared buffers/glass/tyres; no handle/disk in slot (F074 save separate).

## F011 streaming lifecycle (R005,R042)
- Streamer bounded residency; main wanted/retained/collision-protected, protection first; pending never mutates adapters; activation art+collision rollback partial; obsolete abort, late dispose; evict retained+unwanted+unprotected only.
- 40 m/16 cap D-137, one load/activate/unload update; request camera ground +2 m, retain +4 m space permitting.
- Priority player/occupied/police collision, whole actor footprints; no fit defer/retire lower actors, never truncate protected collision.
- Fixed props collider footprint, knocked +movement margin, police waypoint prefetch only; missing collision defers physics debt kept. F014 clipping, F041 casters.
- Stop cancel/abort/await/dispose pre-adapter-free; diagnostics counts/waits ≠ FPS/pop-in proof; fixtures foreign/failure/delay/seam/travel/teardown.
- Mesh ordered tile clipping, reject wholly-outside face, no copy wholly-inside, collider rounding/order kept, same result art+collision.
- Worker CPU prep original island, transfer buffers, ≤8 MiB/96 entries page cache, no engine handles; startup ready count requested tiles pre-input; idle one-ahead no reserve/activate; demand ≤ in-flight wait, cancelled never install.
- Editor same worker terrain/lanes/plants, draft cache discard edits, identity exact draft; worker fail local fallback; benchmarks sync, `tile-prep=sync` reference.
- `chunk-prepare` end-to-end wait; `chunk-mesh-*` sync phases.

## Diagnostics F012/F013 (+D-106,D-108,F056,D-146)
- Main composes overlay/profiler existing loop; overlay listener/controls; rendering disposable wireframes, no physics/streaming/clock mutation; visible metrics/plain counters only.
- Profiler opt-in, same controller/protected steps keyboard, no second world/synthetic timestamps; real intervals/per-system CPU, submission ≠ GPU; bounded, viewport change invalidates; requested/selected backend/adapter separate.
- Resolution comparison Downtown/daylight/High/shadows/no save-traffic-residents; 100/75/75/100 warm-up+6 s trace+GPU settle; buffer scale only, 75%/axis −44% pixels; JSON canvas/FPS/intervals/GPU/CPU; focus/resize/F3 invalidates; ≠ acceptance/preset.
- Driving companion scene recreated/run, preview car eastbound Downtown 17 m/s, 480 steps, normal physics/camera/streaming; checkpoints/tiles/activations/waits; off-lane/abort/mismatch incomplete; traffic/residents off.
- Upscaling mirrored 10: 100, plain75, FSR75, plain50, FSR50, reverse; FSR low-res multisampled + r187 FSR1, canvas/HUD native, controls direct; JSON scene/canvas, sparse world/post GPU, missing pass combined unavailable, sums exclude shadows/presentation; no WebGPU two-scale, no silent substitute.
- NPC stress Civic Square/High/daylight/shadows, groups 10/20/50/10 readiness+3 s warm-up; cadence/animation CPU/geometry/GPU; AI/collision/traffic/save off; baseline drift, density unchanged.
- Vehicle stress five runway lanes, groups ten same six-model mix full traffic handles post-readiness; camera long-axis then fixed; proportions/transform CPU; no AI/wheel/collision/driver.
- Driving export 60-step partitions; slowest GPU-main/longest animation separate, callback gaps/CPU/events; capture-only main draw/triangle groups mutually exclusive, nested shadow/output excluded, main-counter match frames; no material GPU timing/filter/extra pass; WebGL2 whole-render timer if supported.
- D-106 lens/SVG chunk snapshot/bounded trace; lens camera rendering+relevance, tile budget caps; overview cached map/bounds/metadata, no scene resources/admission.
- D-172 final accepted camera bounds shared across ambient/signal/fixed-ambient selection. Pose/quaternion, projection and clamped ground plane keyed cache; scalar four-corner extrema with scratch vector, independent returned sample; distinct zoom candidates and post-follow shadow view on actual change. Wear payloads only integrity <.98, unchanged local scars need no upload/sphere fit; group movement and dynamic smoke remain. Track feed appends narrow live actor records into caller-owned reused arrays, never retains borrowed feed/wheel list.
- Trace frame intervals↔CPU/model/tile events; GPU labelled valid timestamps, else gate/adapter/feature diagnostics; `queueDoneMs` queue backlog vs vsync remainder; normal play no record, F013 route/JSON independent.
- Test modes launcher Pause/title/Developer on-demand; catalog all startup keys/registry destinations; same-page URL only, startup owns parse/persist/compat; quick start replaces test flags keeps params, preview prerequisites.
- D-108 `material-build` captured frames pinned Three hook synchronous builder, restore post-submit; outcome/CPU/frame/pass/asset/material/cache/mesh; capture-only history, backend header, overlaps submission ≠ pipeline/GPU query.
- Material prep r188 `compileAsync` real camera/lighting; scene-owned detached palm/lamp/rat templates, serial data-arrival and existing proxies; lamps one GLB. D-170: initial loaded visible scene on ordinary exterior startup; High WebGPU SSR enabled → prepare direct + exact beauty MRT/attachment formats on owned 1×1 target, restore previous renderer target/MRT synchronously before await; no new visible render passes, no full-island preload. Legacy direct-only comparison.
- D-171 automatic GLB preparation: all five loader families submit actual processed sources to one serial scene-owned queue; weak source identity distinguishes same filenames with different materials/layouts, detached one-instance vegetation/scenery templates borrow existing cached parts; prop cache per model, wildlife cache per model+clip, independent clones/poses. Existing tile collision, model admission and fallback lifecycle unchanged. No world-wide preload; earlier targeted variants via `material-preparation=variants`. Building geometry/finish CPU `building-prepare`, install separate from async `material-prepare`.
- Teardown stop pending/await active pre-dispose; isolated comparator paths unchanged; `material-prepare` elapsed yields ≠ synchronous CPU/GPU timings. Later assets, other tiers, caster and runtime-specific variants may still build; native load/memory/frame cost open.
- F056 resident five opaque meshes consolidate pre-clone/culling; material/bones/inverse binds/spaces agree, clips bones only; indexed concat no simplification, unsupported original; template geometry, clone skeleton/mixer/bounds/hand-transfer bones.
- D-146 source geometry player only; NPC Level2/3 merged skins same mesh/skeleton swap distance camera target out 22 m/in <18 m; posed bounds registration, bind boxes cached, rig/clips same.
- Missing level other reduced→capsule, never player; stress pins level exports triangles v2.
- Off-camera skin rejection r187 pipeline hook; per-joint bind boxes once/source, animated union rig/camera pass; nonnegative normalized weights inside union; morph/displacement/unsupported/detached original.
- Sun/other views original culling, rain reflection bypass, no sim suspension; `?actor-visibility=original`.

## F014 island/bridges
- Immutable section layout clip land/shoulder/median/markings/roads/beach/decks exact 20 m cells; root local grid camera/actors, typed buffers render/physics; Rapier indexed fixed, opposite contacts shore/deck boundaries.
- Water visual no collider; tile scenic mesh/optional collider, activation rollback, release tile, scene shared vertex-color material.
- Bridge graybox decks solid edges/protected landings; markings visual not lane/traffic; review camera one mesh omits subpixel, residency independent; normal streamed only.
- Inspection bridges/harbor same scene; harbor coast cut no floor, land/quay shared shoreline; NE roads uncut guide avoid inlet.
- Shape-preserving boulevard/varied local profiles, ribbon cross streets/courts, same clipper, x-band nearby prep; harbor/coast/collision/approaches/grid unchanged; navigation/surface outside.

### F098/F099 second island (D-131) / F100 prison (D-132)
- Causeway 160 m x400→560, east wall/cap removed; second profile 800 m widening 598 m, datum meet; shared clipping/shore barriers/finite bounds/revision6; original coords/IDs/saves, expanded map/overview, minimap player.
- Country roads×2/junctions×3/fields/houses×8 existing pavement/lanes/interiors/collision; rural vegetation lower density; then 20 m/64/six-car unchanged, D-137 supersedes streaming 40 m/16; prison/downtown reserved.
- F100 Heron Key Correctional beyond north road, drive/frontage/open gates/yard; fences×2/towers×5/buildings×4/court/tables/gym terrain-baked, solid footprints/save clearance, pavement layers.
- No lanes/revision change; P landmark, inspection overview/spawn; no guards/interior/activities/missions.

### Downtown F101 brief (D-133), F102 grid, F103 Deco (D-135), F104 square/park (D-136), F108 routines
- F102 boulevard 5×4/20 blocks, transverse×6/flanking×4, clipped asphalt/sidewalks/curb cuts, lane turns/reservations, junctions×3/F068 heads×12; walk IDs/revision/caps/budgets unchanged; lots/corridor reserved.
- F103–F107 tile/asset lifecycle, F105 interiors only; F106 support/level/checkpoint proof required pre-ship; F108 local admission/lighting/trace, phone vs WebGL2 separate; plan no revision/cap/streaming change.
- F103 skyline-2/3/4 only; Marlin arcade/podium/setbacks×4/spire/lit windows; pastel façades×6, street taller×4/rear lower×2, forecourts curb unchanged.
- Clipping/elevated shells arcade clear; save reject foreground/columns; tall upper volumes×5 tile-owned cutaway camera-player segment only; podium/collision/save unchanged; no lights/textures/deps/interiors.
- F104 civic-and-retail-3/south-frontage-3 col3; plaza/paths pavement layers surface/curb/SQ/finish; entrance curb drops, zebra park crossing.
- Fountain/pergolas/planters/hedges/trees/bollards clipped solids physics+save; bench/sign models, lamps×6 F078 pool, fountain/park walks resident cap; no lane/signal/revision/budget/pass/event/sport.
- F108 F079 envelope; midday dining traffic, dusk plaza/diner pedestrians, side approaches dusk-only, linger no slots; diner customer/clock shorter gap/booth.
- Routes finish phase change, visible persist shrinking target; no types/lanes/meshes/lighting/limits.
- Acceptance Pixel 10a normal exterior fixed tier/camera/dry/light, warm-up 30 s boulevard Marlin drive + SQ-park-WP walk, F3 record closed, p95/p99/>33.3 ms, previous build repeat; software tests ≠ hardware/30 FPS.

## F015 surfaces / F016 exteriors / F017 coast / F018 lighting / F019 minimap (R044)
- F015 asphalt/dirt/concrete batched geometry, `surfaceAt` residency-independent, paint ≠ material; quay/sidewalk continuous height/coast same.
- F016 fixed landmark lots/seed neighbourhood reject shore/beach/road/sidewalk/occupied; art/solids shared authored once clipped essential; porches/canopy open walls block; no interior/navigation.
- F017 shelves/damp sand shoreline; dock tile mesh/support, rails replace barrier entrance only, water non-walkable; D-137 streaming, 20 m placement.
- F018 fixed low SW sun vertex-color orientation shade once, shared material/draws, actor same; deterministic, shadows/time separate F041/F049.
- F019 static authored image/footprints no renderer/resident sample, +X right/−Z up, interpolated marker only, teardown remove, vehicle F029.

## F020 vegetation (R002,R012,R033,R057,R058) / F021 batches (R005,R016,R059) / F066 fitted models (+D-111)
- F020 seed garden/grass immutable geometry, footprints/single-tile load-order independent; cosmetic activation, terrain/collision no download wait; registry palm/shrubs×2 templates rendering-owned, unload instances, shutdown abort/dispose; F021 instancing.
- F021 placement/lighting/collision kept; static parts once/scene three IDs, palm same-material combine transforms/attributes; tile `InstancedMesh`/variant-primitive union culling fewer submits; no residency/physics change.
- Evict instance/render objects not shared; stop abort/clear/dispose; cache three IDs no missing retry; inspection batches/primitives/matrix bytes allocated ≠ driver; repeat cleanup ≠ FPS.
- F066 world IDs/fit ranch/shop/pumps/dock; fallback spans switchable, colliders cosmetic-independent; porch/canopy/rails authored; deck ≤source plane rails off paths.
- Instance referenced intersecting cells, unload last ref, GPU attrs independent shared; stop abort/release/cache; broken→original, unverified ramp skip; no package/body/traffic/animation; `scenery=original`.
- D-111 opaque shells/deck runs batch compatible part+20 m cell stable key not ownership; refs/transforms/fallback/colliders kept, affected batch refresh, union cull; collision/moving/optional existing; `scenery-batches=original`, F3 main/shadow draws.

## F022 presets (R021,R059;D-143) / F023 litter (R002,R022,R045,R058)
- F022 Settings only control, High default valid preference, persists sessions/interiors/custom separate progress; cadence/visibility no tier change; inspection separate storage, URL preset wins, benchmark/overview ignore prefs, F3 reports.
- Balanced/Low no optional/shadow; Low buffer 75% axes viewport/projection/UI same; core/collision all tiers; change may setup resume.
- F023 deterministic bottle/cup shore/developed exclude solids/vegetation, bounded camera/player admission, enter/retain hysteresis, speed postpones new/reclaims out; Balanced/Low omit; two-model cache instance free/stop release; no terrain/path/collider.

## Vehicles F024 (R007,R008,R041) F025 (R002,R039) F026 (R037,R047) F027 (R040,R056) F028 (R040)
- F024 definition medium/model/dimensions/seats; plain pose/occupants no engine objects; unknown/double reject, release occupied refuse, disposal clear; protect occupied pre-entry, F025 static unoccupied.
- F025 deterministic pull-offs clear lanes/walk/lots/plants/scenery, bay one cell; tile pavement/car/collider/state, art swap ready; Low keeps collidable; distant release; no traffic/physics step.
- F026 car collider separate terrain same tile/fallback; E reachable empty driver; seated no capsule/input, tile protected; exit dry resident support/capsule sides/ends else reject; fresh walker no impulse; no movement yet.
- F027 planar dynamic chassis entry, 60 Hz resolved velocity/yaw→command; mass accel/steer, speed/brake authority, slip, brake-before-reverse, Rapier contact/CCD; interpolated art, source bay occupied/nearby.
- Exit freeze chassis, far evict/respawn bay; then north camera, no suspension/traffic/damage; player now F093.
- F028 centre surface/step incl. bays, longitudinal/lateral scales, dirt<asphalt grass/sand/wood provisional, Rapier barriers; actual-point tests; contact patches/playtest tuning **future**.

## F029 camera/minimap (R035,R044,R055)
- Rendering heading controller public entry, main post-fixed-step; chassis facing incl. reverse/north foot; smoothing 6/s shortest arc, clock interpolation, settle 1 µrad, session reset; walking cardinal during return.
- Plain target/yaw pre-streaming, pitch/FOV/distance fixed, protected collision steps, rotated bounds pre-draw, one streaming update/frame; shared yaw/position, no handles.
- Minimap cached SVG 132 m clipped avatar-centred, image/markers rotate dot fixed, full map unrotated; arrows persistent orbit offset, walk/swim camera axes vehicle controls same; time badge rendered phase.

## F030 damage (R046;D-061)
- Instance immutable damage `getDamage/applyImpact`, snapshot; bounded monotonic integrity/smoke/disabled/power, seat no reset, release lifetime, post-release reject, no handles.
- Physics `getDrivingImpact` non-consuming net planar Δv/contact tokens latest step; post-command pre-Rapier vs resolved; gravity vertical friction/damping zero; pressure/braking ≠ crash, once all faces.
- Main max estimate, transfer fixed parked incl. driven mass ratio; power multiplier default1 propulsion/rear slip, brake/momentum/steer/collision disabled kept; hint disabled, exit/residency authoritative.
- Render <98% marks×3/smoke puffs×6/car shared resources interpolated no loop, model/fallback all tiers, evict/teardown once, shared untouched; `start=parking&car=parked:8`, invalid van.

## F031 boat (R002,R041,R056;D-062)
- `world/boating` boat dimensions/keel/berth/boarding/water limits; `vehicles/boating` pure thrust/reverse speed power/drag/rudder/lateral decay.
- Rapier position/contact/CCD/yaw locked height/roll/pitch no buoyancy solver; shore/deck authoritative.
- Main actors/seat/hulls/handles/water walls×4, moored fixed; admit/retain 60/80 m berth, occupied persists; pre-step 5.2 m hull+motion streaming gate.
- Standalone art handle no origin pin, evict body/instance cache scene, shutdown actor pre-physics/graphics.
- `addVehicle(SceneryPlacement,size)` disposable handle registry layer, shell until success/failure transform; instance release independent cache, disposal handles; no physics→rendering.
- E aligned boarding only; dock exit ≤1.1 m/~10°/≤0.45 m/s/≤0.15 rad/s/ready/capsule; rails closed transfer point only, unsafe occupancy kept.
- F029 heading/cardinal restore; `start=boat`; tuning/perimeter D-062/P-008; swim/waves/damage/animation outside (F042 swim).

## Props F032 (R002,R049) F033 (R049,R056) F034 (R042,R050)
- F032 `props/index.ts` immutable seven lights/fences/bins validated registry pre-startup; cuboid centre/extents≠model, mass/friction/restitution/impulse/interaction/fixed/reset; invalid reject frozen copies; execution F033/F034.
- F033 sites×3 beyond parked:4 light/fence/bin clear collision/plans; admit ≤60 m ≤3 session/protected post-impact, eviction F034, 9 m terrain fall extent missing backpressure.
- Physics tokens/queries fixed registry data; contact-force dynamic chassis only impulse force×dt; qualify dynamic CCD/gravity momentum above CoM topple, non-vehicle never; cap 6 m/s/mass provisional, Rapier after, no teleport, queues world release.
- Render fallback+GLB fitting/proxy poles no arms/fence solid, full quaternion Low kept, abort cleanup; main admission/adapters/evidence, `start=props&car=parked:4`.
- F034 admit ≤60 m/view+20 m; evict home+rigid+interpolated >76 m outside view+26 m; live-pose terrain protect, release body/visual/handle pre-streaming.
- Readmit authored pose; overlap player/vehicle/prop defer until home leaves padded view; no timer/save/assets/threshold change.

## Traffic F035/F036 (R013,R039) F037 junctions (R013) F068 signals (R013,R020,R045;D-087)
- Lane centrelines island profiles split grid axes/seam vertices/crossing index geometry not priority; through boulevard/local, connectors mapped unrouted initially.
- ≤10 vehicles post-F069 independent parked/seat; offscreen preselect spatial index ≤2 warm neighbourhoods budget, ground/clearance/ready admission; Rapier cursor 60 Hz headway vehicles/walker no teleport.
- Chassis collision retained, distant/off-view release; shared caches instance disposal; `start=traffic`, inspections/benchmark workloads kept.
- F037 corridor conflict zones merge insufficient stopping; D-157: directed choice graphs (authored junction positions / custom endpoints), seeded once per decision, straight + paved left/right connections + turnaround. Local curves use same source/destination samples; rebase distance only after clearance, retain physics body. Shared conflict IDs, signal reservation/clear exit, fixed bus/taxi/inspection paths. D-158: ordinary car/van reactions after five seconds of a direct player blockade: clear asphalt footprint, limited reverse and pass/rejoin; displaced cars query indexed nearby base-lane entries, dry/support/shape checks, no teleport. No detour through gates, queues, water or solid objects; retry/wait when unavailable. Taxi, bus and fixed scripted routines unchanged. Custom sandbox shares local passing planner, kinematic movement still collision-checked; cannot be ram-displaced.
- D-159 F3 Traffic arrows: actual cached lane/turn graph, custom endpoint links from shared chooser; single unlit mesh built on demand and released on disable/scene teardown. Cyan lanes, amber turns, pink turnarounds; no actor-specific routes or reservations.
- One passage/zone through priority bounded age anti-starvation, queue head only, exit room admission, withdraw pre-entry, owner rear-clear/session; braking/collision separate; `start=junction` staged verification.
- F068 pure module heads×8 x≈218/301, gates stop lines/opposite connectors, verge reject pavement/sidewalk/buildings; no road/lane/grid/cap/collider change, bars 2.9 m ahead centre.
- Clocks side 8/amber2/all-red≥1/main12/amber2/all-red≥1 s; green request only clear-exit/head mandatory, predicate+commit margin injected.
- Commit centre 3.4 m pre-entry pre-nose; amber/red withdraw uncommitted preserve owner; green waits owner; unsignalized priority/2 m.
- Taxi/takeover/release kept teardown reservations; ordinary on benchmark/inspection off, `start=signals`/`signals=1`, median walker cars×3 65 m no world, fixed clock/backpressure, heads near/ready no tiles/timing change.
- Render layer/cache `traffic-light-5e5ae6`, model/fallback/lamps×3/top/stop lines; lens dark private template GLB unchanged, no lights/shadows, all tiers, evict/stop release, plain port/snapshot; decorative no knockdown/offense.
- Downtown F102 heads×12 reuse controller.

## Residents F038/F039 (R002,R014,R051) F050 (R018,R051;D-080) F051 takeover (R047,R018;D-081)
- Sidewalk profiles split asphalt/gaps arc samples seams; patrol concrete run reverse/wait traffic/unloaded; spatial index offscreen ready ≤6 ≤1/run, distance/offscreen release; yield walker/vehicle/traffic/prop, initially non-rigid.
- Renderer resident once/scene cloned skinned shared Idle/Walk/Run sim root, capsule fallback; jog/pause blocked/turn, no phone/bench; `start=pedestrians&backend=webgl2`, workloads stable.
- F050 solid kinematic capsule/ready, Rapier contact shorten prone/recovery; supported land/clearance, body tiles protected; sweep/collision/visual separate same pose; vehicle footprint+sidewalk trigger, separate lane/receding none; concrete routes.
- F051 traffic owns chassis/visual/reservations checked handoff; main seat/landing, traffic revalidate reach/motion/taxi detach same body/visual release control.
- Player session handles/driving/exit, distant offscreen unoccupied release/stop; driver cabin→landing F050 fall/run capsule anchored no sweep; taxi stop/passenger, parked ownership unchanged.

## F041 shadows (R003,R019,R061;D-071) / F094 ground
- 22° SW sun one pass/light/node/map; ortho visible ground texel lattice 2048×1024/3.5 cm widen no clip whole-texel snap; depth casters 26 m sunward off-screen; `castShadow`, caster tiles nearest budget 16/40 m.
- Terrain unlit vertex color, `sunFacing` F018+water; TSL `outputNode` remove baked direct×visibility only, averted no double-dark.
- Output hook mandatory: shadow pass borrows caster `colorNode` alpha, lookup there self-samples map.
- Lit actors/scenery shared node world lookup lift no normal bias; High only Balanced/Low compile out, `shadows=original`; owner laptop vs D-071 **open/in progress**.
- F094 same hook `rendering/ground.ts` beside F091 water: value noise two scales finish-id tint grass/sand/dirt/asphalt/concrete day/night, grain distance fade, High both/Balanced large/Low flat, no asset/pass.
- #162/D-167 default B (A/C comparison retained): two code-generated RGBA8 world-space maps, 240/48.3 m periods, 256²/512², repeat + mips; bounded 1.25 MiB CPU payload (about 1.67 MiB GPU incl. mips), per-scene GPU disposal. Single terrain material, local sidewalk joints, authored 1.15 m coast/palette and Low wet darkening preserved; no new render pass. B selected after matched native dry runs; explicit A/C inspection available.

## F042 swimming (R006,R037,R041;D-073)
- Controller walk/swim predicates/readiness main; cardinal 2 m/s no sprint centre y0.35, gravity off bounded vertical, capsule/interpolation kept.
- Shore 0.8 m natural/ready/at-grade/clear/sweep; new walker pre-release swimmer; unavailable stop pre-dry never below.
- Quay/dock/bridge barriers kept; coast vehicle-only meshes membership4 exclude character2, queries same; activation rollback both, unload/diagnostics combined; revision6 seed/20 m; water walls×4 session disposal world.
- Boat dock exit preferred else side/end water footprint bounds/ready/capsule; reject >0.45 m/s/>0.15 rad/s occupancy kept; freeze hull swimmer, reboard near-stop; release berth+hull+visibility swimmer-near preserve.
- Same camera/minimap/cache/owners, prone art flag upright collider, no handles.

## F047 wildlife (R002,R004;D-077,D-126)
- Patrols×2 dry above waterline, ≤1 crab/1 crocodile resident-gated offscreen evict, no collider/tile request.
- Lazy GLB/species required Walk Sideways/Walk, Idle crossfade; crab hold/resume pause; cloned rigs release, failed decorative omit, session cache free; benchmark/inspection unchanged, `start=wildlife`.

## F049 day/night (R043;D-079) F078 night (D-120) (+D-112)
- Render clock presets×4 120 s, final2 s palette/direction ease, 118 s hold sample, 480 s wrap; directional moon, hemisphere/background sample; no light/renderer/sky/collision/sim clock; inspection pin/start.
- NightFactor sample night-only transitions `rendering/night-lights.ts`; unlit terrain, capped real lights standard actors High spots5/brake4/lamp4 Balanced3/2/2 Low0; headlight shadow only, additive glow decals.
- Lit windows finish deterministic pane ~60% bypass grade; street knockdown `world/street-lights.ts` dense boulevard/sparse local prop-streamed, knocked dark.
- Surface facing/below-grade once, palette/finish kept; shared TSL sun/vertex direct×shadow/pixel output, markings grade, models lights; no rebake/upload/recompile time; benchmark historical F018/F041 bake/cadence.
- High shadow map phases padded window retain, refresh direction/window/residency/quality immediate, else ≤32 ms moving/async; casters direction/26 m/cap, Balanced/Low no lookup; iGPU effect **unverified**.
- D-112 F3 shadow submission classes interval-only/invalidation/observed-no-request; interval bound audit candidates moving may change; cadence/fit/visibility/quality same.

## Combat/health/police F052 (R052;D-082) F053 (R044,R052;D-083) F054 (R052;D-084)
- F052 Q wheel/pointer independent vehicle/map; pointer camera ground yaw pistol foot movement screen; fixed one click stance spread physics first segment; right-hold narrow/slow; scenery impulse only people/cars no shot damage.
- Snowball gravity arc fixed collision/burst no body; capped trace/snow/impact pools; benchmark/overview omit.
- F053 plain HP max/current independent walker/seat; root bounded vehicle contact foot/driven Δv cooldown, vehicle damage separate; meter under minimap click map/dialog native, teardown remove fresh full; zero ownership unchanged slice.
- F054 reports accepted transfers/first-hit/actual chassis fall contact, never press/attempt/near-miss/prompt; plain identities/hits, witnesses pre-driver.
- Response cruiser+officer lazy paved route index off-camera approaches leased collision resident rig cap/badge; cruiser pavement officer dry detours; frozen/last-observed navigation no hidden query; query exclusions self-block.
- Cone fans≤2 packed no lights/shadows; evict/stop release; benchmark/overview/inspections off `police=1` opt-in.

## F043 motorcycle (R007,R018,R037,R040,R042;D-086)
- `parked:11` full-scale single-seat north road east harbor, sites/catalog unchanged; root policy definition ID Rapier velocity/yaw accel/drag/brake/slow reverse/steer/traction lateral limit.
- Surface/damage/health/camera/exit/origin protection authoritative; 260 kg rider proxy provisional, no suspension/balance.
- Visual lean port/riding gait bank velocity/yaw art only, upright narrow CCD; model −Z→+Z decode; rig knee/arm/torso overlay no loop/assets; capsule/shell fallback; existing cleanup, `start=motorcycle`.

## Audio F055 (R053;D-090) F076 (R053;D-109) F095 (R020,R053;D-128) F096 (R053,R064;D-129)
- F055 scene session gesture gate lazy clips bounded voices mute/volume/pause/dispose stop sources/listeners/WebAudio; ambience coast/town/night/rain, doors/startup/weapon media; no physics/rendering state, benchmark omit.
- Footsteps gait Walk .05/.55×1.08 Run .105/.605 surface; siren distance/pan cutoff30 m; crash/prop synth material/intensity; WAV×3/playback-rate removed D-121, reload/explosion/multi-impact reserve.
- F076 procedural voices same session unlock/mute/pause/dispose; gearbox `audio/engine-model.ts` speed/pedal gear/rpm/load/shift/pop hysteresis/cooldown/kickdown/brake downshift/limiter/wobble zero alloc.
- Voice `audio/engine-voice.ts` firing rpm/cylinders detuned partials noise/formants/load waveshape/jitter anti-keyboard; load gain/cutoff/noise/drive; player startup idle exit/disable 30 Hz smooth.
- Traffic feed ≤3 nearest45 m simplified voices 10 Hz root distance/speed stateless rpm; pops sport-bike/pickup; no contracts/benchmark session.
- F095 gearbox/NPC remain, Rally mixer `sample-engine.ts` existing context/master; files×16 unlock+first use decode once reuse; vehicle RPM loops×10 turbo/whine bounded shifts/blow-off/pop.
- Profile idle/redline→1500–7200 sample rpm reverse signed, craft load map no shifts; hull/wind separate legacy craft osc/starter off, tires/horns/NPC same.
- Exit/switch stop/disconnect, disposal abort/invalidate/buffers/context, master mute/pause; failure `audio.engineError` no silent fallback; legacy mode comparison listening **open**, gameplay samples.
- D-128 provider permission/hashes ≠ CC0 catalog; one set all vehicles, no boat/rotor timbre/device claim.
- F096 `audio/settings.ts` master + footsteps/engines/siren/shots 0–1 immutable menu/mixer/storage; invalid category default1 old mix kept; Settings sliders×4 root persist/apply/reload/context, inspection retain, progress keys same.
- Buses footsteps/engines/siren→master lazy; engines sample/legacy/traffic/craft/startup, contacts footsteps, wail siren, gunShot×shots; rest master; mute/pause authoritative, no unlock, disposal disconnect, defaults neutral; legacy deletion separate.

## Jobs F057/F058 (R030,R054;D-093,D-094) F059 (R030,R054;D-095) F087 (R009,R045,R068;D-123)
- Cash whole-dollar credited IDs bounded notice fixed clock; delivery authored copies reward port one offer/objective cancel same offer, finish wallet credit completion; scene owners recreated, F074 persists balance/completions, no service.
- Root on-foot/readiness/sight segment E gate, vehicle/boat/taxi fallback; HUD/ring/diamond/map markers×2 same objective owners; no physics/tile/loop/download; benchmark/overview/inspections same, `start=delivery&missions=1`.
- F059 site then accepted chassis ID, vacant parked offers suppress other mission seat actions; complete assigned/off-lane/stopped/safe-exit; lost/disabled no credit, cancel/complete no ownership/move, streaming restoration.
- Serial credits distinct repeats; HUD/map/marker reuse no body/loop/reservation/benchmark actor.
- F087 supermarket routes×6 rotate; offer/time/serial/completed set, par/bonus pure; HUD/marker/maps same objective no object; root on-foot/timer, vehicle/delivery exclusive; balance/routes persist active job not.

## F091 water (R003,R004,R019,R070;D-151)
- Authored geometry collision/height same; High/Balanced slate sea wave slopes×3 Fresnel sky, shallow sand transmission; coast wave breaker/run-up ≤3.25 m beach damp trail; foam frequencies×2 generated map; visual vertex shelf join benchmark positions same.
- Coast clips both islands harbor calm, Low depth finish, custom no-profile existing; equirect sky direction reflections/dim/background below-horizon sea; no reflection camera/FFT/sim/collision/deps, reduced-motion freeze.
- References approach only Finch GPU Gems slopes/Crest shore foam, coastline distances no depth capture.
- Ocean comparison F013 36 m South Beach dry daylight High/shadows preflight/settle/10 s matched camera/clock one JSON, finish+sky together, traffic/weather/save excluded warmed scene/cache.

## Places F092 promenade (R004,R011,R045,R070) F090 beach (R004,R045,R067) F088 fishing (R004,R018,R069)
- F092 concrete oceanfront south pocket→east cove spurs + harbor quay/railing pier/charter; walk list, bench/sign models, planter/bollard solids, F078 lamps budget; no pass/light/shadow/resident.
- F090 pockets×2 shoreline sample no terrain; ambient scene rigs≤3 fixture batch umbrellas/towels; dry day3/twilight2/night1/rain shelter1-or-night0 hysteresis; handles independent fixtures eviction; no collider/deps/assets/tiles/budget.
- F088 spots×2 dry adjacent water cast/wait/bite/caught/missed fixed steps, bite V1 catch, leave cancel; renderer rod/bobber/line/fish active, touch context, F070 separate.

## Weather F073 showers (R063,R053;D-139,D-151) F089 fog/thunder (R043,R063,R070)
- Outdoor elapsed playthrough sampler precipitation/wetness separate interior pause; bounded camera line buffer/asphalt uniform no rebuild/material/reflection base; vehicle asphalt wetness only.
- Rain loop unlock+precipitation gain/release end/close, benchmark dry/no layer, inspection presets.
- D-139 envelope/per-shower seed stable spots boulevard film; radius High36/Balanced31/Low25 m ease6 m; signed ribbon runoff no decal/mesh/reflection/contact/pass; hold30 s fade3 s drying independent, reduced-motion highlight freeze, no save.
- SSR default wet High WebGPU Settings toggle no restart, origin preference progress-independent; off/unsupported sky, `reflections=off`, Rain comparison `reflections=fast` equal workload, scene `inspect=1&start=crossing&time=day&weather=drying`.
- WebGPU byte MRT normals+coverage beauty/depth, r187 mirror half-res quality.125 blur1 max8 m, no temporal/denoiser/TAA, full-res dry gate; dry/low/WebGL2 regular no post, targets teardown.
- Dry GPU timestamps, SSR untimed; same panorama/gradient. r188 premultiplied hit RGB + alpha coverage; replace only covered sky contribution. Miss/border/WebGL2/off sky; ocean never.
- F089 clock fog episodes/lightning subset delayed thunder mixer cap, pause/indoor frozen; stable uniforms terrain output no pass; centre/tint/density/far/flash shared group stale-material guard.
- Pixel fixture activation/focus/clear/flash/reduced-motion static meshes; clear12 m player tier, reduced flash off timing same.

## Economy/places F082 fuel (R007,R045,R068) F083 dealer (R007,R045,R062,R068) F084 charter (R004,R041,R068) F085 lighthouse (R004,R011,R069) F086 airport (R008,R011,R069)
- F082 player road fuel distance not idle, indicators damage-independent, empty propulsion only; stopped pump bay priced/emergency unaffordable; canopy separate roof cutaway hysteresis translucent under/opaque caster exit collision same; stored fraction optional old/new full others none.
- F083 Suncoast shared fixture intersecting tiles showroom/forecourt display×10 collidable non-enterable, entrance/gate open; affordable purchase validated source one-slot garage no replace checkout/stored, commit once, title reload/eviction, no actor beside record, garage same.
- F084 landing/finger pier dock clipped decks/rails counter fixture; second boat hull/driver/deck/water rules berths independent private ledger public free; touch pedals/stick/context.
- $350 buy/$60 rent V1 field+debit atomic; rent return stopped aligned counter, no refund/timer/second allocated; restore berth access not pose, no garage slot.
- F085 terrace/sidewalk/tower/base; beam lantern tile release, F078 factor/tier rotating shadowless additive falloff no pass.
- F086 Palm Field runway-local south F045 clipped tower/hangar/terminal/fence/windsock; apron/taxiway concrete markings 11/29/touchdown/centreline/parking batch; display plane fixed non-enterable, flyable/spawn/roll same; night lights/beacon emissive F078 resident airport tile no real light/shadow.

## F074 checkpoint/pause (R064,R053,R062) / F064 touch (R027,R035,R044)
- Root save/snapshot/versioned data; wallet/garage dirty commit post-action amounts/flags atomic storage; exterior position 5 s/lifecycle.
- Startup revision/bounds/water/footprints filter Rapier arrival, reject spawn cash/completion/car kept; restore no collider/mission/vehicle, progress≠audio key.
- Modal Escape/focus unless map/wheel/workshop; pause reset inputs/clock loops frozen, voices pause/resume volume; Exit dispose, reset confirm delete progress title no trailing write.
- F064 pointer capability not UA; capture stick/button IDs one-shot queue suspend/cancel/visibility/resize/context clear; analog axes keyboard fallback; pedals car semantics pause modal, interior walking layer, host layout only desktop same.

### F105 storefronts / F106 deck / F107 waterfront
- F105 Sunline/Paradise F102 lots walls/signage/planters clipped connectors/solids pipelines, door metadata resident; room on-demand instanced boxes visuals independent solid physics, F077 staff+visitor budget same, leave release transition, no purchases/recordings.
- F106 elevations×2 ramps×2 southern parcel visual/collision clipped tiles; upper cutaway visibility Rapier same; arcade chassis ramp support lower independent, elevated exit clearance floor, road exits same; saves ground checkpoints only no unchecked below; public not garage.
- F107 park exit curb crossing asphalt/lanes same, parkway/promenade/lookout shoreline breaks; over-water grade only no duplicate collider, rails/planters/furniture clipped collision, lantern window finish no lights/passes, beach tips, no services/boat/revision/budget.

## F110 construction (R011,R045,R075) / F112 bus stops (R011,R045,R075;D-138)
- F110 parcels×2 ground/fence/fixtures/inspection, rural entrance pre-sidewalk city gate behind; frame/hoarding/lumber/rack/cabin clipped no pass; soil/rubble/crane18.55 m mast-base solid jib/ties/hook/cab scenic.
- Cache forklift/barrier/arm static private bay; rig pool worker/site caps/models/packages/save same; `start=construction-city/rural` normal gates not benchmark.
- F112 bindings×4 map/paint, shelters×14 pads beyond sidewalk aligned bridge verges island, target/path same; curbward directed lane planner endpoint/junction reject, D-138 unsafe scenic.
- Admission favour existing slot upcoming stop no cap/clearance/lane bypass, through lane; approach/dwell3.8 s/release contact progress/speed gate, missed/obstructed/displaced no latch, headway/junction departure; `bus-boulevard/downtown` production not FPS.

## Cross-cutting contracts (consolidated)
- Caps: resident tiles 16 (40 m), AI traffic hard cap 10 (day target 10), regular pedestrian admissions 15 day / 10 dawn and dusk / 5 night, ambient site rigs 3, interactive props 3, police cruiser 1 + officer 1, traffic audio voices 3, night lights High 5/4/4.
- Quality: High shadows + night pool + ground detail both scales + SSR wet WebGPU; Balanced no shadow pass, reduced night/ground, no SSR; Low additionally 75% buffer, no night pool, flat ground. Collision/core scenery/functional signal+damage art all tiers.
- Streaming protection order: player/occupied vehicle/police collision > whole actor footprints > wanted view tiles > decoration/litter/ambient; protection never truncated, lower actors deferred/retired instead.
- Ownership rule everywhere: creator disposes, transfer explicit, stale async results disposed never installed, shared caches bounded + scene-owned, instance removal never frees borrowed/shared resources.
- Save (V1, F074): cash, completion/credit IDs, stored car (+fuel/title), charter access, jet ski rental, motel ownership, fishing catch, safe exterior checkpoint; never live bodies/poses/mission attempts/actors; audio + graphics preferences separate keys.
- Playthrough vs scene: money/completion/health/theft/audio settings survive interior transfer; normal restart restores saved progress and rebuilds transient scene state; explicit progress reset clears the checkpoint. Pause freezes simulation; indoors the outdoor clock stays paused.
- Determinism: seed + stable IDs decide placement/identity; load order, frame rate, tile residency must not change authored layout, identities, or outcomes; fixed-step serials make credits unique.
- Fallbacks: missing/broken model art → original shell/proxy/capsule, gameplay/collision unchanged; missing backend → recorded skip, never fake pass; worker failure → local prep; SSR unavailable → sky reflection.
- Comparison switches kept working: `backend=webgl2`, `inspect=1`, `shadows=original`, `scenery=original`, `scenery-batches=original`, `actor-visibility=original`, `tile-prep=sync`, `reflections=off|fast`, `coast=original`, `foundations=original`, `police=1`, `signals=1`.
- Evidence rule: diagnostics/benchmarks report counts, intervals, GPU samples as labelled; software rendering, synthetic events, uniform counts never prove device FPS, bfcache, or acceptance.
- New feature checklist: owner module, typed contract, caps/budgets, streaming protection, cleanup path, save impact, quality-tier behaviour, fallback art, inspection start, tests; record decision + requirement IDs.

## Open / proposed
- **Open:** resolution/budget tuning, thresholds, camera tuning, night/shadow iGPU tuning, F095 listening/legacy deletion, tire patches/traction, left turns, import enforcement.
- **Verified:** F041/F056 acceptance closed on Pixel 10a (D-118); D-071 laptop shadow results are historical, not a release gate.
- **Proposed only:** future vehicle strategies, mission streaming protection, interiors beyond built rooms, CI beyond current.
- Above implemented = current contract; evidence/history pre-cleanup + PROGRESS.md.
