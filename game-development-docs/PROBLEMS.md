# Open problems

No implementation defects are known because implementation has not started. The following are planning risks, not observed bugs.

| ID | Priority | Problem / risk | Next action | Status |
|---|---|---|---|---|
| P-001 | High | Polyfork redistribution terms unverified | Identify exact asset packs and licenses before public commits | Open |
| P-002 | High | Integrated-GPU laptop target selected; exact hardware and performance scene undefined | Record owner laptop specifications, resolution, densities and route; profile both backends early | Open |
| P-003 | High | Rapier 3D and WebGPURenderer/WebGL 2 fallback selected; package versions and compatibility unverified | Validate official bindings, pinned versions, advisories and Firefox/Chrome backend behavior during F001/F003/F005 | Open |
| P-004 | Medium | Cross-tile road/navigation seams | Design stable boundary contracts before city generation | Open |
| P-005 | Medium | Browser F3 shortcut may conflict | Verify supported browsers and fallback binding | Open |
| P-006 | Medium | Approximately 800 m island length and perspective projection selected; width, coastline, camera tuning and prop thresholds unresolved | Confirm 300 m width assumption, bridge destinations, street geometry, seed/workflow and camera tuning before related milestones | Open |

| P-007 | High | Aggressive unloading may remove relevant collision or cause pop-in | Test relevance buffers, cancellation and repeated travel | Open |
| P-008 | Medium | Car and boat feel requires measured tuning | Prototype separate dynamics and verify coast/slip/grip | Open |
| P-009 | Medium | Detailed NPC behavior still undecided | Request owner scope before NPC activity features | Open |
| P-010 | Medium | Future interiors may conflict with global scene ownership | Define context boundaries early; implement transitions late | Open |

For actual defects add reproduction, expected/actual behavior, relevant paths, owner and verification criteria. Close only with evidence; retain history in Git.
