# Development plan — v0.2

Incremental, agent-driven monthly development. FEATURE_ROADMAP.md is the ordered execution queue; this document defines milestone gates. Each phase integrates into the real main world. F001 bootstrap, F002 boundaries, F003 CI/browser smoke, F004 asset registration/enforcement and owner-inserted F065 model organization are verified; Phase 0 queue is complete. F005/F006/F007/F008/F009/F010/F011/F012/F013 advance Phase 1. F013's current owner-approved Firefox baseline is recorded; Chrome is deferred per D-045/P-002 (see PROGRESS.md). Interiors follow missions; the optional story remains late and desktop release readiness is last in the owner-approved pending queue (D-098). Phase numbers group deliverables rather than overriding the current roadmap order. No schedule promised.

| Phase | Deliverables | Acceptance gate |
|---|---|---|
| 0 — Foundation | Repo, dependencies, boundaries, CI, licensing | Pinned compatible dependencies and advisory checks; repeatable startup/build; Firefox/Chrome backend smoke evidence |
| 1 — Engine | Loop, physics, input, walking, camera, streaming, F3 | Rapier walking/collision at 30/60 FPS; perspective camera; WebGPU/WebGL 2 fallback evidence; early integrated-GPU profiling |
| 2 — Initial island | Stable road/building layout, two bridges, coast, marina, warm light, minimap | Approximately 800 m Florida Keys island; confirm width; designed roads/landmarks and seeded homes; at least 20 houses and several shops; navigation across tiles |
| 3 — Procedural greens | Seeded vegetation, adaptive quality, local litter | Stable placement, bounded resources, quality recovery |
| 4 — Early playable sandbox | Parked cars, semi-realistic handling, boats, damage, interactive props | Driving/boating and knockable props, safe entry/exit and unload/reset |
| 5 — Local traffic and NPCs | Lane graph, traffic, pedestrians after scope approval | Local population and navigation; measured performance |
| 6 — World and transport detail | Materials, lighting, swimming, motorcycles, aircraft, taxi, wildlife, animations, day cycle, events | Each approved mode playable and streaming-safe |
| 7 — Living crime sandbox | Occupied vehicle takeover, combat, police, health HUD, audio, detailed free roam | Rich sandbox without missions; performance gate passes |
| 8 — Economy and missions | Rewards, reusable mission framework, repeatable vehicle theft/delivery | Optional missions and correct rewards |
| 9 — Late sandbox and story | First enterable interiors, workshop/garage, rain showers, local saves and optional story | Exterior unload/restore works; free roam stays independent of story; verify spending, weather and resume behaviors |
| 10 — Release/mobile | Contributor readiness, license clearance, desktop release and mobile support | Verified release checks and agreed mobile benchmarks |
| 11 — World variety and creator tools | Procedural interiors, local random events and map editor | Validate safe generated routes, bounded events and editable map save/export |

## Task contract
Each feature states requirements, owned paths, prerequisites, non-goals, implementation steps, acceptance criteria, tests, rollback/compatibility concerns. Agent requests owner approval before beginning next feature. Parallelize only approved independent tasks; integrate small changes and rerun main-world smoke test. Never claim completion based on code generation alone. Public release readiness can be checked throughout; mobile remains later. The Phase 1 gate is met under the owner-approved Firefox baseline. F014 is verified after the requested visual review and incorporation of the owner’s layout feedback. Subsequent features require their own owner approval.
