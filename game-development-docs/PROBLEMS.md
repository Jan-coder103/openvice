# Open problems

F001/F002 bootstrap and boundary checks pass; no new implementation blocker found in F002. Most entries remain planning risks; P-011 records an observed build warning. No playable world or GPU performance baseline exists yet.

| ID | Priority | Problem / risk | Next action | Status |
|---|---|---|---|---|
| P-001 | High | Current 58 Polyfork mesh files inventoried under CC BY 4.0; eight lack embedded notices and slipway source page was inaccessible | Preserve evidence distinctions in asset-licenses/README.md; obtain direct slipway source confirmation when available; review new assets individually and implement F004 enforcement | Open |
| P-002 | High | Integrated-GPU laptop target selected; exact hardware and performance scene undefined | Record owner laptop specifications, resolution, densities and route; profile both backends early | Open |
| P-003 | High | F001 pins and verifies package integration; Firefox/Chrome GPU backend compatibility remains unverified | F001 clean install, two integration tests, build and zero npm advisories passed on 2026-12-06; complete backend matrix during F003/F005 | Open |
| P-004 | Medium | Cross-tile road/navigation seams | Design stable boundary contracts before city generation | Open |
| P-005 | Medium | Browser F3 shortcut may conflict | Verify supported browsers and fallback binding | Open |
| P-006 | Medium | Approximately 800 m island length and perspective projection selected; width, coastline, camera tuning and prop thresholds unresolved | Confirm 300 m width assumption, bridge destinations, street geometry, seed/workflow and camera tuning before related milestones | Open |
| P-007 | High | Aggressive unloading may remove relevant collision or cause pop-in | Test relevance buffers, cancellation and repeated travel | Open |
| P-008 | Medium | Car and boat feel requires measured tuning | Prototype separate dynamics and verify coast/slip/grip | Open |
| P-009 | Medium | Detailed NPC behavior still undecided | Request owner scope before NPC activity features | Open |
| P-010 | Medium | Future interiors may conflict with global scene ownership | Define context boundaries early; implement transitions late | Open |
| P-011 | Medium | F001 production build warns about a 5,146.51 kB JS chunk (1,889.33 kB gzip), remeasured after F002 including embedded Rapier WASM; reproduction: `npm ci` then `npm run build`; expected later measured startup budget, actual large-chunk warning | Owner: next rendering/physics integration; inspect src/main.ts and package.json loading strategy during F005/F006, measure cold startup before choosing code splitting or external WASM; verify build and browser initialization after changes | Open |

For actual defects add reproduction, expected/actual behavior, relevant paths, owner and verification criteria. Close only with evidence; retain history in Git.
