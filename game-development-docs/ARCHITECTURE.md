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
Owner issue #1 (D-023–D-030) selects Rapier 3D via official Dimforge JavaScript/WebAssembly bindings and Three.js WebGPURenderer with automatic WebGL 2 fallback. Exact package variants, versions and compatibility remain to be validated during F001; pin dependencies and check security advisories. Prefer TSL for custom shaders compatible with both rendering backends. Keep backend ownership inside the existing physics and rendering boundaries.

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
