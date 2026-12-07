# Technical architecture — proposed baseline

## Constraints
TypeScript, Three.js, desktop web first, no required hosted game server. Long-term modularity, clear ownership and stable interfaces are primary goals. Do not select additional dependencies or framework versions without recording the rationale and checking current compatibility.

## Proposed module boundaries
- `core`: lifecycle, clock, fixed-step scheduler, configuration and composition root.
- `rendering`: scene adapter, camera, lighting, materials, visibility, quality controller and GPU resource lifecycle.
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

## Rendering and adaptive performance
Target 60 FPS (16.67 ms/frame); stable 30 FPS (33.33 ms/frame) is acceptable when necessary. These are goals, not measured results. Top-down camera does not guarantee lower load: visible area, shadows, transparency and draw calls can dominate. Use instancing, spatial culling, LOD, shared materials, mipmaps, resource reuse and appropriate lighting/shadows. Allow texture/material upgrades independently of gameplay; verify UVs and licenses for Polyfork assets.

Proposed quality controller: monitor rolling frame times, apply hysteresis and cooldowns, reduce optional grass/trash and distant cosmetics first, then optional shadows/effects or resolution if needed. Gradually restore quality when headroom returns. At high speed, defer small props and prefetch essential tiles; lazily add detail when slowing/stopping. Never remove gameplay-relevant collision, hazards, road visibility or nearby actors solely to improve FPS. Keep a manual quality override. Benchmark worst-case scenes with recorded device/browser/resolution. Target ordinary laptops with integrated GPUs, without requiring a dedicated GPU; do not use CPU-only software rendering as the target. Profile early on the owner’s laptop. Exact hardware specifications, resolution and measured budgets remain open.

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
- `vehicles`: common typed identity, seat/occupant, input, camera policy, health and lifecycle contracts; separate land and water dynamics strategies. Land model supports mass/inertia, steering, tire slip, surface friction and traction loss. Water model supports buoyancy or equivalent stable float behavior, thrust location, drag and lateral slip; coast when throttle released. Reserve additional vehicle strategies without implementing them. Damage state feeds visuals, smoke and acceleration multiplier, clamped to disabled. Keep tuning data separate from simulation code.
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
| `src/core/index.ts` | Dependency order, frame/session lifecycle | None | `StartupDependencies`, `DependencyVersions`, `initializeApplication`; F005 adds frame/session ports |
| `src/rendering/index.ts` | Three.js API/backend diagnostics and main scene | None; imports `three/webgpu` | `checkRenderingDependency()`, `smokeRenderingBackend()`; F005 adds `createMainScene()` |
| `src/physics/index.ts` | Rapier WASM initialization | None; imports official Rapier | `initializePhysicsDependency(): Promise<string>` |
| `src/ui/index.ts` | Status text and state attributes | Core data types only | `StartupView`, `createStartupView(HTMLElement)` |

Current graph, including type-only edges: `main -> assets, core, rendering, physics, ui`; `ui -> core`. F004 assets has no outbound source dependencies. Core, physics and rendering have no outbound source edges. This is acyclic. UI's core import uses `import type` and disappears at runtime. Review every source import/export (including dynamic imports) when changing boundaries; F002 checks this small graph by direct source review. Automated import enforcement is not implemented by this feature.

`StartupDependencies` injects a synchronous rendering check and asynchronous physics initialization. `initializeApplication` checks rendering first, awaits physics and returns readonly version fields; any failure rejects with the original error. Core never accesses the DOM, Three.js objects or Rapier objects. The view borrows the existing status element and formats versions; it exposes no engine state. F003 adds `showBackendSmokeResult(string, boolean)` for plain diagnostic text and state, keeping optional DOM creation inside UI. Package integration tests may directly import engine libraries to verify their behavior, but application callers use module entry points.

### Conventions and ownership

