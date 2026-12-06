# Decisions and open questions

## Confirmed by owner
- D-001: Desktop web first, future mobile; TypeScript and Three.js.
- D-002: Single-player; no required hosted game server; intended public GitHub project shared with community, including Reddit.
- D-003: Crime sandbox and free-roam mayhem first; limited story last; repeatable missions such as vehicle theft/delivery for money.
- D-004: Strong modular foundation for monthly agent-driven improvements and future contributors.
- D-005: Stable recognizable streets/buildings; deterministic fixed-seed generation is acceptable even for buildings; performance matters more than choosing a particular generation method.
- D-006: English throughout development and documentation; German design discussions.

- D-007: Walking camera is fixed north-up; W/A/S/D move up/left/down/right. Driving camera smoothly follows vehicle heading.
- D-008: Initial map is a small colorful Florida island with bridges at both ends, a long main road, parallel side streets and connecting streets, supermarket, gas station, houses, small marina, palms and water. Target length is approximately 800 m; width remains open (see D-025).
- D-009: Early playable scope is walking, cars and boats, outdoor only. Swimming, motorcycles, aircraft, taxi, weapons, police and economy are later features.
- D-010: Parked cars first, then NPC traffic; spawn near player before visibility and despawn when sufficiently distant/offscreen. No permanent simulation of ordinary distant actors.
- D-011: Fixed colorful low-angle morning or evening lighting initially; day/night cycle later.
- D-012: Sequential persistent feature checklist; agent requests approval before starting next feature, tests it, marks it complete and updates handover records. Never delete completed entries.
- D-013: Semi-realistic arcade car handling: noticeable mass and inertia, understeer at excessive cornering speed or exhausted front grip under braking, and oversteer under excessive throttle where appropriate. Dirt has less grip than asphalt. Favor accessible, enjoyable handling over full simulation.
- D-014: Vehicle damage is visual, smoke and reduced acceleration until undriveable; no complex deformation required.
- D-015: Boats early, shared vehicle lifecycle if practical, distinct water handling, propulsion and long coast-down.
- D-016: Initially enter empty vehicles only; later remove NPC occupants and take vehicles.
- D-017: Small bottom-left minimap early, north-up on foot, heading-up when driving; no health HUD until combat.
- D-018: Silent initial game; owner sources audio assets later. No missions until detailed living sandbox is ready.
- D-019: Interactive props early: knock down lights/fences, move bins; add new models with configurable physical attributes rather than custom physics code per model.
- D-020: Aggressive offscreen/distance unloading; ordinary damaged props reset upon regeneration or after a suitable delay. Avoid visible popping and protect player-critical state.
- D-021: Outdoor world first; interiors after missions, with separate world contexts allowing exterior unloading. Story remains a late content layer; exact ordering of interiors vs story is not decided.
- D-022: Detailed NPC behavior is deferred for later owner discussion; original activity ideas remain on backlog.

