# Technical architecture

For the original foundation notes and full early test records, see the [pre-cleanup architecture](https://github.com/Jan-coder103/openvice/blob/57a77cdcdb96a08c5737a207d06563d63b93327b/game-development-docs/ARCHITECTURE.md).

## Constraints
TypeScript, Three.js, desktop web first, no required hosted game server. Long-term modularity, clear ownership and stable interfaces are primary goals. Do not select additional dependencies or framework versions without recording the rationale and checking current compatibility.

## Proposed module boundaries
- `core`: lifecycle, clock, fixed-step scheduler, configuration and composition root.
- `rendering`: scene adapter, camera, lighting, materials, visibility, graphics presets and GPU resource lifecycle.
- `world`: tile coordinates, deterministic generation, manifests, streaming, landmarks and persistent world overrides.
- `physics`: collision and rigid-body adapter, fixed-step simulation, interpolation and queries.
- `input`: action mapping, keyboard/mouse now and touch later.
- `player`: player state, locomotion and interaction.
- `vehicles`: shared vehicle interface plus land, water and air implementations.
- `traffic`: lane graph, routing, spawning, simulation tiers and vehicle behavior.
- `npc`: pedestrian navigation, behavior and simulation tiers.
- `gameplay`: missions, economy, destruction and future consequences.
- `assets`: model/material registry, loading, caching and licensing metadata.
- `debug`: F3 menu, diagnostics, profiling and visualization.
- `ui`: HUD and menu presentation.

Keep gameplay state independent of Three.js scene objects where practical. Define typed contracts at boundaries. Avoid circular dependencies, global mutable state and premature abstraction. Composition root wires systems together. Modules own resource cleanup. Introduce interfaces only where they enable meaningful separation or substitution.

## Approved technical direction
Owner issue #1 (D-023–D-030) selects Rapier 3D via official Dimforge JavaScript/WebAssembly bindings and Three.js WebGPURenderer with automatic WebGL 2 fallback. F001 pins Three.js 0.187.0 and @dimforge/rapier3d-compat 0.21.0, with package integration and advisory checks recorded in D-031/PROGRESS.md. Browser GPU backend compatibility remains to be validated during F003/F005. Prefer TSL for custom shaders compatible with both rendering backends. Keep backend ownership inside the existing physics and rendering boundaries.

Use deliberately designed roads and major landmarks with fixed-seed, rule-based residential houses, gardens, vegetation and smaller decoration. Target the initial dense Florida Keys island at approximately 800 m length; 300 m width remains an unconfirmed assumption. Larger urban expansion is deferred.

## World streaming
Use stable tile IDs and a versioned world seed; derive procedural randomness from tile ID and category, not load order. Separate terrain/roads/buildings, collision/navigation data, vegetation and cosmetic props. Maintain cross-tile connectivity for roads, pedestrian paths and water boundaries. Load ahead of travel direction and speed, retain a buffer, unload behind with hysteresis. Prioritize essential geometry and collision ahead of decoration. Budget work per frame; consider workers for expensive generation only after profiling. Dispose or reference-count GPU resources. Keep landmarks stable even when cosmetic detail changes. Persist meaningful world changes separately if persistence is approved. Tile dimensions and radii must be measured, not fixed arbitrarily.

## Rendering and performance
Target 60 FPS (16.67 ms/frame); stable 30 FPS (33.33 ms/frame) is acceptable when necessary. These are goals, not measured results. Top-down camera does not guarantee lower load: visible area, shadows, transparency and draw calls can dominate. Use instancing, spatial culling, LOD, shared materials, mipmaps, resource reuse and appropriate lighting/shadows. Allow texture/material upgrades independently of gameplay; verify UVs and licenses for Polyfork assets.

Players set graphics quality in pause Settings. Use fixed optional-detail, shadow and resolution presets, not rolling frame-time switches (D-143). At high speed, defer small props and prefetch essential tiles; lazily add detail when slowing/stopping. Never remove gameplay-relevant collision, hazards, road visibility or nearby actors solely to improve FPS. Benchmark worst-case scenes with recorded device/browser/resolution. Target ordinary laptops with integrated GPUs, without requiring a dedicated GPU; do not use CPU-only software rendering as the target. The owner Firefox foundation baseline is recorded in F013; exact target hardware/resolution and full-game performance budgets remain open.

Terrain lighting, ground detail, wetness, window glow and water animation are scene-level parameters. Their TSL uniforms use the renderer's shared render group so compatible terrain draws do not each upload the same values. Object matrices, per-face data, lighting calculations and shadow cadence are unchanged. Uniform write counts on software WebGL 2 are evidence for the binding change, not measured GPU time or device FPS.

## Simulation
Fixed timestep (candidate 60 Hz) independent of rendering, with accumulator, bounded catch-up and interpolation; choose actual rate after measurement. The physics adapter owns Rapier rigid bodies, colliders, forces, queries and cleanup. Vehicle and boat modules implement game-specific handling above that adapter; do not build a complete custom physics engine. Use distance-based update frequencies for NPC and traffic AI, while preserving nearby gameplay correctness. Do not assume decoupling automatically improves performance. Test behavior at both 30 and 60 rendered FPS.

## Debugging
F3 toggles diagnostics. Include FPS/frame times, rendered triangles and draw calls, loaded tiles, streaming queue, actor counts, physics step timings, quality tier, collision boxes/hitboxes and opt-in per-system profiler. Debug visualization must be disabled by default and disposable. Browser F3 behavior needs verification; provide a configurable fallback if necessary.

## Testing
Develop and integrate in the real main world. Use deterministic spawn points, repeatable benchmark routes, debug controls and small unit/integration fixtures for isolated logic. Avoid a proliferation of separate playable test worlds. Test module contracts, deterministic generation, streaming seams, resource cleanup and frame-rate independence. Proposed CI: typecheck, lint, unit tests and production build; browser smoke tests as appropriate. Record baseline and regressions before adding features. Officially test Firefox (primary) and Chrome early with WebGPU and forced WebGL 2 fallback, compare performance and record backend availability or compatibility blockers rather than claiming unsupported combinations pass. Safari is deferred until testing is possible.

## v0.2 refinements (proposed implementation contracts)
- `world`: separate immutable world definitions from runtime instances; use stable world/tile/entity IDs and world-context ownership. Reserve context transitions for future interiors; do not implement interiors prematurely. Bridge exits and water boundaries must be safe while neighboring areas are absent.
- Streaming lifecycle: requested -> loading -> active -> inactive -> unloaded. Track render, physics and AI relevance independently; use camera frustum plus distance, predictive prefetch and hysteresis. Cancel stale asynchronous loads and dispose instances; shared assets remain cached only within bounded budgets. Never unload player, occupied vehicle or required collision; protect relevant mission entities later. Offscreen alone is insufficient if an entity can collide or become visible immediately.
- `player`: extensible locomotion states (walking now, swimming later) and input ownership transitions; no water movement implementation until scheduled.
- `vehicles`: common typed identity, seat/occupant, input, camera policy, health and lifecycle contracts; separate land and water dynamics strategies. Land model supports mass/inertia, steering, tire slip, surface friction and traction loss. Since F093 the player-driven land vehicle runs a per-wheel model (`vehicles/wheel-physics.ts`: friction-ellipse grip, load transfer, Ackermann steering, drivetrain profiles, analytic curb height from `world/island.ts`) seeded from the Rapier body's actual velocity on entry; NPC traffic, police and parked cars keep their cheap policies, and Rapier still owns position and contacts. Water model supports buoyancy or equivalent stable float behavior, thrust location, drag and lateral slip; coast when throttle released. Reserve additional vehicle strategies without implementing them. Damage state feeds visuals, smoke and acceleration multiplier, clamped to disabled. Keep tuning data separate from simulation code.
- Camera and minimap: shared orientation policy, north-up walking and smooth heading-follow driving; minimap bottom-left, based on map data rather than a second full-detail scene render. Use an elevated, downward-angled perspective camera with relatively narrow configurable FOV. Exact pitch, FOV, zoom, smoothing and reverse behavior remain open. Transition smoothly when entering/exiting; prevent camera changes from changing walking controls.
- `props`: data registry with asset ID, collider shape, mass, friction, break/knockdown threshold, interaction mode, reset policy and optional visual variants. Static or sleeping bodies by default; activate only when needed. Add new licensed models through validated data and asset registration. Ordinary transient damage is discarded on unload; preserve deterministic placement; never respawn within view or on top of player/vehicle.
- `ambient`: deterministic local cosmetic generation, density budgets, speed-aware lazy loading and aggressive unloading. Keep cosmetic props distinct from collidable interactive props; quality reduction cannot silently remove immediate collision hazards.
- `traffic`: parked-vehicle spawn sites and active population budgets first; later lane-following AI, offscreen spawn/despawn, no permanent distant simulation. Keep spawn clearance checks and stable nearby identities.
- `ui`: minimap early; later health HUD. `audio`, mission/economy, combat and interiors are future boundaries, not empty frameworks required in initial code.

## Verification additions
Test repeated travel and return for entity/physics/GPU cleanup and prop reset; assert no spawn overlaps or visible removal within protected range. Compare car handling on asphalt/dirt and at 30/60 render FPS; verify oversteer/understeer and boat coast-down. Verify entry/exit and camera/minimap orientation, damage acceleration scaling and disabled state. Measure frame-time percentiles and resource counts on the main island benchmark route. Exact thresholds are to be agreed after baseline measurements.

## F002 implemented boundaries (R032)

The F002 bootstrap introduced four small modules; F004 adds the assets module described below. `src/main.ts` is the browser composition root: it finds the HTML mount, constructs the view, injects adapter functions, catches startup failures and logs diagnostics. It contains no engine implementation. Moving composition here preserves the proposed core ownership of application sequencing without making core import every adapter.

| Module entry | Owns now | Outbound source dependencies | Public contract |
|---|---|---|---|
| `src/core/index.ts` | Dependency order, fixed-step clock, frame/session lifecycle | None | `StartupDependencies`, `DependencyVersions`, `initializeApplication`; F005 adds frame/session ports |
| `src/rendering/index.ts` | Three.js API/backend diagnostics and main scene | Core pose types; imports `three/webgpu` | `checkRenderingDependency()`, `smokeRenderingBackend()`; F005 adds `createMainScene()` |
| `src/physics/index.ts` | Rapier initialization and world/body/collider ownership | Core pose types; imports official Rapier | `initializePhysicsDependency()`, `createPhysicsSimulation(stepSeconds)` |
| `src/world/index.ts` | Definitions, tile addressing, context validity and bounded streaming | None | `createWorldDefinition`, `createWorldContext`, `createTileStreamer` |
| `src/player/index.ts` | Walking intent and body ownership | Core/input/physics types only | `createWalkingController(physics, directions, stepSeconds, position)` |
| `src/input/index.ts` | Logical actions and keyboard listener ownership | None | `createActionState()`, `createKeyboardInput(window, document, bindings?)` |
| `src/ui/index.ts` | Status text and state attributes | Core data types only | `StartupView`, `createStartupView(HTMLElement)` |

Current graph, including type-only edges: `main -> assets, core, rendering, physics, input, player, world, ui`; `ui, physics, rendering -> core`. Assets and world have no outbound source dependencies. Core has no outbound source edges; physics and rendering import only core pose types. This is acyclic. Adapter/UI core imports use `import type` and disappear at runtime. Review every source import/export (including dynamic imports) when changing boundaries; F002 checks this small graph by direct source review. Automated import enforcement is not implemented by this feature.

`StartupDependencies` injects a synchronous rendering check and asynchronous physics initialization. `initializeApplication` checks rendering first, awaits physics and returns readonly version fields; any failure rejects with the original error. Core never accesses the DOM, Three.js objects or Rapier objects. The view borrows the existing status element and formats versions; it exposes no engine state. F003 adds `showBackendSmokeResult(string, boolean)` for plain diagnostic text and state, keeping optional DOM creation inside UI. Package integration tests may directly import engine libraries to verify their behavior, but application callers use module entry points.

### Conventions and ownership

- Use explicit types at module boundaries, `import type` for data-only dependencies, named exports and relative module imports. Import another module through its `index.ts` public entry, not its internal files. Keep implementation details private until there is an actual caller.
- The root wires concrete adapters into core ports. Adapters may depend on core's plain contracts; core must not import adapters or browser/engine APIs. Rendering and physics must not import each other or the composition root. UI must not initialize engines. Cross-module dependencies beyond this graph need an architecture update and a cycle review before adding them.
- Startup versions are strings, not engine handles. Future physics/rendering features define their actual typed ports when needed; do not prebuild world, vehicle, input or mission frameworks. Future gameplay modules consume data and approved ports rather than engine internals or scene objects.
- A creator owns cleanup unless transfer is explicitly documented. F005 default startup owns a persistent render session with a GPU context, scene and frame/resize lifecycle; its explicit cleanup is described below. It creates no physics world. F003 retains a separate disposable diagnostic frame. Rapier initializes shared WASM; F006 will own explicit world cleanup. UI borrows its elements and owns button listeners through an explicit unbind function; F003/F004 diagnostic output belongs to the page. F005 rendering owns its canvas. Test-created geometry/materials and physics worlds are disposed by their fixtures.
- Keep TypeScript source erasable (interfaces and type annotations rather than enums or parameter properties). Tests import pure modules using Node's built-in `--experimental-strip-types` flag, available within the existing Node >=22.12 requirement; `tsc --noEmit` remains the type checker. Browser builds continue through Vite. Add `.ts` extensions in Node test imports and extensionless imports in application source; source runtime cross-imports may require a test loader when introduced, to be addressed before using them in Node tests.
- Public contracts are additive only within approved feature scope. Record consequential changes and affected requirements in DECISIONS.md. Run `npm run check` and the main application startup check after changing these boundaries. No new runtime or test framework dependency is required.

## Model storage (F065; R002,R020,R026)

Owner-approved model storage is `public/models/`, categorized into buildings, characters, vegetation, vehicles (land/water/air), props (street/garden/beach/marina/small) and wildlife. Original filenames remain unchanged. Vite serves these at `/models/` and copies them into production output. The wildlife category holds approved animal models; F047 consumes only the shore crab and crocodile.

`public/models/manifest.json` began as a static file inventory in F065; F004 schema 2 also supplies the validated runtime metadata registry. `public/models/ATTRIBUTION.txt` ships with models. `asset-licenses/README.md` documents evidence and its limits. `src/assets/` owns the implemented metadata registry and stable URL lookup; render layers own decoding and caches, while physics owns collision.

## F003 CI and main-page backend smoke (R024,R032,R060,R061)

Main optionally runs the disposable renderer pixel probe for `smoke=auto` or `smoke=webgl2`. It returns plain backend/counter/pixel evidence after cleanup. Three 0.187.0 rejects renderer disposal after a failed initialization; use backend disposal directly on that path without masking the original error. The probe canvas never joins the DOM.

Playwright owns a production preview server and covers Firefox and branded Chrome, forced and automatic backend selection, red pixel readback and missing-GPU failure. A host without either backend is skipped with capability evidence; fallback or software rendering is not native GPU performance evidence.

## F004 asset metadata and distribution gate (R002,R020)

The immutable, schema-2 registry validates categorized local GLB paths, unique IDs/paths, integrity, sources, credits and hash-bound approvals; unknown IDs throw. Main checks the manifest before dependency startup and reports failures safely. Render consumers resolve stable IDs without embedding filenames in gameplay.

The Vite build calls `scripts/check-assets.mjs` before public copying. It reuses registry validation, rejects unregistered files and symlinks, verifies sizes/hashes and exact shipping credits, and checks referenced approval evidence. `npm run check:assets` also runs it directly. The gate validates existing evidence, not legal permissions; see D-035 and P-001.

## F005 persistent main scene and lifecycle (R001,R003,R010,R060,R061)

`startFrameLoop` schedules one callback at a time; stop and render failure invalidate it. `createSessionLifecycle` serializes start and disposal, coalesces repeated starts, disposes stale async results and allows recovery after factory failure. Main owns pagehide/pageshow and HMR cleanup. Stopping cancels frames before releasing scene resources; context loss leaves a restartable scene.

`createMainScene` owns the canvas, resize/observer listeners, camera, lights and renderer; it exposes plain data and awaited disposal, not engine handles. Renderer-tracked bytes are not driver memory measurements. F091/F094 use the existing terrain pass for both authored islands. Each streamed surface derives four shore-distance/beach-width values per vertex from the already-split shoreline profiles; no additional targets, normals, texture assets or geometry are required. The authored island finish is not enabled for custom maps or interiors. For the same-camera art baseline use `inspect=1&time=day&coast=original`. D-140 replaces just the natural ground alongside authored building footprints with tapered, vertex-weighted soil strips. It clips against the same surface polygons, including sidewalk and entrance masks, without changing collision or ground classification. Low non-solid grass tufts share the terrain batch. Use `inspect=1&foundations=original` for the previous look. `backend=webgl2`, `inspect=1` and the separate `smoke` probe remain available. Browser evidence covers resize, repeated stop/start, context loss and cancellation during startup; actual back/forward-cache behavior is not established by synthetic events.

## F006 fixed-step physics (R017,R056)

Core's 60 Hz clock takes the first timestamp as origin. It executes at most eight fixed steps per rendered frame, keeps debt and caps interpolation alpha at one while behind. A false step callback (e.g. unavailable collision tiles) keeps debt without advancing physics. No catch-up step is silently dropped.

Physics owns Rapier bodies and colliders behind local identity tokens. It returns copied current/interpolated poses and rejects stale/foreign tokens. Permanently fixed boxes/meshes need no previous-pose reads (D-113); temporarily fixed chassis and knockable props still do. `getStepCount()` avoids a full snapshot for clock-only callers. Removing a body clears its collider; disposing the world is idempotent and leaves zero-resource diagnostics.

The former falling cube was removed from playable scenes (D-121). Falling, settling and interpolation at 30/60 FPS remain in `tests/physics.test.mjs`; browser coverage still checks real player/camera parity and scene teardown.

## F007 input action mapping (R027,R035)

Input owns readonly logical actions and physical keyboard bindings; polling neither consumes held input nor advances simulation. Multiple bound keys can hold the same action. Unbound or modified shortcuts and editable/IME paths stay available to the browser. Blur, pagehide, hidden visibility, editable focus and composition reset holds; repeats cannot resurrect a cleared hold and keyup still releases it. Session teardown unbinds input. Touch supplies the same movement contract (F064).

## F008 walking and collision (R006,R010,R035,R037)

The walking controller converts normalized logical movement through the renderer's plain camera-relative ground basis. It owns a Rapier capsule with locked rotation, CCD and preserved vertical velocity; zero friction avoids accidental ground drag. Fixed-step checks cover direction, wall blocking/sliding, gravity, supported footing and equal 30/60 FPS trajectories. Swimming extends this controller (F042). Main supplies the authored world's collision rather than the old foundation walls.

## F009 fixed walking camera (R035,R055)

North is -Z and east +X. The renderer follows the same interpolated position shown for the player, with a default 30° vertical FOV, 55° pitch and 50 m distance. Resize affects aspect, not pitch. F029 owns smoothed vehicle heading and orbit; D-119 adds a speed-dependent lens and hold-to-zoom without changing the tracking point. Projection/parity checks use real engine math.

## F010 world context and tile identity (R005,R048)

Each world context freezes a definition (`id`, revision, seed and cell size) and exposes canonical half-open tile bounds and keys `worldId@revision:x,z`. Negative positions floor; exact max edges belong to the next cell; unsafe/unrepresentable bounds reject. Stable IDs do not depend on query order or object identity. A seed, coordinate or size contract change needs a revision. The exterior uses 20 m cells; each interior has its own namespace.

D-112 uses a bounded 1,024-slot metadata cache keyed by coordinates with full-coordinate verification. Disposal clears the cache and invalidates queries, not borrowed engine resources. Main owns adapter teardown and never carries Three/Rapier handles between contexts. The current authoritative player tile is available through inspection.

## F061/F062 world transfer and first rooms (R048)

The root keeps the playthrough state separately from its active world lifecycle. Doors require a walking player, a nearby unobstructed approach and verified support/capsule clearance; active jobs and a wanted level block entry. The map and weapon wheel keep input ownership. The fade covers teardown and startup. Context changes run through serialized lifecycle stop/start and a transition token; a stale start cannot replace a stopped session. A failed transfer attempts to rebuild the previous context rather than leaving two worlds alive.

The exterior unloads its simulation, renderer, actors and tile work completely. A room owns its independent world namespace, one walking controller, fixed-step physics, render loop, keyboard and HUD. Room box data supplies both visuals and solid shapes. Entering neither starts a second exterior simulation nor retains exterior engine objects. On exit the island regenerates existing definition/layout IDs, loads the return point's terrain, and checks floor and capsule clearance before resuming the player. Dynamic outdoor actors and disturbances are rebuilt, not saved across door travel. Playthrough money (including credit de-duplication), completion records, health, theft records and selected audio settings stay intact; the outdoor clock pauses while inside. Explicit scene stop/restart resets gameplay progress as before.

## F075 water-first editor and custom sandbox (R065)

A versioned plain-data draft owns a land/material grid, separate vertex heights, curve knots, prop poses, lasso polygons, seed and spawn. Only the land or water brush can change the mask; other brushes cannot paint water. Heights, intersection edits, props and regions are validated or bounded before allocation. JSON import constructs known fields and rejects unsupported shapes, assets and oversized files. Undo/redo is bounded and stays in the editor playthrough; local JSON uses a separate storage key.

The 2D editor and the sandbox share sampled Bézier ribbons and directed lanes. Roads are excluded when their support or grade is invalid. Endpoints snap onto nearby roads; same-level crossings split both lanes into a connected graph. Shore boundaries, vegetation colliders and terrain-following vehicle support stay local to the custom session. Terrain rendering and Rapier consume the same land triangles, and a seeded lasso produces the same compatible planting positions after import. A capped traffic adapter follows the preview paths and checks for blocked movement; it does not reuse the original island's authored signal/taxi topology.

The original title's alternate modes lazily load the editor or custom sandbox, after stopping the original session. Escape returns from a test to the editable draft, or from title-started custom play to the menu. All secondary input, animation and renderer/physics resources are released on transitions. The original island, save key and mission flow are unchanged.

## F070 first local event (R018,R042,R045)

The exterior session owns the roadside scheduler, which handles a single pending or live event, tests the projected ground view with a model-height margin, and rechecks clearance after the required tile is ready. The current site provides a low-priority single-cell hint to the existing streaming contract; do not displace protected actor or visible terrain work. The view and physics adapters own the standstill chassis, its stationary driver, and blinking lamp art through disposable handles. On player exit into an interior, restart, or teardown, release all handles and drop the event; never write it to the saved game. A blocked site or a view change while preparing it cancels that attempt. Normal traffic logic and lane geometry are unchanged.

D-116 reuses the same offscreen scheduler for the supermarket orange spill and pier catch, starts their visible timelines on first approach, and contributes at most one existing tile hint. Orange help uses the normal on-foot context action and has no economy or storage side effects. The café patio is streamed by its owning tile; only nearby guests hold renderer handles. Active precipitation drives their shelter/return paths. A running neighborhood encounter, roadside breakdown or shelter response excludes the others until the current slot releases.

## F081 pedestrian street reactions (R018,R051,R067)

A close moving player vehicle can trigger a brief avoidance pose and bounded, reusable speech art. The crash witness selector uses the local resident set and skips hit or recovering actors; the nearest eligible witness raises a small phone prop. Timers throttle both reactions, while F050 movement/collision and recovery retain ownership. Voice and witness calls are not simulated.

## F080 fixed ambient sites (R018,R045,R067)

Authored site coordinates, fixture boxes and deterministic actor poses belong to the exterior. One ready scene owns at most three shared resident rigs. A separate enter/retain distance keeps nearby art stable, without extra tile requests, blocking physics, save state or random-event slots.

## F079 population routines (R014,R045,R051,R067)

The effective exterior lighting phase selects pedestrian and traffic admission targets and distance preferences, not eviction rules. Hard caps remain six for each system, the driver reserve is unchanged, and an occupied taxi keeps its original protection. Dawn and dusk prefer homeside paths and bias direction when a path connects toward the boulevard. Each active retail visit finishes on its existing route before a phase-sensitive gap; staff stay put and the room inherits the paused exterior phase.

Night adds up to three ambient parked vehicles in validated secondary-road bays. Only hidden, unoccupied sites on ready tiles admit a car, with one low-priority warming hint; visible cars do not disappear at dawn. The original parking, garage and save IDs are unchanged. Overnight cars are solid scenery, not owned or enterable vehicles.

## F077 local retail routines (R045,R048,R066)

Retail routes consist of authored walk segments and short service, browsing or seating holds. The active playthrough keeps only elapsed seconds per destination, not engine pointers. While outside, up to two nearest retail frontages are selected with a distance buffer and existing tile readiness; inside, only the entered room advances. The same shopper identity crosses at the paired exterior/interior thresholds. Inactive locations freeze until revisited. Each active location has a maximum of a clerk/vendor and one customer. These presentation-only figures do not block entrances; regular residents and their physics are unchanged.

The residence art adapter reuses the known rig with small, resettable serving and sitting poses and a shared cup mesh. The snack stand and truck own static bodies and grouped box art through the existing tile activation and disposal lifecycle. Pads are outside the traffic lanes; no changes to pathfinding, random events, shadows, quality settings or fixed-step timing. A failed truck model still has the existing vehicle fallback and solid hull. No new persistent save fields.

## F071/F072 room and garage ownership (R048,R062)

The exterior indexes lightweight door metadata. A guarded door interaction resolves an authored override or generates one deterministic room from the building's existing plot. Geometry is not cached for the other buildings; the existing F061 transition still disposes one world before starting the next. Room templates leave the center aisle and exit free, with original furnishings scaled inside the plot. Garage transactions do not require entering that interior system.

The playthrough owns wallet debits and one plain stored-car record. Only a stopped road vehicle can be serviced; storing requires a normal safe player exit before removing its live body and art. The original spot is suppressed while the garage owns the car, including checked-out residency. Retrieval checks terrain and spawn clearance before creating a single new resident. Repainted GLB body vertices are changed only on a private geometry copy; source buffers and unpainted glass/tyres are shared as before. No disk save or engine handle is kept in the slot.

## F011 tile streaming lifecycle (R005,R042)

The streamer owns bounded residency in a live world context. Main submits separate wanted, retained and collision-protected tiles; protection takes priority. Pending preparation cannot mutate live adapters. Activation installs matching terrain art and collision, rolling back partial failure. Obsolete loads abort; detached results arriving late are disposed. Only retained, unwanted, unprotected cells can be evicted to free wanted capacity.

The exterior streams 40 m tiles (D-137), with a 16-tile resident cap and one load start/activation/unload per update. It requests projected camera ground bounds +2 m and retains +4 m where space allows. Before requesting optional view tiles, main keeps essential player/occupied-vehicle and live police collision, then fits whole nearby actor footprints. It defers admission or retires lower-priority actors if a full footprint cannot fit; never truncate protected collision in the streamer. Fixed props protect the collider footprint, knocked props also protect a movement margin, and an upcoming police waypoint is prefetch, not a global physics dependency. A genuine missing collision cell defers physics without discarding clock debt. See F014 for clipped terrain and F041 for caster relevance.

Stop cancels updates, aborts loads, waits for detached preparations and disposes resources before freeing the adapters. Diagnostics report counts, flags and collision waits; they do not prove frame-rate or pop-in acceptance. Node and browser fixtures cover foreign tiles, failures, delayed loads, seams, bounded repeated travel and teardown.

Island mesh generation keeps ordered clipping at tile boundaries but rejects faces wholly outside one clip plane and does not copy wholly inside polygons. Collider vertices retain their original rounding and insertion order. The same prepared result installs terrain art and collision together, with no delay queue, worker, preload or retained mesh cache. Opt-in traces break `chunk-mesh` into ground/barriers, structures, foundations, parking and typed-array packing; these timings are nested, not additional streaming time.

## Implemented diagnostics and profiling (F012/F013)

Main composes the optional diagnostics/profiling views around the existing scene loop. The debug overlay owns its listener and controls. Rendering owns disposable world-collider and actor wireframes; enabling or releasing them does not mutate Rapier physics, streaming relevance or the frame clock. The overlay samples visible metrics only. The render adapter exposes plain counters, not engine handles.

The profiler is opt-in. The benchmark drives the same walking controller and collision-protected fixed steps as keyboard movement; no second world is created and no synthetic frame timestamps are used for reported performance. It samples real frame intervals and per-system CPU duration, distinguishing render submission from GPU work. Runs are bounded and non-comparable interruptions such as viewport changes invalidate the run. The report stays local and distinguishes requested backend, selected backend, and adapter availability.

The independent F013 resolution comparison pins the Downtown crossing, daylight, High and the same shadow settings, without the normal save or live traffic/residents. Four windows in 100/75/75/100 order each warm up before using the existing trace recorder for six seconds, then leave time for pending GPU samples. Only drawing-buffer scale changes; 75% per axis means about 44% fewer pixels. The single local JSON includes canvas sizes, per-window FPS and interval distributions, sparse GPU pass statistics and CPU submission. Losing focus, resizing, or opening F3 invalidates the run. This diagnostic is not normal-game acceptance or a new graphics preset.

The F013 driving companion uses the same captures and comparison order, but recreates the exterior scene before each run. A fixed-step controller boards the existing preview car and follows the eastbound Downtown boulevard with a 17 m/s target for 480 executed simulation steps. The normal wheel physics, camera, collision readiness and exterior streaming remain in use. The sampler records vehicle checkpoints, player tiles, activations and collision waits. Off-lane, aborted or materially mismatched passes cannot produce a complete paired report. Traffic and residents remain disabled to match runs; the stationary benchmark is unchanged.

The driving export partitions samples by 60 executed physics steps, so measurements from different frame rates are compared over the same part of the route. It carries the slowest GPU-main samples and longest animation intervals separately, with actual callback-entry gaps, CPU spans and overlapping events. Only while capturing this drive, the existing render timing wrapper attributes submitted main-pass draw and triangle deltas to mutually exclusive groups; nested shadow/output draws are not counted. It also reports how many frames match the main draw counter. Group counters do not time the GPU by material. No draw is filtered, no extra pass is inserted, and WebGL 2 only supplies its existing whole-render timer when supported.




D-106 extends the same overlay with an outdoor lens control, a sampled SVG chunk snapshot and a bounded trace. The lens uses the same camera for rendering and ground relevance; wider requests are constrained by the existing tile budget. The separate island overview consumes a cached map, camera ground bounds and immutable coordinates/state/protection metadata; it never creates scene resources or calls streaming admission. The timed capture correlates delivered frame intervals with CPU spans and model/tile events, and labels GPU pass measurements separately when valid backend timestamps are available, records the exact GPU-timing gate outcome with adapter and feature diagnostics when they are not, and samples queue-completion wait (`queueDoneMs`) alongside WebGPU pass timestamps so GPU execution plus queue backlog can be separated from the vsync/compositor remainder. Normal play does not record; F013's existing reference route and JSON remain independent.

The F012/F013 Test modes launcher is loaded on demand from Pause, the title screen or Developer tools. Its catalog accounts for every current startup query key and populates destinations from the existing world registries. It only constructs a same-page URL; existing startup code still owns parsing, persistence and mode compatibility. Quick starts replace known test flags without dropping unrelated URL parameters; selecting a preview can set its prerequisites.

D-108 adds `material-build` events to the same bounded timeline. In captured frames only, the pinned Three.js debug hook wraps the individual synchronous node-builder call; all hooks are restored after submission. Events include build outcome, CPU elapsed time, frame, pass, known asset/placement, material, cache key and live mesh identity. Occurrences describe only this capture, not the renderer’s cache history. The renderer backend is already in the trace header. These spans overlap render submission and are separate from WebGL pipeline calls and GPU elapsed queries.

The targeted material preparation follow-up uses Three r187's public `compileAsync` with the actual outdoor camera and scene lighting. One detached instanced palm template and one detached street-lamp template keep the shared main-pass variants alive across tile/actor eviction; these templates do not add visible draws. Only the two measured assets are prepared, serially, as their data arrives. Their existing collision proxies stay visible until the fit art is ready. Resident lamps reuse a single parsed GLB; instance removal releases its render-object bindings but never the borrowed resources. Scene teardown stops pending preparation and waits for active preparation before disposing shared buffers. Preparation is not run for the fixed benchmark or the opt-in SSR path. F3's `material-prepare` events include async yields and are not CPU/GPU timings. Different lighting, shadow or pass variants may still build normally.

The shared renderer can reject off-camera resident and wildlife skins using the pinned Three r187 drawing-pipeline hook. Compatible GLB meshes are scanned once per source for bind-space boxes per joint; the animated world-space union is reused across a rig’s parts within one camera pass. Nonnegative normalized skin weights keep blended vertices inside that union. Morphs, displacement, unsupported weights and detached binds retain the original behavior. The sun camera and other views retain their original culling; experimental rain reflections bypass this strategy. No actor, animation, physics, or streaming state is suspended. The original-island comparison switch is `?actor-visibility=original`.

## F014 authored island and bridges

The world adapter holds an immutable, original section-based layout and clips land, shoulders, median, lane markings, local roads, beach and bridge decks to exact 20 m cell bounds. The root requests a local grid range around the camera and protected actors and passes plain typed buffers to the render/physics owners. Rapier owns indexed fixed meshes; opposite-facing contacts are retained on temporary shore/deck boundaries. Visual water has no collider. A tile owns its one scenic mesh and optional collider; activation rolls back a created collider if rendering fails. Geometry and debug lines release with the tile, while the scene owns the shared vertex-color material.

The two bridge decks are level grayboxes over water, with solid edge limits and short protected landings. No other region is loaded; future transport can replace the landing boundaries. Road markings are currently visual, not material, lane-graph or traffic data. The orthographic review camera draws the same immutable layout in one mesh, omitting subpixel line and shrub details, independently of collision residency. The normal scene uses only streamed world surfaces. Inspection-only starts exercise both bridges and the harbor in the same scene. The harbor is an actual coast cut: water has no floor collider, while the land mesh and quay barrier share the same clipped shoreline. Outer local roads in the northeast use an uncut coastline guide to stay clear of the inlet.

The layout revision uses shape-preserving profiles for the boulevard and independently varied local roads. Separate authored ribbon paths handle curved cross streets and short courts. The same tile clipper handles all ribbons and paint; an x-band index limits tile preparation to nearby features. The harbor, coast, collision, bridge approaches and grid identity are unchanged. Vehicle navigation and road surface rules remain outside F014.


### F098/F099 connected second island (D-131)

The existing east deck becomes a 160 m causeway from x=400 to x=560. Only its temporary east wall and landing cap are removed. A second 800 m land profile widens to 598 m; its pavement and land meet the bridge at the existing collision datum. Shared tile clipping, separate vehicle shore barriers, finite water/flight bounds and world revision 6 remain in use. The original island and the west bridge keep their coordinates, tile IDs and saves. The full map and inspection overview use the expanded bounds; the local minimap still follows the player.

Two curving country roads, three through-road junctions, fields and eight approach-linked houses share the existing pavement mesh, lane graph, interiors and collision pipeline. The seed reuses local vegetation residency with lower rural density. No residency cap changes: the 20 m normal-play grid, 64 resident-tile cap and six-car traffic cap remain. F099 left the prison and east-end downtown sites free for their own stages.

### F100 rural prison (D-132)

Heron Key Correctional Center sits in the reserved parcel beyond the north country road. A short drive and a paved frontage connect both permanently open gates to a walkable central yard. Two authored fence rings, five towers, four closed buildings, a basketball court, picnic tables and a gym are baked into ordinary terrain tiles. Original geometry, simple solid footprints and outdoor-save clearance use the same local coordinates. Face indexing and tile clipping avoid an independent prop/asset lifecycle; ground materials reuse the existing pavement layers. Neither traffic lanes nor the world/save revision changes. A P landmark labels the compound; the site-specific overview and spawn points require explicit inspection mode. No active guards, interior, activities, dispatch or missions are introduced.

### Far-end downtown (F101 parent brief; D-133)

F102 extends the existing east-island boulevard into a five-column, four-row grid of twenty blocks. Six transverse streets and four flanking avenues share tile-clipped asphalt, linked sidewalks and crosswalk curb cuts; the existing lane graph compiles legal turns and reservations. Three boulevard junctions add twelve locally streamed F068 heads and reuse its fixed-step signal controller. Existing pedestrian walk IDs, world revision, actor caps and tile budgets are unchanged. Named lots for the skyline, square, park, shops and parking, and a southward waterfront corridor, remain open for the later features. F103–F107 use the existing tile/asset lifecycle; only the two F105 storefronts require interior transitions. F106 must prove player support, safe level selection and checkpoint fallback before a multi-level parking deck ships. F108 uses local actor admission, existing lighting and the existing trace infrastructure; native phone frame timings and WebGL 2 correctness are distinct checks. No change to world revision, actor caps or streaming defaults is approved by this plan.

### F103 Art Deco frontage (D-135)

The original skyline art occupies only skyline-2/3/4. The Marlin anchor has a recessed public arcade under its podium, four terrace setbacks, a spire and lit-window finish flags. Six lower pastel façades fill the adjoining parcels; four street buildings get taller setback floors while the two rear annexes stay lower. Projected forecourts meet F102 sidewalks without changing curb layout. Per-tile face clipping and simple elevated collision shells keep the arcade clear at walking height; the save validator rejects the closed foreground shells and columns. Upper volumes of the five tall buildings are separately tile-owned. A building cuts away its own upper volume only when it intersects the camera-to-player segment. Podiums, collision and saves do not change. No new lights, textures, dependencies or interior contexts.

### F104 civic square and pocket park (D-136)

The square and park occupy only the F102 reserved parcels civic-and-retail-3 and south-frontage-3 in column 3. Authored plaza and path surfaces join the pavement layers, so surface queries, curb cuts, the minimap (SQ landmark) and ground finishes need no new pipeline; entrance connectors drop the raised curb exactly where walkers enter, and a zebra crossing joins the square to the park over the downtown-south avenue. Fountain, pergolas, planters, hedges, trees and bollards are original tile-clipped triangles with simple solid footprints shared by physics and the outdoor-save validator. Benches and signs reuse approved scenery models, six lamps join the F078 knockdown pool inside the existing night budget, and the fountain loop plus both park paths join the resident walk list within the unchanged six-resident cap. No traffic lane, signal, save revision, streaming budget or render pass changes; no events or sports simulation.

### F108 downtown routines

F079 schedules remain the hard upper envelope. The city biases midday admissions toward inbound dining-corridor traffic and dusk pedestrian admissions toward the plaza and diner frontage. Two paved side approaches are reused by the resident system only for dusk admissions; residents can linger briefly on the square without reserving any new actor slots. The diner uses its one existing customer and shop clock with a shorter dusk gap and one occupied booth. Existing visitors complete their routes across phase changes, and already visible residents/vehicles are not removed when the preferred count shrinks at night. No new resident types, traffic lanes, meshes, lighting or streaming limits.

Target-device acceptance: run the normal exterior (not inspection or the actor-free benchmark) on the Pixel 10a at a fixed graphics tier, same camera settings, dry weather and comparable light. After warm-up, record one matched 30-second eastbound boulevard drive past Marlin Tower and one walk from SQ through the pocket park toward WP. Start the F3 performance recording and close F3 while it records. Record p95, p99 and the count of intervals over 33.3 ms for each; repeat the same routes on the previous build where available. Hardware timing and the 30-FPS target are not implied by software-browser correctness tests.

## F015 surfaces and F016 district exteriors

F015 layers asphalt, compacted dirt and flush concrete on the same batched world geometry. Use `surfaceAt` for residency-independent ground material queries; visual paint is not a physics material. The quay and adjacent sidewalk share a continuous pedestrian surface without altering collision height or the coast.

F016 adds fixed-ID landmark lots and a fixed-seed neighborhood. Layout rejects parcels intersecting shoreline, beach, road, sidewalk or an occupied lot. Building art and solid bounds share dimensions and are authored once; the common tile preparation clips visuals and solid walls before publishing them with the essential geometry. Porches and the fuel canopy are open; exterior walls block entry. No interior state or navigation ownership is introduced.

## F017 coastal access

Visual shelves and damp sand follow the authored shoreline. The timber dock uses the existing tile mesh and support plane; rail edges replace the shoreline barrier only across the dock entrance. All other water stays non-walkable. The revised exterior keeps its roads and landmarks; streaming tiles are 40 m by default since D-137, while authored placement stays on the 20 m raster.

## F018 fixed island lighting

The rendering adapter selects a fixed low southwest sun per scene. It shades each tile's existing vertex colors once from triangle orientation, preserving the shared material, geometry ownership and draw count. Actor lights use the same direction. This keeps the visual grade deterministic and avoids a new shadow pass; dynamic shadows and time-of-day changes remain separate features.

## F019 north-up minimap (R044)

The UI uses a static image from authored island geography and building footprints, not a second renderer or a sample of currently resident tiles. World +X maps right and −Z maps up. The walking session projects the interpolated player position with the same bounds; only the marker changes as the player moves. Ending a scene removes its minimap. Vehicle rotation remains F029.

## F020 first registered vegetation (R002,R012,R033,R057,R058)

The world plans seed-derived garden and open-grass placements from immutable island geometry. Conservative model footprints and single-tile ownership make a site independent of tile load order. Tile activation attaches only cosmetic instances; important terrain and collision do not await model downloads. The rendering adapter uses the existing registry to resolve stable IDs for the palm and two static shrubs, owns the decoded templates for those three models, and releases visual instances on tile unload. The scene aborts pending requests and disposes template resources at shutdown. Instancing and the measured district resource budget are F021.

## F021 vegetation batches and resource ownership (R005,R016,R059)

Keep the existing placement, lighting and collision. The rendering adapter derives static GLB parts once per scene from the three approved IDs; the palm's two same-material parts are combined once with their local transforms and vertex attributes intact. A resident tile owns one static `InstancedMesh` per present variant/compatible primitive. Three.js culls each batch using the union of its transformed bounds, trading fine-grained plant culling for fewer submits without dropping visible parts. This does not change the terrain residency radius or insert physics bodies.

A tile releases instance attributes and render objects on eviction, without disposing shared geometry/materials. Stop aborts in-flight loads and clears instances before disposing shared parts. The scene cache is bounded by the three approved vegetation IDs and does not retry missing assets on each tile. Inspection snapshots expose batch count, cached primitive count and instance matrix bytes (allocated payload, not driver memory). Compare those counts on repeated visits and verify cleanup, independently of FPS or full-scene profiling.

## F066 fitted static island models

The world owns registry IDs and fit transforms for selected ranch/shop shells, pumps and dock pieces. Tile meshes keep separable, switchable fallback spans, and collider data never depend on the cosmetic state. House porches, the widened fuel canopy and dock rails remain authored. The renderer takes only the deck geometry at and below the source deck plane so GLB rails do not cross established paths.

Keep one instance per placement referenced by all intersecting resident cells. Unload only when the last reference is removed; dispose per-instance GPU attributes independently of scene-owned shared geometry/materials. Stop aborts requests, releases instances and clears the small scene cache. Unsupported, missing or broken art falls back to original surfaces; skip the ramp whose source is unverified. No new package, physics body, traffic or dynamic animation is added. `?inspect=1&scenery=original` provides the old art at the same camera for comparison.

D-111 groups the opaque repeated shells and trimmed deck runs into one static instance batch per compatible prepared part and shared 20 m placement-grid cell. The key is stable across frame and tile load order; it is not an ownership transfer. Placements retain their references from every overlapped tile and their original transforms, fallback and colliders. Membership changes refresh only the affected batch, whose union bounds are culled by Three.js. Collision, animated/moving assets and optional scenery keep their existing paths. `?scenery-batches=original` disables the grouping without changing other settings; F3 reports main/shadow draw counts separately during recording.

## F022 fixed graphics presets (R021,R059; D-143)

The pause Settings selector is the only player control for graphics quality. Startup uses High unless a valid local preference exists. A manual choice applies to the current scene and carries across sessions, interior transitions and custom-map startup; it is stored separately from progress. Frame cadence and visibility changes no longer affect the selected tier. Inspection uses separate preference storage. A valid explicit URL preset wins at startup for reproducible comparisons, and benchmark and overview starts do not read user preferences. F3 and profiling report the applied tier.

Balanced and Low omit optional details and the sun shadow pass. Low scales the drawing buffer to 75% on both axes without altering viewport size, camera projection or UI. Core scenery and collision use the same path at all qualities. A manual change can still incur rendering setup work on resume.

## F023 nearby ambient litter (R002,R022,R045,R058)

Select deterministic bottle and cup sites near shore and developed land, excluding solid scenery and vegetation. A bounded set is admitted only inside camera ground relevance and close to the player. Separate admission and retention distances avoid churn; speed hysteresis postpones new items while continuing to reclaim out-of-view ones. Balanced and Low remove optional details. A separate scene-local cache holds the two approved models; removing a site frees its instance, and stop aborts and releases the cache. Litter never modifies terrain, paths or colliders.

## F024 common vehicle state (R007,R008,R041)

Vehicle definitions specify medium, registered model ID, metre dimensions and seats. Resident state owns a plain pose and seat occupants without holding Three.js or Rapier objects. Unknown or double assignments are rejected, ordinary release refuses an occupied vehicle, and final disposal may clear it. Consumers must protect occupied vehicles from streaming eviction before enabling entry; F025 contains only unoccupied static vehicles.

## F025 parked vehicle residency (R002,R039)

Use a finite deterministic set of roadside pull-offs that clear travel lanes, walking surfaces, lot approaches, plants and existing scenery. Each bay fits wholly inside a single terrain cell. The tile owns the pavement, visible provisional car, stationary collider and empty vehicle state; swap only the art when its approved model is ready. Low graphics quality never removes collidable cars. Ordinary distant tiles release instances/collision; no traffic or vehicle physics step is added.

## F026 entry and safe exit (R037,R047)

Separate the stationary car collider from the terrain body but retain the same tile owner and model fallback. A nearby reachable empty driver seat can be acquired on an E key edge. While seated no walking capsule or walking input remains, and the occupied tile is protected from eviction. On exit, test the current vehicle pose for dry, resident support and capsule clearance; reject if neither side or end is safe. Restore a fresh walker with no vehicle impulse. No movement strategy is enabled in F026.

## F027 ground-plane arcade driving (R040,R056)

Replace one parked hull with one planar dynamic Rapier chassis on entry. The 60 Hz handling policy consumes collision-resolved velocity and yaw, then commands the next horizontal velocity and yaw rate. Mass scales acceleration and steering response; speed and brake effort reduce turning authority, while powerful turns can induce side slip. Braking precedes reverse; chassis contact/CCD remain Rapier-owned. The original model and fallback follow the interpolated chassis. Keep a relocated car's source bay resident while it is occupied or nearby. On safe low-speed exit, freeze the same chassis at its current position; ordinary faraway tile eviction releases it and the original bay can respawn. Driving uses the existing north-up camera, no suspension, traffic or damage.

## F028 surface traction (R040)

Sample the existing world surface at the chassis center each fixed step, including the convex paved parking-bay footprints. Use separate longitudinal/lateral scales in the driving policy. Dirt is lower than asphalt; grass, sand and wood have provisional factors. Rapier still owns collision and water barriers. Tests compare fixed inputs at points that the actual island classifies as asphalt and dirt. Tire contact patches and tuning from owner playtests remain future refinement.


## F029 shared camera and minimap orientation (R035,R044,R055)

Rendering owns a small engine-independent presentation-heading controller, re-exported through its public entry. Main advances it only after successful fixed physics steps, targeting the occupied chassis facing (including when reversing) or north on foot. Exponential smoothing at a provisional rate of 6 per second follows the shortest angular arc; previous/current headings use the existing clock interpolation. Values settle exactly at the target inside a one-microradian tolerance. The controller is session-local and resets on restart. Walking input keeps its cardinal basis throughout the visual return to north.

The render adapter accepts a plain target and yaw before streaming relevance is computed, keeping pitch, FOV and distance unchanged. Fixed physics steps still require protected collision before advancing; current-frame rotated camera bounds then request terrain before drawing. There is one bounded streaming update per frame. Rendering and minimap consume the same interpolated yaw and actor position. No Three.js or Rapier handle crosses a boundary.

The minimap places the same cached SVG in a clipped 132 m-wide view centered on the interpolated avatar. The image, objective and search markers rotate with the interpolated camera yaw; the player dot stays fixed in the viewport. The full-map dialog always projects to the unrotated island bounds. Arrow input adds a persistent fixed-step orbit offset to the north-up or vehicle heading; exterior walking/swimming axes follow the camera, while vehicle controls are unchanged. The time badge samples the same rendered light phase, not a second clock.


## F030 resident vehicle damage and smoke (R046)

The shared vehicle instance owns immutable damage data and exposes `getDamage()`/`applyImpact(speed)` plus copied snapshot metadata. The pure damage policy holds provisional thresholds (D-061), with bounded monotonic integrity, smoke/disabled flags and a propulsion multiplier. Seat transfer never resets health; resident release and ordinary respawn retain the existing lifetime boundary. Applying damage after release rejects. No renderer or physics handle enters this state.

Physics adds `getDrivingImpact(body)`, a non-consuming read of the most recent fixed step's net planar velocity change and contacted body identities. It samples velocity after all motor/brake commands and before Rapier, then compares collision-resolved velocity afterward; gravity is vertical and planar friction/damping remain zero. Small sustained engine pressure and ordinary braking do not become crashes. Net response is measured once across all tile contact faces. Contact identities are copied local tokens, not Rapier objects. Main applies each vehicle's maximum per-step estimate and transfers impacts to contacted fixed parked cars, including previously driven cars, using mass ratio.

The existing driving policy takes an optional power multiplier (default one). It scales propulsion and power-induced rear slip, preserving both directions of braking, momentum, steering and collision even when the engine is disabled. The existing interaction hint reports a disabled engine; safe-exit checks and occupied residency protection remain authoritative.

Rendering owns a separate bounded damage layer: below 98% integrity, three original dark wear marks and six allocated low-poly smoke puffs per damaged resident car, sharing scene-owned geometries and materials. Poses and smoke time use existing interpolated physics data, with no second update loop. Effects work with registered models or fallback art and remain visible at every graphics tier. Eviction removes instances; scene teardown removes the layer and disposes its shared resources exactly once. Shared model materials and collision geometry are untouched. The inspection-only `start=parking&car=parked:8` selects an existing pickup approach in the main island for repeatable real-collision checks; invalid selections fall back to the existing van approach.


## F031 boat dynamics and dock access (R002,R041,R056)

`world/boating` authors the registered fishing boat, its measured model dimensions, submerged keel datum, berth, supported dock boarding point and finite water limits. `vehicles/boating` is a pure fixed-step water strategy consuming the existing plain motion/input data; it applies thrust and reverse thrust with speed-dependent propeller power, drag and rudder response. Lateral momentum decays gradually instead of following the hull instantly. The existing Rapier adapter retains position/contact/CCD/yaw ownership; locked height and roll/pitch provide stable floating without a wave or buoyancy solver. Shore/deck collision stays authoritative.

Main owns nearby boat actors, their shared seat/lifecycle state, planar hulls, visual handles and four authored water-boundary bodies. The unoccupied boat is moored and fixed. Admission/retention distances are 60/80 m from the berth; occupied ownership survives distance and offscreen changes. Before stepping, the same essential streaming gate protects a 5.2 m neighborhood around the occupied boat, including its rotated hull and next-step motion. Unlike car art, boat art has a standalone removable handle and does not pin an origin terrain tile. Ordinary eviction releases every boat instance/body; the small decoded scenery cache remains scene-owned. Session shutdown releases the actor before physics and graphics.

The render adapter adds `addVehicle(SceneryPlacement, size)`, returns only an idempotent disposable handle, and uses the existing registry-backed scenery layer for water vehicles. An original visible shell remains until model success and follows the same interpolated transform on failure. Actor instance resources release independently of cached model geometry/materials; scene disposal also releases any remaining actor handles. There is no physics-to-rendering dependency or new engine import outside its existing adapter.

E transfers the walker to the vacant seat only near the supported boarding point while the boat is aligned alongside. Dock exit requires berth distance ≤1.1 m, parallel facing within about ten degrees, speed ≤0.45 m/s, yaw rate ≤0.15 rad/s, ready terrain and an unobstructed supported walking capsule. Rails remain closed to walking; the explicit boarding transfer crosses them only at the designated point. Unsafe exit preserves occupancy. F029's camera/minimap consume the same interpolated boat heading and restore cardinal walking on exit. Inspection `start=boat` starts at that point in the main island; it creates no separate world. Tuning and the safe finite-water perimeter are recorded in D-062/P-008; swimming, waves, damage extensions and entry animations remain outside F031.

## F032 interactive prop metadata (R002,R049)

`props/index.ts` owns an immutable, engine-independent catalog of seven reviewed lights, fences and bins. Main validates it against the asset registry before engine startup. Definitions separate authored cuboid half extents and center from model geometry, with mass, friction, restitution, activation impulse, interaction, initial fixed state and unload reset policy. Unknown IDs, unsuitable assets and invalid physical data reject; nested data is copied and frozen. No placement, physics activation or reset execution is introduced; these remain F033/F034.


## F033 vehicle-activated props (R049,R056)

Three stable sites beyond the existing parked:4 grass pull-off use the registered street light, rail fence and wheelie bin. Sites are clear of road/sidewalk/building collision and the current vegetation/scenery plans. Admission occurs within 60 m; at most three actors exist. Once admitted they remain session-owned and collision-protected, including after impacts. Distant eviction/reset is deliberately left to F034. A nine-metre protected terrain neighborhood covers each actor's falling extent; missing collision backpressures the shared fixed clock.

Physics adds plain-token prop creation and activation queries. Fixed cuboids use registry mass, friction, restitution and local center. Rapier contact-force events identify direct dynamic driving-chassis contacts; force times the fixed timestep supplies impulse. Qualifying impulses change the same body to fully dynamic with CCD and gravity, applying bounded transferred momentum above its center of mass to permit toppling. Non-vehicle pressure does not activate props. Provisional transfer is capped at six metres per second of initial impulse per mass; subsequent contacts remain Rapier-resolved. There is no second simulation or movement teleport. Event queues and bodies release with the physics world.

Rendering owns an original cuboid fallback and registered GLB per actor. Height fitting, fence width fitting and light base anchoring retain clear proxy semantics: poles exclude overhead arms; fences use solid simplified bounds. Both model and fallback consume the complete interpolated quaternion, including pitch/roll, and remain at Low quality. Abort and late-decode cleanup release resources on stop. Main owns admission/composition, keeps adapters independent and publishes opt-in actor evidence. `inspect=1&start=props&car=parked:4` selects a supported inspection approach in the main island.


## F034 offscreen prop residency (R042,R050)

The main session admits deterministic prop sites within 60 m or a 20 m margin around the projected ground view. Eviction requires the home, current rigid pose and interpolated pose all to be beyond 76 m and outside the view padded by 26 m. The hysteresis covers tall art and camera turns. Resident props continue protecting terrain under their live pose; release removes the body and collider, frees the visual and drops its scene handle before the next streaming update.

The next admission creates a fixed collider and art at the authored pose, not at the last fallen pose. A nearby player, moved vehicle or displaced prop can defer an overlapping placement; a deferred placement waits until its home leaves the padded view before retrying. No timers, save state, new assets or changes to impact thresholds are required.


## F035/F036 local traffic (R013,R039)

The lane graph derives directed centerlines from the same boulevard, bridge, side-road and paved connector profiles used for the island. Split edges at both axes of the world tile grid, share exact seam vertices, and index physical crossing encounters. These are geometry references, not turn or priority rules. This first population follows through lanes on the boulevard and local roads; connectors are mapped but are not traffic routes yet.

Normal main-world sessions own at most six approved land vehicles after F069, independent of parked cars and seat interaction. The director preselects incoming, offscreen positions using a bounded spatial index; up to two neighborhoods can warm subject to the existing tile budget. Admission checks ground, clearance and ready terrain. Contact-resolved Rapier poses advance each lane cursor at 60 Hz. Simple headway braking reacts to nearby vehicles and the walker; blocked traffic never teleports along its lane. Resident chassis retain collision terrain. When sufficiently distant and outside the projected view, release the body and its model/fallback instance. Parked, traffic and boat art share reusable scene caches while each instance has separate disposal. Inspection at `?inspect=1&start=traffic` runs the same population; other focused inspections and the historical F013 benchmark retain their prior workload.


## F037 intersection behavior (R013)

The junction planner groups the existing connector encounters by road corridor and combines neighboring conflict zones with insufficient stopping room between them. Through traffic and four verified paved right-turn trips share those zones. Turn paths are sampled from tangent-connected cubic curves and remain on the existing island. Traffic still uses actual Rapier positions, not snapped route poses. There are no traffic lights or left-turn rules yet.

Each conflict zone grants one vehicle passage at a time. Through traffic normally has priority; a bounded preference for older eligible requests breaks starvation. Vehicles behind the head of a queue cannot reserve through it. Admission requires room beyond the turn and a grant can be withdrawn if the exit closes before entry. Once inside, the same car keeps ownership until its rear clears or it leaves the session. Physical braking and ordinary collision remain separate. `?inspect=1&start=junction` stages two actual cars on the northeast authored crossing to verify the waiting vehicle's identity, release and turn.

## F038/F039 local sidewalk residents (R002,R014,R051)

Use the same longitudinal sidewalk profiles as the island mesh, split at asphalt or unsupported gaps. Arc-distance samples span tile seams; nearby walkers patrol within one concrete run, reverse at its ends, and wait rather than crossing traffic or entering unloaded terrain. Candidates use a small spatial index and only spawn offscreen on ready terrain, with up to six active residents and at most one per concrete run. Distance plus an offscreen margin releases old actors. A proximity check yields to walkers, occupied vehicles, approaching traffic and displaced props; these first NPCs are not rigid gameplay bodies.

The animated renderer fetches the approved resident once per active scene, clones independent skinned poses with shared geometry/materials, and uses the existing Idle/Walk/Run clips while simulation owns root motion. An authored-size capsule replaces missing art. Fixed-step walkers occasionally jog, pause when blocked or turning, and do not use phones or benches yet. The inspection start is `?inspect=1&start=pedestrians&backend=webgl2`; unrelated inspection routes and the historical performance workload remain stable.

## F041 sun shadows (R003,R019,R061, D-071)

The fixed 22° southwest sun gains one shadow pass shared by every receiver: one directional light, one shadow node and one fitted map. The ortho window fits the projected visible ground each frame on a fixed texel lattice (2048×1024, 3.5 cm texels that widen rather than clip, whole-texel centre snapping), and the camera's depth range reaches casters up to 26 m off-screen toward the sun, so long palm and building shadows enter view without enlarging the map. Casters are ordinary `castShadow` meshes; streamed caster tiles join the relevance list nearest-first under the existing streaming budget (16 tiles at the 40 m default).

Terrain stays unlit with baked vertex colors. A per-vertex `sunFacing` attribute packs the F018 sun exposure (plus a water grade), and a TSL grade in the material's `outputNode` multiplies out exactly the baked direct-sun term times shadow visibility, so shadowed ground loses only direct sun and sun-turned-away surfaces are never darkened twice. Custom terrain shading must stay in the output hook because the engine's shadow pass borrows a caster's `colorNode` alpha; putting the lookup in `colorNode` samples the shadow map while rendering into it. Lit materials (vegetation, scenery, props, residents, vehicles) receive through the shared node with a small world-space lookup lift instead of a normal bias the unlit terrain lacks. The pass runs at High quality only; Balanced/Low compile it out entirely, and `&shadows=original` restores the unshadowed reference for comparisons. F041 remains in progress until the owner records laptop performance against the provisional budget in D-071. F094 adds procedural ground variation in the same output hook (`rendering/ground.ts`, next to the F091 water node): world-space value noise at two scales tints grass/sand/dirt/asphalt/concrete by finish id under the day/night grade, fine grain fades with camera distance, and quality tiers scale it (High both, Balanced large only, Low flat) with no image asset or extra pass.

## F042 swimming and open-water transfers (R006,R037,R041, D-073)

The existing player controller owns walking/swimming state and receives world predicates and readiness callbacks from main. Swimming uses normalized cardinal input at 2 m/s, ignores sprint, and requests adapter-owned flotation at center y=0.35 m. Physics disables character gravity while swimming and drives bounded vertical velocity toward that height, preserving real capsule contacts and fixed-step interpolation. A shore candidate 0.8 m ahead requires natural land, ready terrain, at-grade support, a clear capsule and an unobstructed horizontal capsule sweep. Create its new walking body before releasing the swimming body. If landing is unavailable, stop before entering dry ground rather than moving below it.

World geometry retains quay/dock rails and bridge-end barriers. Natural-coast barriers become separate vehicle-only tile meshes. Physics creates them with membership 4 and a filter excluding character membership 2; terrain and other actors retain ordinary groups. Character clearance/support/sweep queries use the same group policy. Tile activation rolls back either collider on failure, unload releases both, and diagnostics draw their combined outlines. Main revision 6 retains the seed and 20 m grid. Four finite-water walls are session-owned, independent of boat admission; disposal still frees the complete physics world.

Boat interaction prefers the prior supported dock exit. Otherwise the existing pose-based side/end candidates must have a complete water footprint inside the finite bounds, ready tiles and an unoccupied capsule volume. Reject speed above 0.45 m/s or yaw rate above 0.15 rad/s without vacating the driver. A successful transfer freezes the same hull and creates a swimmer; reachable swimmers can reboard the nearly stopped hull. Distant release considers both the berth and live hull position plus visibility, preserving an offshore boat while its swimmer remains near it. The scene uses the same camera, minimap, player model cache and resource owners. Player art receives an optional swimming flag for a prone rig/capsule pose; the collider stays upright. No engine handles cross the adapter boundary.

## F047 local shoreline wildlife (R002,R004, D-077)

Two owned patrols follow authored dry ground above the outer beach waterline. The plain-data wildlife controller limits residence to one crab and one crocodile, gates positions on resident tiles and evicts distant off-screen actors. It creates no colliders and does not request tiles. The rendering adapter lazily caches one approved GLB per species and requires its configured `Walk Sideways` or `Walk` clip. It crossfades to `Idle` when present; the trimmed crab holds and resumes its walk pose through patrol pauses (D-126). Independent cloned rigs and mixers release when evicted. Failed art omits only that decorative model. The session frees cached geometry, materials and skeletons. The benchmark and existing inspection modes stay unchanged; `?inspect=1&start=wildlife` opens beside both patrols in the main island.

## F049 stepped day and night (R043, D-079)

The scene owns one render-clock origin and samples four 120-second presets. The final two seconds of each phase ease both palettes and the normalized light direction; the 118-second holds reuse the same sample and the 480-second wrap is continuous. The one directional light becomes the weaker, cooler moon at night; hemisphere light and the background follow the same sample. No additional light, renderer, sky geometry, collision or simulation clock is added. Inspection can pin a phase or start the renderer clock at a selected second.

F078 night lighting (D-120) derives a nightFactor from the same sample (1 only in the night phase, fading over the existing transitions) and owns it in `src/rendering/night-lights.ts`. Terrain/buildings keep unlit vertex-color materials, so a capped pool of real spot/point lights (High 5 spots + 4 brake + 4 lamp points, Balanced 3/2/2, Low none) brightens standard-material actors/objects, only the player headlight casts shadows, and additive ground-glow decals fake light pools on asphalt. Lit windows are a surface-finish id chosen deterministically per pane (~60%) and bypass the night grade in the terrain shader. Street lights are knockdown props placed by `src/world/street-lights.ts` (dense boulevard, sparse local) and streamed with the interactive props; a knocked-over lamp goes dark.

On the time-of-day path, each streamed surface records its triangle facing and below-grade flag once. The existing per-face palette and procedural finish remain in place. Shared TSL parameters compute the sun-facing term per vertex and modulate the direct term by the shared shadow visibility per pixel in the output hook. Airfield markings share the dynamic grade; lit models follow the same directional and hemisphere lights. No tile rebake, buffer upload or shader recompile is driven by the time changes. The fixed inspection/benchmark path retains the historical F018/F041 bake and automatic shadow cadence.

High reuses one directional shadow map across all four phases. The projection retains a padded ground window until the view leaves it, and refreshes immediately for light direction, window, tile residency and quality changes. Between changes it redraws no more often than every 32 ms to follow moving actors and asynchronously replaced art. Streamed caster relevance still follows the light direction and uses the existing 26 m reach and the streaming budget cap; Balanced/Low omit the shadow lookup. Frame-time effects on integrated graphics are unverified.

D-112 adds an F3 recording-only statistic for frames with an observed shadow submission. It distinguishes a timed interval-only request from invalidation/refit and from an observed pass without a timed request (such as the automatic path). The interval-only count bounds the candidates for a future unchanged-map audit; animated/moving casters may still change an interval-only map. Cadence, fitting, visibility and quality are unchanged.

## F050 solid pedestrian reactions (R018,R051, D-080)

The resident lifecycle owns a solid kinematic capsule per ready actor; the Rapier adapter detects actual walker contact and shortens the capsule during the prone/recovery window. Movement checks supported ready land and clearance, and tiles beneath resident bodies join the protected set until eviction. Sweeps, collision ownership and the procedural visual are separate: the same render pose drives the resident rig and fallback. An approaching vehicle uses a bounded forward footprint and a sidewalk check; passing in a separate lane or receding alone does not trigger a response. Normal walking and occasional jogging remain on the existing concrete routes.

## F051 occupied-car ownership transfer (R047,R018, D-081)

Traffic exclusively owns each AI chassis, its visual and reservations until a checked handoff. Main first prepares the seat record and a supported driver landing; traffic revalidates reach, motion and taxi reservations, then detaches the same body and visual from its own map and releases lane/junction control. The player-controlled car session retains those handles, uses the existing driving and exit contracts, and releases only distant off-screen unoccupied adopted cars or the session on stop. One driver art path eases from the cabin to the safe landing, then reuses F050's fall/get-up/run; the contact capsule is anchored at the landing and does not sweep through the car. Taxi service still owns any active stop or passenger. Parked-car tile ownership is unchanged.

## F052 player loadout and pointer actions (R052, D-082)

Combat input owns the Q wheel and pointer buttons independently of keyboard vehicle and map ownership. The renderer projects a client pointer through the existing camera to the ground plane; player yaw follows that heading when the pistol is available on foot, while movement remains screen-aligned. Fixed steps consume one queued click, choose an arcade spread within the relevant stance, and ask the physics adapter for the first solid segment hit. The held right button selects the narrower spread and reduced walking pace. Only existing interactive scenery receives a game impulse; neither people nor cars receive shot damage. Snowballs follow a short gravity-shaped visual arc with fixed-step collision and burst, not a new resident physics body. Capped visual pools own trace, snow and impact resources. Benchmark and overview omit the loadout entirely.

## F053 player health and minimap footer (R044,R052, D-083)

A plain session health record owns maximum and current HP independently of the Rapier walker and seat occupancy. The composition root derives bounded losses from real vehicle contact on foot or measured post-contact chassis velocity changes in a driven car, with a short fixed-step cooldown. Vehicle damage continues through its own separate record. The noninteractive meter attaches beneath the existing responsive minimap, leaving the clicked area scoped to the map and its full dialog native. Teardown removes the view, and a fresh scene restores full HP. This slice does not change player ownership when HP reaches zero.

## F054 response and search (R052, D-084)

The fixed-step composition root reports accepted aircraft/car transfers, first-hit combat results and actual player chassis contact that triggers the existing resident fall. It never reacts to a key press, attempted transfer, near miss or prompt alone. The Rapier port returns plain body identities and segment hit positions. Civilian witnesses are checked before the displaced driver actor becomes active.

The bounded response adapter owns one dynamic cruiser and one ground officer, with a lazy route index derived from authored paved lanes and crossings. It selects off-camera route approaches, leases ready collision footprints from existing streaming and uses the resident animation rig with an original cap and badge. The cruiser routes to reachable pavement, and the officer can use short dry-ground detours. Neither queries the hidden player for navigation: use the frozen incident or last observed position. Separate actor/target exclusions for Rapier segment queries prevent self-blocking. At most two sampled cone fans reuse packed vertex buffers, and do not request additional real lights or shadow maps. Offscreen eviction and stop release bodies, meshes and rig ownership. The fixed benchmark, overview and existing deterministic inspections do not enable police; opt into the latter with `&police=1`.

## F043 sport motorcycle (R007,R018,R037,R040,R042, D-086)

The parking planner appends one full-scale single-seat original sport bike (`parked:11`) near the existing northern local road, facing east toward the harbor neighborhood. Existing car sites and the ordinary traffic catalog remain unchanged. The main composition root selects the motorcycle's independent fixed-step policy by definition ID. It consumes Rapier's actual velocity and yaw, with separate acceleration, drag, braking, slow reverse, responsive steering and a traction-scaled lateral acceleration limit. The existing surface classifier, impact damage, health, camera/minimap, supported exits and occupied-origin tile protection remain authoritative. A 260 kg proxy includes the rider as provisional arcade tuning; no suspension or balance solver is introduced.

Rendering accepts an additive optional visual lean on its existing vehicle port and an optional riding pose on the player gait. A bounded bank derived from actual forward velocity and yaw rate changes only art. The chassis stays upright and narrow with CCD. The original model's -Z front is normalized to the vehicle adapter's +Z once during decoding. The existing resident rig receives a reversible knee/arm/torso overlay while riding; no second animation loop or new assets. The compressed rider capsule and vehicle shell remain usable when models fail. Visuals, bodies and tile resources follow the existing parked/driven ownership and cleanup. `?inspect=1&start=motorcycle` places the walker at the actual bay's sidewalk approach in the main island.

## F068 working traffic signals (R013,R020,R045, D-087)

The pure traffic signal module owns eight heads at the existing x≈218 and x≈301 boulevard crossings. It derives grouped roadside heads and stop lines from actual junction gates, adding the otherwise unused opposite connector approaches from the lane graph. Grass-verge placement rejects pavement, sidewalks and building footprints. No road, lane, world grid, traffic cap or vehicle collider changes. The stop bars sit 2.9 m ahead of the existing center stop position, retaining bumper clearance.

Each fixed-step session owns two bounded phase clocks: side green 8 s, amber 2 s, all-red at least 1 s, main green 12 s, amber 2 s, all-red at least 1 s. Green only permits a reservation request; the existing clear-exit and head-of-line conditions remain mandatory. The junction control accepts an injected permission predicate and a plain optional movement/commit margin. A lit approach commits at its center stop position (3.4 m before the conflict entry), conservatively before the longest chassis nose enters; amber/red withdraws earlier grants but preserves committed owners through rear clearance. The next green waits if the all-red interval still has an owner. Unsignalized gates retain the prior priority and 2 m commitment threshold. Taxi, takeover and actor release preserve their existing ownership, and teardown clears reservations.

Main enables signals during ordinary play, omits them from the historical benchmark and existing inspection workloads, and offers `start=signals` or explicit `signals=1` on a traffic-enabled inspection. The dedicated start places the walker on the clear median and stages three existing chassis on the real island, using a 65 m inspection follow distance to frame the junction; it creates no separate world. Signals use the same fixed clock and collision backpressure as traffic. Main admits visual heads only near the player/view and on ready terrain, without requesting extra tiles or changing signal timing.

The render adapter owns one signal layer and one registry-backed cache for `traffic-light-5e5ae6`. A head owns its model instance, original fallback pole, three shared-material unlit lamps, a small top indicator and stop-line instances. Original static lens colors are darkened only in the decoded private template; shipped GLB bytes and credits remain unchanged. No real lights or shadow maps are added. All quality tiers retain functional signal art. Eviction removes instances/lines, and stop aborts and releases model/cache and shared geometry/material resources. The plain optional signal port and diagnostic snapshot expose no engine handles. Poles are decorative verge scenery; no new knockdown bodies or police offenses are introduced.

## F055 audio integration (R053, D-090)

A scene-owned audio session gates playback on a trusted gesture, lazily loads registered clips, bounds concurrent one-shots/loops and owns mute, volume, pause and disposal. Stop pauses media, removes sources/listeners and releases WebAudio voices. Ambience selects coast/town/night/rain loops from the current world; doors, engine startup and selected weapon cues use reviewed media. No audio state crosses into physics or rendering, and the benchmark omits this session.

Player motion triggers surface-dependent procedural contacts from gait phase (Walk .05/.55 at 1.08×, Run .105/.605). The police siren is a distance/pan-controlled synth with a 30 m cutoff; crash and prop impacts synthesize material and intensity. The old three WAVs and unused media-loop playback-rate control were removed in D-121. The reserve reload/explosion and multi-impact recordings stay inventoried.

## F076 dynamic engine sound (R053, D-109)

The same audio session owns procedural WebAudio engine voices next to the HTML clips, so unlock, mute, volume, pause and scene disposal apply to both. A pure gearbox model (`src/audio/engine-model.ts`) turns signed speed and pedal input into gear, rpm, load, shift and pop events with hysteresis, shift cooldown, kickdown, brake-dependent earlier downshifts (revs jump up, then fall with road speed), a rev limiter and idle wobble; it allocates nothing per step. The synth (`src/audio/engine-voice.ts`) derives the four-stroke firing frequency from rpm and cylinder count, then buries detuned/inharmonic partials under intake/exhaust noise, fixed exhaust formants, mild load-driven waveshaping and pitch/level cycle jitter after owner listening found a clean harmonic stack too keyboard-like; load drives gain, filter cutoff, noise and drive. The player voice starts with the existing startup clip, idles until exit or disabling damage, and updates parameters at 30 Hz with smoothing. Traffic residency exposes a lightweight identity/pose/speed feed; the session keeps at most three simplified single-oscillator-plus-noise voices for the nearest cars within 45 m, refreshed at 10 Hz from the composition root, with distance/speed gain and a stateless rpm approximation instead of per-car gearbox state. Pops/bangs are limited to the sport-bike and pickup profiles. No audio state crosses into physics or rendering contracts, and benchmark/overview scenes still construct no audio session.

## F095 supplied player engine audio (R020,R053, D-128)

The F076 gearbox and NPC synth remain. Default player playback now uses the supplied Rally mixer in `sample-engine.ts`, connected to the existing session context/master rather than creating a second context. The 16 registered files load after unlock and first vehicle use, decode once per scene and are reused across vehicle changes. Each active player vehicle owns ten crossfaded RPM loops plus turbo/whine layers and bounded gear/blow-off/pop one-shots. Road gearbox RPM is normalized from each profile's idle/redline to 1500–7200 sample RPM; reversing retains the gearbox's signed gear. Craft map the existing engine-load signal into that range without artificial gear shifts. Hull/wind layers remain separate, with legacy craft engine oscillators/starter disabled. Tires, horns and NPC voice selection/synthesis are unchanged.

Vehicle exit/switch immediately stops and disconnects the sample voice. Scene disposal aborts pending requests, invalidates late decoding, releases cached buffers and closes the shared context. Mute/volume/pause use the existing master and context suspension. A loading failure is visible in inspection diagnostics (`audio.engineError`) with no silent legacy fallback. `createAudioSession({ playerEngineMode: 'legacy' })` retains the old player path for comparison until owner listening acceptance; ordinary gameplay selects samples. D-128 records owner-confirmed provider permission and hashes, distinct from the original CC0 audio catalog. One recording set currently serves every player vehicle; no independently recorded boat/rotor timbres or target-device performance result is claimed.

## F057/F058 startup wallet and delivery (R030,R054; D-093,D-094)

Plain gameplay state owns whole-dollar cash and a one-time credited-ID set, plus a bounded notice advanced on the fixed clock. The delivery state machine consumes immutable-style copies of authored pickup/dropoff definitions and a typed reward port. One current offer or active objective is exposed at a time; cancellation returns to the same offer. An accepted handoff finishes only after the wallet credits the registered completion ID. Both owners are recreated when a scene starts; no browser storage or external service is used.

The composition root alone checks on-foot interaction, streamed endpoint readiness and a short Rapier sight segment before consuming E. Existing vehicle/boat/taxi interaction is the fallback elsewhere. The HUD, 3D ring/diamond and two DOM map markers project the same objective and release with their existing owners. No extra physics object, tile pin, render loop or asset download. The fixed benchmark, overview and older inspections are unchanged; `?inspect=1&start=delivery&missions=1` starts by the real pickup.

## F059 repeatable vehicle contracts (R030,R054; D-095)

The contract owns one selected site and then the plain ID of the actual accepted driver chassis. Main anchors offers to vacant parked sites, suppresses new offers while another mission is active, and uses existing seat actions for acquisition and handoff. Completion requires the assigned body, the authored off-lane region, a stopped chassis and a successful ordinary safe exit. Lost body identity or disabled damage state ends the attempt without credit; cancellation and completion do not take ownership of physics or move a car. Distant parking restoration remains the normal streaming lifecycle. Fixed-step serials keep wallet credits distinct across valid attempts even when a route repeats. Reuse HUD, map and one world marker; no new body, render loop, streaming reservation or benchmark actor.

## F087 supermarket delivery jobs (R009,R045,R068; D-123)

The F058 delivery state machine now rotates six authored supermarket routes instead of ending after one parcel. Plain gameplay state owns the offer index, elapsed job time on the fixed clock, a per-completion serial for unique wallet credits, and the set of routes completed at least once; par time and speed bonus are pure functions of the route. The HUD projects destination, base pay, bonus and countdown from the same objective that drives the world marker and both maps, so no new render or physics object exists. The composition root still gates pickup/handover to on-foot interaction and steps the timer; vehicle jobs and the active delivery stay mutually exclusive as before. Save compatibility is unchanged: balance and completed-route IDs persist, the active job does not.

## F091 Water visual rework (R003,R004,R019,R070)

Island water stays flat vertex-colored terrain below grade; the rework is one fragment node (`rendering/water.ts`) shared by both terrain materials in the existing output hook, after the day/night grade and before atmosphere fog. The per-vertex `terrainWater` attribute now encodes normalized depth (0 dry, harbor ~0.6, shallows ~0.87, shelf 1) instead of a flag, driving a shallows-to-shelf tint ramp and shallow foam crests. Two crossing sine wave trains animate brightness, a sharp power of the fine train adds sun/moon glitter tinted by the phase beam (strongest at dawn/dusk, subtle at midday and night), and precipitation adds fine stipple while damping glitter. Detail is a tier uniform: High full, Balanced reduced amplitude, Low depth ramp only; reduced motion freezes time. No new mesh, texture, render pass, light, shadow or collision change; boating, swimming and fishing keep their heights and rules. The graphics RFC (issue #50) is referenced, not implemented. Owner visual acceptance and Pixel 10a frame cost remain open.

## F092 Promenade (R004,R011,R045,R070)

Two authored concrete bands form the promenade: an oceanfront walk along the inland beach edge from the south beach pocket to the east cove with spurs to the outer-south road, and a widened harbor quay walk with railing past the pier and charter landing. Both join the pedestrian-walk list so residents stroll them, furniture reuses approved bench/sign models, planters and bollards are tile-clipped island solids, and lamps are F078 knockdown street-light sites inside the existing night budget. No new render pass, light, shadow or resident budget.

## F090 Beach life (R004,R045,R067)

Two authored beach pockets sample the real shoreline instead of introducing new terrain. A single resident fixed-ambient scene may own three rig handles and one static, vertex-colored beach-fixture batch with striped umbrellas and towels. Dry daytime admits three visitors; twilight admits two, night admits one, and rain admits one sheltered guest or none at night. Rain hysteresis avoids rapid changes at a shower's edge. Retired visitor handles release independently while the furnishings stay until ordinary scene eviction. No new colliders, dependencies, assets, tile requests or resident budgets.

## F088 Player fishing (R004,R018,R069)

The original island has two dry walking spots with validated positions in adjacent water. Cast, waiting, bite, caught and missed states advance on outdoor fixed steps. Input at a bite records one catch in the optional V1 save field; walking away or leaving the on-foot context cancels the action. The renderer owns one temporary rod, bobber, line and fish visual tied to the active player cast. Touch reuses the context button. F070 keeps its own NPC art and simulation.

## F073 tropical showers (R063,R053)

The playthrough stores elapsed simulated outdoor time. A pure sampler produces separate precipitation and asphalt wetness; both pause while an interior context is active. The renderer reuses one bounded camera-local line buffer and an asphalt finish uniform, with no terrain rebuild, physics material changes or reflection pass. The player road-vehicle solver samples wetness only for its asphalt factors. The existing outdoor audio session admits one rain loop only after input unlock and precipitation, updates its gain, and releases it as rain ends or the scene closes. Profile benchmark remains dry and does not construct the rain layer. Explicit inspection presets produce repeatable reference shots.

D-139 extends the same outdoor clock with a separate cosmetic water envelope and a per-shower seed. Random spots are stable in world space within each shower, and the same terrain output shades a thin film along the authored boulevard edges. Wet pixels beyond the quality-tier radius skip the effect: 36 m High, 31 m Balanced, 25 m Low, eased over the last 6 m. A signed ribbon-distance attribute aligns runoff with both roads without adding decals, meshes, reflections, contacts, or a new pass. The water holds 30 outdoor seconds, then fades for three independently of road drying. Reduced motion freezes the flowing highlight. No new saved fields.

The separate SSR experiment is opt-in via `?quality=high&reflections=fast`. For a repeatable scene add `inspect=1&start=crossing&time=day&weather=drying`. Native WebGPU only: use one byte MRT attachment for normals plus existing puddle coverage; keep the beauty/depth pass and run the Three r187 mirror SSR at half width/height, quality .125, blur quality 1, max distance 8 m. The existing SSR addon runs without the demo's temporal history, recurrent denoiser or temporal anti-aliasing. A full-resolution coverage gate keeps the result off dry pixels. Dry frames, lower tiers and WebGL 2 draw the regular puddle finish without the postprocess. The optional module is loaded only for the opted-in backend, and its render targets are released on scene teardown. The direct-render GPU timing fields cannot time the SSR pipeline. Independently of SSR, the shared terrain output adds a small procedural sky gradient to wet pixels using view elevation, weather and the four light phases. The SSR compositor uses the main camera matrices and the same mask/gradient to hand off from sky to a screen-space hit. Missing hits, screen borders, WebGL 2 and disabled SSR keep the procedural sky; there are no clouds, texture assets or separate sky renders.

## F089 Fog and thunder (R043,R063,R070)

The F073 outdoor clock schedules eased fog episodes and a single lightning pulse in a subset of showers. A delayed rising edge starts a capped procedural thunder voice on the existing mixer. Paused and indoor play do not advance the schedule. The fog and flash share stable shader uniforms on the outdoor scene, including the custom terrain output, without a new render pass. The atmosphere's center, tint, density, far-distance and flash uniforms belong to the shared render group: the pinned renderer may skip object-group refreshes on unchanged ordinary/static-instanced materials, which otherwise retain old fog values. A pixel fixture verifies activation, moving focus, fog clearing and flash/reduced-motion changes without moving those meshes. The fog leaves 12 m around the player clear and respects graphics tier; reduced motion suppresses the flash without changing rain, fog or audio timing.

## F082 Fuel and station service (R007,R045,R068)

Only player-controlled road chassis consume fuel, using resolved travel distance rather than idle time. Low and empty indicators are independent of damage. Empty fuel limits propulsion without disabling steering, braking or exit. A stopped car can confirm a priced offer from the widened bay at either pump or use emergency recovery when it cannot afford the minimum. The canopy is authored separately from the pumps and columns. Tile-clipped roof pieces share one cutaway state with a small edge hysteresis, switching to a translucent material while the player is underneath and restoring the opaque shadow caster upon exit. Neither setting changes collision.

Fuel is stored as a validated optional normalized fraction on a stored garage record. Older records and new purchases begin full; traffic, unowned cars and other vehicle media do not add persistent fuel state.

## F083 Dealership and durable ownership (R007,R045,R062,R068)

Suncoast Motors is a single shared scenic fixture referenced by every intersecting tile. Its glass showroom and fenced forecourt include ten fixed display vehicles; they are collidable props rather than player-enterable inventory actors. A walk-in entrance and street-facing gate stay open. A confirmed affordable purchase issues one validated dealership source into the existing one-slot garage, never replacing an existing checkout or stored car. Payment and ownership commit once. A purchased title survives reload or normal outdoor eviction; no checked-out actor is loaded alongside the stored record. Existing non-dealer garage behavior is unchanged.

## F084 Charter pier and private boat access (R004,R041,R068)

The charter landing and finger pier extend the old public dock. Tile-clipped decks and rail colliders share the island geometry. The catalog counter is a nearby streamed fixed fixture. The second, distinct-colored boat uses the established stationary/occupied planar hull, one driver, supported deck stand and open-water transfer rules. Both boats have a separate berth and admit/evict independently; only the private boat checks the charter ledger. The public boat remains free. Touch reuses the gas/reverse buttons, steering stick and context exit rather than introducing a separate movement policy.

A confirmed $350 purchase or $60 rental changes one validated optional V1 save field together with the wallet debit. Rented access remains until the boat is stopped and aligned next to the correct boarding area and the player returns the rental at the counter. No refund, timer or second purchase while the berth is allocated. Saved ownership or rental restores access at the private berth, not live physics pose. Neither mode uses the garage slot.

## F085 Coastal lighthouse (R004,R011,R069)

The island authors a dedicated terrace, diagonal sidewalk connection, clipped tower art and a solid base. The beam belongs to the terrain tile containing the lantern and releases with its final handle. It follows the F078 night factor and graphics tier, using one rotating, shadowless additive mesh with a procedural falloff rather than a second lighting or shadow pass.

## F086 Small airport (R008,R011,R069)

Palm Field is authored in runway-local coordinates south of the F045 strip and tile-clipped with the island geometry, so tower, hangar, terminal, fence and windsock stream and collide like the lighthouse. Apron and taxiway are authored concrete surfaces; markings (numbers 11/29, touchdown bars, taxiway centerline, parking boxes) join the batched airfield layer. The parked plane is a non-enterable display lease with a fixed hull, like the dealership cars; the flyable aircraft, their spawns and the plane ground-roll rules are unchanged. Night edge/threshold lights, floodlight glow and the tower beacon are emissive/additive art inside the F078 budget, resident while any airport tile is, with no extra real lights or shadow pass.

## F074 checkpoint and pause ownership (R064,R053,R062)

The composition root owns the save adapter, playthrough snapshot and versioned plain data. Wallet debits/credits and garage state changes mark a checkpoint dirty; commit after the fixed-step action finishes so reward amounts and completion flags reach browser storage together. Capture eligible exterior positions at a five-second cadence and at lifecycle boundaries. Startup filters world revision, bounds, water and solid building footprints, then checks the streamed arrival with Rapier. A rejected place falls back to the normal player spawn without discarding cash, completion state or the stored car. Position restore never deserializes a collider, mission attempt or live vehicle. The progress key and audio-preferences key are independent.

A single native modal owns Escape and focus when the map, weapon wheel and workshop do not already own input. Entering pause resets held inputs and the fixed-step clock; outer and interior frame loops do not advance simulation while paused. Outdoor voices pause without recreation, then resume at the chosen volume. Title-screen Exit disposes the active context; reset deletes the progress key only after a separate confirmation and then returns to the title, with no trailing write of the old session.

## F096 audio category settings (R053,R064, D-129)

`audio/settings.ts` defines the shared immutable settings shape for the menu, mixer and audio preference storage: master volume/mute plus footsteps, engines, siren and shots, each normalized to 0–1. Missing or invalid category fields default individually to 1, preserving older master settings and the previous mix. The Escape Settings screen adds four labeled native sliders beneath Volume. Root-owned updates persist on input, apply to the active scene and survive reload/context changes. Inspection-only master controls also retain category values. Game progress/reset formats and storage keys are unchanged.

The scene mixer lazily creates footsteps, engines and siren gain buses feeding its existing master. Sample and retained legacy player engines, traffic voices and craft audio share Engines; contacts use Footsteps and police wail uses Siren. HTML gunShot playback multiplies the Shots level, and the startup clip uses Engines, including voices already playing. Other media, impacts, horns, tires and ambience keep the master only. Master mute/pause stays authoritative, category changes do not unlock playback, and all category buses disconnect on disposal. Defaults add no mix change. F095's owner listening gate and legacy deletion approval remain separate.

## F064 initial touch adapter (R027,R035,R044)

The composition root enables touch HUDs by primary pointer capability, not user-agent identity. Native pointer capture owns separate stick/button IDs and a one-shot interaction queue; suspending gameplay, cancellation, visibility, resize and context replacement clear the holds. The existing fixed-step input consumers take optional analog movement axes, with keyboard digital axes remaining the fallback. Right-side pedals reuse the same car throttle/brake semantics, and the pause button invokes the same native modal as Escape. Interior contexts own an independent short-lived walking touch layer. Layout changes are scoped to the touch host; the desktop map, keyboard and graphics path do not change.

### F105 downtown storefronts

Sunline Diner and Paradise Records use the reserved F102 civic-retail lots. The outside walls, original signage and planters are clipped into ordinary island tiles; the sidewalk connectors and solid footprints share the existing surface and collider pipelines. Only lightweight door metadata stays resident. Once the player enters, the scene builds the room on demand and instances dense visual boxes in one mesh; solid room boxes remain independent physics objects. F077's local retail lifecycle supplies at most one staff member and one visitor per room without expanding the exterior admission budget. Leaving releases the room, colliders and cast through the existing context transition. No shop purchases or licensed recordings are introduced.

### F106 public parking deck

The deck puts two elevations and two separate ramp meshes on the reserved southern parcel. The static visual and collision geometry are independently clipped into normal tiles. The upper slab's camera cutaway changes visibility only, not the underlying Rapier triangles. Road cars continue using the upright arcade chassis: within the parking zone the car ramp selects its support height and keeps the lower aisle independent from the upper deck. Exiting above ground probes for clearance at that floor, without changing ordinary road exits. Local saves still record safe ground-level checkpoints; elevated positions never substitute an unchecked point directly below. This is public free roam, not the player garage or stored vehicle ownership.

### F107 downtown waterfront

The F104 south park exit extends across a marked, curb-cut crossing without changing the existing asphalt or traffic lanes. The paved parkway reaches a coastal promenade and a timber lookout on the existing second-island shoreline; the landings follow the exact coastline breaks. Only the over-water deck adds grade support, avoiding duplicate land colliders. Handrails, planters and furniture share tile-clipped geometry and collision. The promenade art uses the existing night window finish for lanterns without dynamic lights or extra render passes. Both promenade tips retain natural beach access; no harbor services, boat mechanics, saved-world revision or resident budgets change.

## F110 construction sites (R011,R045,R075)

Two authored parcels own their ground layers, fence and fixture solids, and inspection points. The rural entrance ends before the public sidewalk and the city gate sits behind it. Original frame, hoarding, lumber, pipe rack and cabin geometry is clipped into existing island tiles, with no second terrain pass. The follow-up adds mixed soil finishes, bounded rubble cores and a static 18.55 m downtown crane. Its mast and ballast base have one solid footprint; the jib, ties, hook and cab are scenic and stay inside the worksite. The scenery cache owns reviewed forklift, barrier and arm placements. The arm is static and belongs to a private loading bay. The existing tile-gated decorative rig pool admits one short worker patrol per site; the live cap, ordinary pedestrian and traffic caps, models, packages and save format are unchanged. `?inspect=1&start=construction-city` and `start=construction-rural` show the normal world near each gate, not a performance benchmark.

## F112 served bus stops (R011,R045,R075)

Four authored stop bindings share the existing map and terrain paint paths. All 14 shelter meshes sit on separate ground-level pads beyond the raised sidewalk, aligned with the road; the two former bridge shelters use island-side verges. These scenery coordinates do not change the bus stop target or the public walking path. Boarding-side alignment uses the curbward side of one directed lane and the stop planner rejects endpoints and junction conflicts. D-138 shelters without safe clearance remain scenic. The offscreen admission index can favor a suitable existing traffic slot near an upcoming serviced stop, without increasing the cap, bypassing normal clearances or creating a special lane. Buses stay on their through lane. The traffic director installs a finite approach, 3.8-second dwell and release policy per qualifying bus. Real contact-resolved progress and measured speed gate arrival. A missed, obstructed or displaced stop cannot latch indefinitely. Existing headway and junction policies remain active on departure. Inspection starts `bus-boulevard` and `bus-downtown` use the real lane and the same production controller, not an FPS benchmark.