- Use explicit types at module boundaries, `import type` for data-only dependencies, named exports and relative module imports. Import another module through its `index.ts` public entry, not its internal files. Keep implementation details private until there is an actual caller.
- The root wires concrete adapters into core ports. Adapters may depend on core's plain contracts; core must not import adapters or browser/engine APIs. Rendering and physics must not import each other or the composition root. UI must not initialize engines. Cross-module dependencies beyond this graph need an architecture update and a cycle review before adding them.
- Startup versions are strings, not engine handles. Future physics/rendering features define their actual typed ports when needed; do not prebuild world, vehicle, input or mission frameworks. Future gameplay modules consume data and approved ports rather than engine internals or scene objects.
- A creator owns cleanup unless transfer is explicitly documented. F005 default startup owns a persistent render session with a GPU context, scene and frame/resize lifecycle; its explicit cleanup is described below. It creates no physics world. F003 retains a separate disposable diagnostic frame. Rapier initializes shared WASM; F006 will own explicit world cleanup. UI borrows its elements and owns button listeners through an explicit unbind function; F003/F004 diagnostic output belongs to the page. F005 rendering owns its canvas. Test-created geometry/materials and physics worlds are disposed by their fixtures.
- Keep TypeScript source erasable (interfaces and type annotations rather than enums or parameter properties). Tests import pure modules using Node's built-in `--experimental-strip-types` flag, available within the existing Node >=22.12 requirement; `tsc --noEmit` remains the type checker. Browser builds continue through Vite. Add `.ts` extensions in Node test imports and extensionless imports in application source; source runtime cross-imports may require a test loader when introduced, to be addressed before using them in Node tests.
- Public contracts are additive only within approved feature scope. Record consequential changes and affected requirements in DECISIONS.md. Run `npm run check` and the main application startup check after changing these boundaries. No new runtime or test framework dependency is required.

## Model storage (F065; R002,R020,R026)

Owner-approved model storage is `public/models/`, categorized into buildings, characters, vegetation, vehicles (land/water/air), props (street/garden/beach/marina/small) and wildlife. Original filenames remain unchanged. Vite serves these at `/models/` and copies them into production output. The small wildlife extension accommodates the supplied crab; no wildlife behavior is implemented.

`public/models/manifest.json` began as a static file inventory in F065; F004 schema 2 also supplies the validated runtime metadata registry. `public/models/ATTRIBUTION.txt` ships with models. `asset-licenses/README.md` documents evidence and its limits. `src/assets/` owns the implemented metadata registry and future model loading/cache code; decoding and caching are not implemented yet. Physical behavior remains a separate future prop/physics responsibility.

## F003 CI and main-page backend smoke (R024,R032,R060,R061)

The existing import direction is unchanged. Main optionally invokes the rendering adapter when `smoke=auto` or `smoke=webgl2` is present; normal startup retained dependency-only behavior until F005. Rendering owns a four-pixel-square target, plane, material, camera and renderer for one diagnostic frame. It returns plain backend/counter/pixel data after cleanup; no engine object crosses its boundary. F003 introduced no persistent scene, listener, game loop or separate playable world; F005 now owns the persistent main scene lifecycle. An unavailable backend produces a diagnostic failure while dependency startup stays ready.

The adapter explicitly disables automatic frame-stat resets while asynchronous pixel readback is pending. Geometry, material and target are disposed in `finally`, followed by awaited renderer disposal. Three.js 0.187.0 rethrows rejected initialization from renderer disposal, so failed initialization uses backend disposal directly (the matching type package omits that runtime method). Failed-init backend cleanup tolerates unset engine internals to preserve the original error; successful-init cleanup errors propagate. The diagnostic canvas is never attached to the DOM and is removed after cleanup.

Playwright 1.65.2 is a development-only browser runner, leaving the Node unit runner and application framework unchanged. Its production-preview configuration refuses stale servers, runs Firefox and branded Chrome sequentially, captures failures and records independent GPU capability evidence. Rendering checks require backend selection, a draw call and red RGBA pixel readback. A simulated unavailable-GPU case verifies failure reporting. A genuine host without either backend is explicitly skipped with evidence; other rendering failures fail the check. Reports do not equate fallback success with WebGPU support or software rendering with hardware performance.

CI uses the repository minimum Node 22.12.0, `npm ci`, `npm run check`, browser installation and `npm run test:browser`; hosted execution remains unverified until the workflow is published. F003's local browser matrix and blockers are in PROGRESS.md. No asset license enforcement, persistent physics world, world generation or performance benchmark is added.

## F004 asset metadata and distribution gate (R002,R020)

The assets entry exposes readonly `ModelAsset`, `AssetRegistry`, `createAssetRegistry(unknown)` and `loadAssetRegistry()`. It has no source or engine dependencies. The registry validates schema 2, unique IDs/paths, categorized local GLB paths, integrity fields, source/credit/license metadata and hash-bound approval; all exposed objects and nested reviews are frozen copies. Lookup throws for unknown IDs and resolves only registered model URLs. The single public manifest supplies runtime and tooling data. Current policy supports CC BY 4.0 and the two existing evidence bases; new policies require a recorded change.

