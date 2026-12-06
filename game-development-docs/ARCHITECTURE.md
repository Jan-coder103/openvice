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

The current bootstrap has four small modules. `src/main.ts` is the browser composition root: it finds the HTML mount, constructs the view, injects adapter functions, catches startup failures and logs diagnostics. It contains no engine implementation. Moving composition here preserves the proposed core ownership of application sequencing without making core import every adapter.

| Module entry | Owns now | Outbound source dependencies | Public contract |
|---|---|---|---|
| `src/core/index.ts` | Dependency initialization order | None | `StartupDependencies`, `DependencyVersions`, `initializeApplication` |
| `src/rendering/index.ts` | Three.js package/API check | None; imports `three/webgpu` | `checkRenderingDependency(): string` |
| `src/physics/index.ts` | Rapier WASM initialization | None; imports official Rapier | `initializePhysicsDependency(): Promise<string>` |
| `src/ui/index.ts` | Status text and state attributes | Core data types only | `StartupView`, `createStartupView(HTMLElement)` |

Current graph, including type-only edges: `main -> core, rendering, physics, ui`; `ui -> core`. Core, physics and rendering have no outbound source edges. This is acyclic. UI's core import uses `import type` and disappears at runtime. Review every source import/export (including dynamic imports) when changing boundaries; F002 checks this small graph by direct source review. Automated import enforcement is not implemented by this feature.

`StartupDependencies` injects a synchronous rendering check and asynchronous physics initialization. `initializeApplication` checks rendering first, awaits physics and returns readonly version fields; any failure rejects with the original error. Core never accesses the DOM, Three.js objects or Rapier objects. The view borrows the existing status element and formats versions; it exposes no engine state. Package integration tests may directly import engine libraries to verify their behavior, but application callers use module entry points.

### Conventions and ownership

- Use explicit types at module boundaries, `import type` for data-only dependencies, named exports and relative module imports. Import another module through its `index.ts` public entry, not its internal files. Keep implementation details private until there is an actual caller.
- The root wires concrete adapters into core ports. Adapters may depend on core's plain contracts; core must not import adapters or browser/engine APIs. Rendering and physics must not import each other or the composition root. UI must not initialize engines. Cross-module dependencies beyond this graph need an architecture update and a cycle review before adding them.
- Startup versions are strings, not engine handles. Future physics/rendering features define their actual typed ports when needed; do not prebuild world, vehicle, input or mission frameworks. Future gameplay modules consume data and approved ports rather than engine internals or scene objects.
- A creator owns cleanup unless transfer is explicitly documented. Currently no GPU context, scene, physics world, timer or listener is created by application startup. Rapier initializes shared WASM; F006 will own explicit world cleanup. The UI borrows its element and creates no listeners, so no artificial disposal API is introduced. Test-created geometry/materials and physics worlds are disposed by their fixtures.
- Keep TypeScript source erasable (interfaces and type annotations rather than enums or parameter properties). Tests import pure modules using Node's built-in `--experimental-strip-types` flag, available within the existing Node >=22.12 requirement; `tsc --noEmit` remains the type checker. Browser builds continue through Vite. Add `.ts` extensions in Node test imports and extensionless imports in application source; source runtime cross-imports may require a test loader when introduced, to be addressed before using them in Node tests.
- Public contracts are additive only within approved feature scope. Record consequential changes and affected requirements in DECISIONS.md. Run `npm run check` and the main application startup check after changing these boundaries. No new runtime or test framework dependency is required.

## Model storage (F065; R002,R020,R026)

Owner-approved model storage is `public/models/`, categorized into buildings, characters, vegetation, vehicles (land/water/air), props (street/garden/beach/marina/small) and wildlife. Original filenames remain unchanged. Vite serves these at `/models/` and copies them into production output. The small wildlife extension accommodates the supplied crab; no wildlife behavior is implemented.

`public/models/manifest.json` is a static file inventory with checksums, provenance and licensing; it is not a runtime registry. `public/models/ATTRIBUTION.txt` ships with models. `asset-licenses/README.md` documents evidence and its limits. `src/assets/` owns future runtime registry/loading/cache code (F004); its README does not prebuild that system. Physical behavior remains a separate future prop/physics responsibility.
