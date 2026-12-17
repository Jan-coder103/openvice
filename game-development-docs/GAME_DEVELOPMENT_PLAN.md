# Development plan — v0.2

Integrate small, owner-approved changes into the real main world. The [feature roadmap](FEATURE_ROADMAP.md) is the execution queue; phase numbers group acceptance gates, not current priorities or dates. F060 remains optional and F063 covers desktop release readiness. See D-118 for the current performance target.

| Phase | Deliverables | Acceptance gate |
|---|---|---|
| 0 — Foundation | Repo, dependencies, boundaries, CI, licensing | Pinned compatible dependencies and advisory checks; repeatable startup/build; Firefox/Chrome backend smoke evidence |
| 1 — Engine | Loop, physics, input, walking, camera, streaming, F3 | Rapier walking/collision at 30/60 FPS; perspective camera; WebGPU/WebGL 2 fallback evidence; early integrated-GPU profiling |
| 2 — Initial island | Stable road/building layout, two bridges, coast, marina, warm light, minimap | Approximately 800 m Florida Keys island; confirm width; designed roads/landmarks and seeded homes; at least 20 houses and several shops; navigation across tiles |
| 3 — Procedural greens | Seeded vegetation, graphics presets, local litter | Stable placement, bounded resources, manual quality selection |
| 4 — Early playable sandbox | Parked cars, semi-realistic handling, boats, damage, interactive props | Driving/boating and knockable props, safe entry/exit and unload/reset |
| 5 — Local traffic and NPCs | Lane graph, traffic, pedestrians after scope approval | Local population and navigation; measured performance |
| 6 — World and transport detail | Materials, lighting, swimming, motorcycles, aircraft, taxi, wildlife, animations, day cycle, events | Each approved mode playable and streaming-safe |
| 7 — Living crime sandbox | Occupied vehicle takeover, combat, police, health HUD, audio, detailed free roam | Rich sandbox without missions; performance gate passes |
| 8 — Economy and missions | Rewards, reusable mission framework, repeatable vehicle theft/delivery | Optional missions and correct rewards |
| 9 — Late sandbox and story | First enterable interiors, workshop/garage, rain showers, local saves and optional story | Exterior unload/restore works; free roam stays independent of story; verify spending, weather and resume behaviors |
| 10 — Release/mobile | Contributor readiness, license clearance, desktop release and mobile support | Verified release checks and agreed mobile benchmarks |
| 11 — World variety and creator tools | Procedural interiors, local random events and map editor | Validate safe generated routes, bounded events and editable map save/export |

| 12 — Original island world filling | Daily routines, coastal landmarks, services, handling, ground and sound polish | Verify each scoped feature on the original island and record outstanding owner acceptance |
| 13 — Second island expansion | East bridge extension, larger island, rural approach, prison and downtown | Safe streamed trips both ways, original island and saves preserved, map coverage, bounded traffic and population in dense blocks; finish world filling before story and desktop release |

## Task contract

Follow [AGENTS.md](../AGENTS.md). Name the requirements, affected paths, acceptance tests and rollback before implementation. Keep the main-world test and record actual results in [progress](PROGRESS.md).