The composition root awaits asset metadata before calling the unchanged core initialization port, then sends the reviewed model count to `StartupView.showAssetRegistryReady(number)`. Asset HTTP/schema/approval failures use the existing safe startup failure path. Core, rendering and physics do not acquire assets ownership or new dependencies. The root can later pass the registry to actual model consumers; F004 creates no GLTF decoder, cache, persistent scene or physics resources. Stable lookup IDs keep later visual/material changes independent of gameplay references.

`scripts/check-assets.mjs` reuses runtime validation, scans all public files, rejects unregistered bytes and symlinks, verifies model sizes/SHA-256 and exact shipping credit lines, and requires nonempty referenced evidence plus a recorded decision. Schema approval hashes bind review to actual model bytes. `vite.config.mjs` calls the checker during build start using the resolved public directory, before public copying; direct Vite builds are covered. The standalone command is `npm run check:assets`. This is a gate for the managed public asset pipeline, not automated legal adjudication or validation of code dependency licenses.

Tests exercise invalid/duplicate metadata, immutable lookup, filesystem failures and a direct Vite rejection fixture, plus real inventory and production-page integration. Browser projects verify HTTP/unapproved-registry failures and all shipped model hashes/credits. D-035 records the schema and boundary change; P-001 retains the prior evidence follow-up.

## F005 persistent main scene and lifecycle (R001,R003,R010,R060,R061)

`core.startFrameLoop(FrameLoopOptions)` schedules exactly one application frame at a time through injected request/cancel callbacks, forwards timestamps and stops before reporting a render failure. `stop()` is idempotent and stale callbacks cannot render. `core.createSessionLifecycle(factory)` serializes asynchronous creation/disposal, returns an existing active session for repeated starts, and invalidates pending creation when stopped. A stale newly created session is disposed before another starts. Factory failures do not poison the queue. Final `dispose()` prevents restart. Core still imports no browser/engine APIs or other source modules.

`rendering.createMainScene(host, { forceWebGL?, onError })` initializes Three.js, selects its actual WebGPU/WebGL 2 backend, renders an initial frame and returns `MainScene` with only backend, frame, snapshot and awaited idempotent disposal methods. Engine handles never cross this boundary. It owns original plane/box geometry, standard materials, hemisphere/directional lights, a provisional elevated perspective camera (35-degree FOV, position 28/38/28), the canvas, resize observer and window resize listener. The 80 m plane and origin marker are foundation geometry, not an approved island layout, tile size, walking camera or final lighting design. F009/F014/F018 retain their scope.

Rendering matches host dimensions and device pixel ratio, updates camera projection, and removes resizing before releasing geometry/materials, renderer/backend state and canvas. It handles partial startup cleanup through the existing failed-init backend path. Awaited renderer disposal resets tracked GPU bytes; these counters do not prove driver memory release. The renderer's unified device/context-loss callback reports failure; intentional destruction does not restart or render a disposed session.

`main` composes core scheduling with the rendering session and owns pagehide/pageshow and Vite HMR teardown wiring. It initializes reviewed assets/dependencies before starting the scene, stops frames before disposing graphics, and rejects stale UI transitions. UI owns start/stop button bindings, their unbind function, scene status and optional plain JSON evidence. Page show can restart after page hide; events during asynchronous startup invalidate that session. HMR removes root/button listeners and requests final disposal; actual HMR and browser back/forward-cache integration remain manual checks beyond synthetic lifecycle events.

The graph remains `main -> assets, core, rendering, physics, ui`; `ui -> core` is type-only. All adapters remain independent. Existing startup contracts and asset/dependency tests are preserved. No new dependency, model decoder/cache, fixed-step physics, input, player, island generation or final camera/lighting policy is added.

Use `backend=webgl2` for a forced persistent fallback, `inspect=1` for plain lifecycle snapshots, and the independent existing `smoke` parameter for pixel checks. Tests cover scheduler cancellation/failure, serialized session races/recovery, actual production scene frames/resize, repeated stops with zero tracked GPU bytes/no canvas, synthetic page lifecycle, context-loss restart and delayed GPU initialization cancellation. Browser evidence records unavailable WebGPU adapters rather than claiming hardware support. See D-036 and PROGRESS.md.
