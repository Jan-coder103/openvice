# Decisions and open questions

## Confirmed by owner
- D-001: Desktop web first, future mobile; TypeScript and Three.js.
- D-002: Single-player; no required hosted game server; intended public GitHub project shared with community, including Reddit.
- D-003: Crime sandbox and free-roam mayhem first; limited story last; repeatable missions such as vehicle theft/delivery for money.
- D-004: Strong modular foundation for monthly agent-driven improvements and future contributors.
- D-005: Stable recognizable streets/buildings; deterministic fixed-seed generation is acceptable even for buildings; performance matters more than choosing a particular generation method.
- D-006: English throughout development and documentation; German design discussions.

- D-007: Walking camera is fixed north-up; W/A/S/D move up/left/down/right. Driving camera smoothly follows vehicle heading.
- D-008: Initial map is a small colorful Florida island with bridges at both ends, a long main road, parallel side streets and connecting streets, supermarket, gas station, houses, small marina, palms and water. Exact dimensions remain open.
- D-009: Early playable scope is walking, cars and boats, outdoor only. Swimming, motorcycles, aircraft, taxi, weapons, police and economy are later features.
- D-010: Parked cars first, then NPC traffic; spawn near player before visibility and despawn when sufficiently distant/offscreen. No permanent simulation of ordinary distant actors.
- D-011: Fixed colorful low-angle morning or evening lighting initially; day/night cycle later.
- D-012: Sequential persistent feature checklist; agent requests approval before starting next feature, tests it, marks it complete and updates handover records. Never delete completed entries.
- D-013: Semi-realistic car handling: mass, inertia, oversteer, understeer and surface-dependent grip (dirt less than asphalt).
- D-014: Vehicle damage is visual, smoke and reduced acceleration until undriveable; no complex deformation required.
- D-015: Boats early, shared vehicle lifecycle if practical, distinct water handling, propulsion and long coast-down.
- D-016: Initially enter empty vehicles only; later remove NPC occupants and take vehicles.
- D-017: Small bottom-left minimap early, north-up on foot, heading-up when driving; no health HUD until combat.
- D-018: Silent initial game; owner sources audio assets later. No missions until detailed living sandbox is ready.
- D-019: Interactive props early: knock down lights/fences, move bins; add new models with configurable physical attributes rather than custom physics code per model.
- D-020: Aggressive offscreen/distance unloading; ordinary damaged props reset upon regeneration or after a suitable delay. Avoid visible popping and protect player-critical state.
- D-021: Outdoor world first; interiors after missions, with separate world contexts allowing exterior unloading. Story remains a late content layer; exact ordering of interiors vs story is not decided.
- D-022: Detailed NPC behavior is deferred for later owner discussion; original activity ideas remain on backlog.

## Open decisions
- Camera projection, pitch, zoom, smoothing and reverse-driving behavior; boat camera/minimap behavior proposed to follow heading.
- Exact island dimensions, bridge destinations, street geometry, seed and generation workflow.
- Physics backend, renderer backend, build/test tooling and dependency versions.
- Target hardware, browser matrix, resolution and measured streaming/simulation budgets.
- Polyfork packs, redistribution rights, UV/material workflow and project license.
- Vehicle tuning, boat buoyancy detail, damage thresholds, reset delays, spawn radii and NPC density.
- NPC activities and intelligence, traffic rules, wildlife, weather, audio timing, combat/police, economy, saves, mission details and story/interior ordering.
- Mobile controls, contribution workflow, release/deployment.

Architecture details and feature ordering within these constraints are proposed, not individually approved. Record changes with rationale and affected IDs. Latest owner decisions take precedence over the original sequencing where they conflict.
