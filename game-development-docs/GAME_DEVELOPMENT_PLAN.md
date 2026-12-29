# Development plan — v0.2

- Small owner-approved changes, real main world. [Roadmap](FEATURE_ROADMAP.md) = queue/status/order; phases = acceptance gates, not priorities/dates.
- F060 optional story; F063 release last. Performance D-118.

| Phase | Deliverables | Acceptance gate |
|---|---|---|
| 0 — Foundation | Repo, dependencies, boundaries, CI, licensing | Pinned deps/advisories; repeatable startup/build; Firefox/Chrome backend smoke |
| 1 — Engine | Loop, physics, input, walking, camera, streaming, F3 | Rapier walk/collision 30/60 FPS; perspective camera; WebGPU/WebGL 2 fallback; early profiling |
| 2 — Initial island | Stable roads/buildings, bridges, coast, marina, warm light, minimap | ~800 m island; designed roads/landmarks, seeded ≥20 houses/several shops; tile navigation |
| 3 — Procedural greens | Seeded vegetation, graphics presets, local litter | Stable placement, bounded resources, manual quality selection |
| 4 — Early playable sandbox | Parked cars, semi-realistic handling, boats, damage, interactive props | Driving/boating, knockable props, safe entry/exit, unload/reset |
| 5 — Local traffic and NPCs | Lane graph, traffic, pedestrians after scope approval | Local population/navigation; measured performance |
| 6 — World and transport detail | Materials, lighting, swimming, motorcycles, aircraft, taxi, wildlife, animation, day cycle, events | Each approved mode playable + streaming-safe |
| 7 — Living crime sandbox | Takeover, combat, police, health HUD, audio, detailed free roam | Rich sandbox without missions; performance gate passes |
| 8 — Economy and missions | Rewards, mission framework, repeatable theft/delivery | Optional missions, correct rewards |
| 9 — Late sandbox and story | Interiors, workshop/garage, rain, saves, optional story | Exterior unload/restore; free roam story-independent; spending/weather/resume |
| 10 — Release/mobile | Contributor readiness, licenses, desktop release, mobile | Verified release checks, agreed mobile benchmarks |
| 11 — World variety and creator tools | Procedural interiors, events, map editor | Safe routes, bounded events, map save/export |
| 12 — Original island world filling | Routines, coastal landmarks, services, handling, ground/sound polish | Each feature verified; outstanding owner acceptance recorded |
| 13 — Second island expansion | East bridge, larger island, rural approach, prison, downtown | Safe trips both ways; island/saves preserved; map coverage; bounded dense-block traffic/population; before story/release |
| 14 — Asset integration | F109–F114 farm/construction/lifeguard/bus stops/food/sounds | Owner-assigned each; reserve not deleted (D-138) |
| 15 — Second world-filling pass | F115–F120 jet ski/motel/hospital/callouts/palms/market | Owner-assigned, before story/release (D-141); F118 after F117 |
| 16 — Landmark districts + baked lighting | F121–F129 landmark districts + baked-lighting prototype | Original Florida, existing caps (D-142); F129 gate before rollout (D-144); F060/F063 last |
| 17 — Creative city editor | F132, F141, F133–F140 catalog, map data, tools, integrated play and original copies | Native laptop edit + Pixel play; original and v1 preserved, explicit fidelity limits |

## Task contract

- Follow [AGENTS.md](../AGENTS.md); pre-implementation name requirements/paths/tests/rollback.
- Main-world test; actual results [progress](PROGRESS.md).