## Owner issue #1 integration
Source: [owner issue #1](https://github.com/Jan-coder103/openvice/issues/1) (2026-12-06). These decisions update planning only; implementation remains subject to D-012.

- D-023: Use an elevated, downward-angled perspective camera with relatively narrow configurable FOV. Preserve D-007 orientation; exact pitch, FOV, zoom, smoothing and reverse behavior remain open.
- D-024: Use Rapier 3D through official Dimforge JavaScript/WebAssembly bindings for rigid bodies, collisions, forces and dynamic props. Implement vehicle and boat handling above the physics adapter rather than building a complete custom engine. Pin dependencies, check security advisories and benchmark in the main game; exact package variant/version remains open.
- D-025: Begin with a small, dense Florida Keys-inspired island; defer the larger Miami/Vice City-inspired urban area until later, without a scheduled implementation feature. Retain D-008 roads and bridges. Target approximately 800 m length; approximately 300 m width is an unconfirmed working assumption. Include at least 20 residential houses, several small shops, a gas station, supermarket, small marina, beaches, palms and greenery. Suggestions of 20–30 houses and 4–6 shops are not fixed upper limits or requirements. An 800 × 300 m bounding rectangle is 24 hectares; usable land depends on coastline. At constant 80 km/h, 800 m takes approximately 36 seconds, excluding acceleration, junctions and traffic.
- D-026: Use hybrid map generation: deliberately design roads and major landmarks (gas station, supermarket, marina); deterministically generate residential houses, gardens, vegetation and smaller decoration from a fixed seed and placement rules. Preserve recognizable locations across sessions; this narrows D-005.
- D-027: Target ordinary laptops with integrated GPUs; a dedicated GPU should not be required. Use GPU rendering, not CPU-only software rendering. Retain 60 FPS target and stable 30 FPS acceptable floor, adaptive quality and early profiling on the owner's laptop. Exact hardware, resolution and measured budgets remain open; performance is unverified.
- D-028: Officially target Firefox and Chrome from the start; Firefox is the owner's primary development/test browser. Defer Safari support until testing is possible.
- D-029: Use Three.js WebGPURenderer with automatic WebGL 2 fallback. Prefer TSL for custom shaders supported by both backends. Test both backends early in Firefox and Chrome, including forced WebGL fallback and performance comparisons. Validate exact versions and feature compatibility before adoption.
- D-030: Vehicle traffic precedes pedestrian NPCs, reconfirming D-010 and the existing queue. Detailed pedestrian behavior remains deferred. D-011 fixed warm lighting is reconfirmed; weather remains open.

## Open decisions
- Camera pitch, FOV, zoom, smoothing and reverse-driving behavior; boat camera/minimap behavior proposed to follow heading.
- Exact island width and coastline, bridge destinations, street geometry, seed and hybrid generation workflow; length target is approximately 800 m.
- GPU backend feature compatibility and later CI/browser tooling; F001 package/build selection is recorded in D-031.
- Exact integrated-GPU laptop specifications, resolution and measured streaming/simulation budgets; Firefox/Chrome backend testing and later Safari validation.
- Polyfork packs, redistribution rights and UV/material workflow; repository code license is MIT (root LICENSE), which does not establish third-party asset rights.
- Vehicle tuning, boat buoyancy detail, damage thresholds, reset delays, spawn radii and NPC density.
- NPC activities and intelligence, traffic rules, wildlife, weather, audio timing, combat/police, economy, saves, mission details and story/interior ordering.
- Mobile controls, contribution workflow, release/deployment.

Architecture details and feature ordering within these constraints are proposed, not individually approved. Record changes with rationale and affected IDs. Latest owner decisions take precedence over the original sequencing where they conflict.

## Implementation decisions

- D-031 (F001, 2026-12-06; R027,R028,R032,R034,R056,R060,R061): within the owner's Phase 0 approval, pin Three.js 0.187.0, matching @types/three 0.187.0, official @dimforge/rapier3d-compat 0.21.0, TypeScript 7.0.2 and Vite 8.4.1. Use npm exact versions plus a committed lockfile; require Node >=22.12.0, satisfying Vite's engine constraint. Vite provides TypeScript development/build with no application framework or custom WASM plugin. Rapier's compat variant embeds WASM for repeatable browser/bundler initialization at the cost of a larger bundle (P-011). Use Node's built-in test runner for actual dependency fixtures, avoiding a test framework dependency. Strict TypeScript checks include ESNext.Disposable for Rapier's generated declarations; this adds type definitions, not a browser polyfill. Explicit world.free() remains required. Package metadata, licenses (Three.js/Vite/@types: MIT; Rapier/TypeScript: Apache-2.0), engines and npm advisories were checked; clean installation, tests, typecheck, build and Chrome bootstrap passed. No third-party artwork added. This does not select camera/world tuning or claim GPU backend compatibility. Sources: [Three.js WebGPURenderer guide](https://threejs.org/manual/pages/webgpurenderer), [official Rapier initialization guide](https://rapier.rs/docs/user_guides/javascript/getting_started_js/), and versioned npm manifests/lockfile. The renderer guide confirms automatic WebGL 2 fallback and forceWebGL for future backend checks; no renderer is instantiated in F001.

- D-032 (F002, 2026-12-06; R032): owner continuation approves the next queued feature. Keep `src/main.ts` as browser composition root, with core startup ports injected from rendering/physics and a UI view consuming core data types. Public module entries expose only functions, readonly version data and a view interface; engine objects remain within adapters. No new packages, gameplay contracts or disposable resources are introduced. Document current dependency direction and ownership in ARCHITECTURE.md; review imports directly for this small graph. Use Node's existing TypeScript stripping flag for focused source-level tests, retaining the current minimum Node version and separate typecheck. This refines the proposed composition location without changing gameplay behavior.

- D-033 (F065, 2026-12-06; R002,R020,R026): owner approved the proposed model folder tree and requested sorting before Git ignore review, README Polyfork attribution, commit and push. Place this preparation before F003 without marking F004 complete. Preserve all 58 supplied GLBs byte-for-byte; add wildlife for the crab, a static file inventory, shipping attribution and license evidence. Select CC BY 4.0 for the supplied Polyfork low-poly meshes based on embedded notices (50 files) and owner origin plus published provider policy (eight files); explicitly distinguish missing embedded metadata and the inaccessible slipway source page. No runtime loading or gameplay is introduced.
