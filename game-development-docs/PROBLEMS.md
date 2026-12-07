# Open problems

Phase 0 bootstrap, boundary, asset and browser checks pass; WebGPU host limitations are recorded in P-003. Most entries remain planning risks; P-011 records an observed build warning. F008 adds main-world walking and obstacle/boundary collision; F009 implements north-up camera follow with provisional configurable tuning; F010 adds stable grid identity and context separation; streaming safety and hardware performance baselines remain pending.

| ID | Priority | Problem / risk | Next action | Status |
|---|---|---|---|---|
| P-001 | High | Current 58 Polyfork mesh files inventoried under CC BY 4.0; eight lack embedded notices and slipway source page was inaccessible | Preserve evidence distinctions in asset-licenses/README.md; obtain direct slipway source confirmation when available; F004 now enforces recorded approvals, hashes, credits and public-file coverage; review new assets individually | Open |
| P-002 | High | Integrated-GPU laptop target selected; exact hardware and performance scene undefined | Record owner laptop specifications, resolution, densities and route; profile both backends early, including provisional 60 Hz simulation, retained catch-up debt and eight-step frame limit | Open |
| P-003 | High | F010 headless Firefox 159.0 has no WebGPU API; Chrome 158.0.8127.107 has the API but returns no adapter. Both pass persistent main-scene lifecycle plus WebGL 2 fallback pixel smoke; Chrome uses SwiftShader, Firefox reports a sanitized Intel string | Reproduce with npm run check then npm run test:browser; inspect backend-evidence attachments. Next hardware validation (F013): repeat on hardware-backed Firefox/Chrome; expect a usable WebGPU adapter and correct frame readback; keep software smoke separate from F013 performance | Open |
| P-004 | Medium | Cross-tile road/navigation seams | F010 establishes stable half-open grid addressing; define road/navigation connectivity and content contracts before city generation | Open |
| P-005 | Medium | Browser F3 shortcut may conflict | Verify supported browsers and fallback binding | Open |
| P-006 | Medium | Approximately 800 m island length and perspective projection selected; width, coastline, final camera tuning and prop thresholds unresolved | Confirm 300 m width assumption, bridge destinations, street geometry, seed/workflow before related milestones; review provisional F009 camera values on the designed island | Open |
| P-007 | High | Aggressive unloading may remove relevant collision or cause pop-in | Test relevance buffers, cancellation and repeated travel | Open |
| P-008 | Medium | Car and boat feel requires measured tuning | Prototype separate dynamics and verify coast/slip/grip | Open |
| P-009 | Medium | Detailed NPC behavior still undecided | Request owner scope before NPC activity features | Open |
| P-010 | Medium | Future interiors may conflict with global scene ownership | F010 separates immutable definitions and session validity, with future transition ownership documented; implement resource/state transfers in F061 | Open |
| P-011 | Medium | F001 production build warns about a 5,166.66 kB JS chunk (1,896.93 kB gzip), remeasured after F010 including embedded Rapier WASM; reproduction: `npm ci` then `npm run build`; expected later measured startup budget, actual large-chunk warning | Owner: next rendering/physics integration; inspect src/main.ts and package.json loading strategy during F005/F006 (reviewed, unchanged), measure cold startup before choosing code splitting or external WASM; verify build and browser initialization after changes | Open |

For actual defects add reproduction, expected/actual behavior, relevant paths, owner and verification criteria. Close only with evidence; retain history in Git.
