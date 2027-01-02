# Open problems

- Close only with verified evidence. Give reproduction, expected/actual, paths, next action, verification. Acceptance pending ≠ feature not implemented.
- Previous detailed problem and timing history: [2026-12-29 snapshot](https://github.com/Jan-coder103/openvice/blob/46a4efd8fbd362d162c4e7e93d90688efded0e0a/game-development-docs/PROBLEMS.md), [earlier snapshot](https://github.com/Jan-coder103/openvice/blob/57a77cdcdb96a08c5737a207d06563d63b93327b/game-development-docs/PROBLEMS.md). Current feature status in [roadmap](FEATURE_ROADMAP.md).
- Device rule (D-118): Pixel 10a/modern hardware gates; laptop best effort. Software rendering/device emulation and synthetic CPU work are not hardware FPS evidence.

## F147/F148 architecture gate remaining boundary

- F148 P2 limits: authored overflow beyond the shared 24 active-marker ceiling is static art (no body/interaction) until promotion — explicit living/static distinction, nearest-first. Authored GLB has no phone-raise/scold arm overlay (witness state pauses the actor, visual idles). Original authored humans (lifeguard, workshop mechanic, construction workers) still decorative wildlife; the shared authored-actor mechanism exists but original adoption (snapshot/inspection contracts) is separate work. Static pools: baked idle pose, no occlusion-bubble ghosting, pool frustumCulled off (one draw per part + shadow). Driver seats measured from GLB geometry, not Pixel-verified; original traffic cars still show no driver except the bicycle rider (city shows all). Native dense-marker frame tail unmeasured.
- F148 P1 traffic limits after junction-footprint fix: original gate enter remains the compiled conflict-zone entry (conservative, ~15 m before centre downtown) while city gate enter is the carriageway-strip edge; stop/commit/painted/release formulas and footprint clearance are shared, adapter geometry data differs. External blockers without supplied centre height are treated as same-level (NPC/deck traffic carries real height). Single-owner reservation per junction in both runtimes bounds throughput (no same-movement platoon grant). Pixel junction/roundabout/bridge acceptance open.

- Layer-relative WorldSource + shared atmosphere/pause/settings-panel controllers landed (review point 6 + re-review); transitional exception (D-203 addendum): composition/session shells and pause shells remain separate, as do teleport orchestration (city pre-validate vs original move-then-validate), progress schemas/namespaces, residency/streaming and occlusion/LOS solid detail. F148 landed shared density/fleet/ambience policies + police/weapons/knockdown/wildlife controllers in both runtimes; extraction (2027-01-01) made pedestrian walker and traffic brain single implementations with original/city adapters (D-204). F149 landed (D-205) the shared vehicle controller in both runtimes (`stepDriving` test-reference only), shared takeover + knockable-prop policies, touch flight, same-water-level boat teleport, progress-v2 last-vehicle persistence, explicit ownership unavailability; hard gate met for F149 systems. Remaining F149 limits: original boat/jet-ski/helicopter have no fuel/damage while city craft do (unchanged original behaviour, closing it changes gameplay and needs owner decision + refuel/repair POIs F150), only the last driven placed vehicle persists (other placed/adopted vehicles reset across residency/session), city traffic-light placements not knockable (signal-owned bulbs), prop art/collider size pop at activation, no roof landing, kinematic hulls take no momentum, seat offsets not GLB-measured. F149 Pixel acceptance open: every kind drive/fly/sail, touch Lift, steal/witnessed theft, damage/wreck, fuel-empty recovery, teleport water level, vehicle persistence across restart/residency, original unchanged. F148 review round fixed arrest support/bypass/pedestrian scratch/signals/markers/admission; hard-gate extraction done after owner rejected the exception (parity principle: custom maps must behave exactly like the original world). Native benchmark protocol (original route + dense 2 km city, p50/p95/p99) still open; VM admission probe only (600 no-road calls ~4 ms traffic / ~2 ms pedestrians, isolated, not native FPS). A new system copied into `city-play.ts` or `main.ts` is a blocker; verify with contract fixtures + both-runtime consumers. F148 Pixel acceptance open: lively day/night/rain, junction crossing, marker patrol, traffic density + frame tail (cap 10, no silent cut), theft/wanted/pursuit/arrest/fine/respawn, weapon NPC hit, knockdown, ambience zones, editor return/save, original unchanged.

- F149 review residual acceptance: native Pixel/laptop routes, all authored watercraft including rescue ship, actual seat alignment, menu-Play vehicle persistence across restart and witnessed takeover remain owner gates. The review fixes shallow-hull boarding, blocked/invalid craft movement, paid fuel only for accepted travel, immediate kinematic teleport and bridge-layer saves; no claim of native performance or complete original/City visual parity.

## F150 remaining native acceptance and scope
- Verify native Pixel/laptop day/night/rain, matched original route, dense 2 km city, frame tails/load/memory (including one paused exterior plus one active interior), touch and real ownership/vehicle/fishing/ambulance routes. Software tests establish function, not FPS. Original fuel/damage for boats/heli remains the explicitly documented parity decision from F149; no silent change to Original handling/economy.
- Generic portal interiors are deterministic cutaway rooms, not reconstruction of each arbitrary external GLB's floor plan; validated signs/entrances indicate interaction. Window glow derives from explicit exported finish tags and reviewed facade/zoning palettes; untagged catalogue glazing is not guessed. One garage slot per city; only authored explicitly linked service stock is purchasable/rentable; no arbitrary car factory. New original copies tag known roles/stock; older copies unchanged until assigned. Bus routes (#204), NPC routines (#203), fixed-wing (#205) remain separate. Native acceptance and remaining role/terrain fixture coverage open.

## F147 save safety residual limits (review points 2/3/5)

- Cross-tab document/progress writes are transaction-CAS guarded (conflict/deleted banners, tombstones, recovery repair); no merge: the losing session's unsaved progress/edits are visibly lost unless saved as a copy (editor) — by design.
- Async progress flush is awaited on exit/dispose/visibility/pagehide, but a hard tab kill/browser crash can still lose the last in-flight flush; the previous confirmed checkpoint remains.
- Both-corrupt city (primary+backup): no repair possible; editor offers raw export + delete only.
- DB v4 downgrade: pre-F147 builds raise VersionError (scoped message, original playable); rollback build must open without version and touch only `cities`; export JSON before downgrading, never delete site data (MAP_EDITOR_V2).
- Multi-tab browser spec written; native two-tab/Pixel acceptance open.

## Performance backlog (paused; owner assignment required)

| Issue | Implemented | Remaining investigation |
|---|---|---|
| [#161](https://github.com/Jan-coder103/openvice/issues/161) | Duplicate wheel query, ordered 2D point index, systematic material preparation | Rare laptop stalls: align Firefox profiler/trace markers, separate JS/C++ GC, gray tracing, render pipeline/driver/IPC and Vsync waits; allocation/retained memory source not established. Rain-cover index only if measured; no speculative pooling. Pixel has no reported comparable stutters. |
| [#162](https://github.com/Jan-coder103/openvice/issues/162) | Ground B default, A/C retained | Wet/SSR and full-world GPU/visual acceptance; isolate wetness, drops/splashes/puddles/cover, SSR and multisampling separately before optimizing. No automatic resolution/quality cuts. |
| [#163](https://github.com/Jan-coder103/openvice/issues/163) | Camera ground bounds, vehicle wear, actor track feed | Signal updates, retail selection remain; matched native routes and allocations/frame tails needed before FPS/GC claims. |

- #161 Firefox GC slices 70–82 ms, gray tracing 107–142 ms, 185 ms Vsync IPC gap and historical >750 ms stalls unassigned. On laptop after #167, dawn/drying SSR 819/901 frames: 30 FPS, p95/p99 66/100 ms, max 200 ms, 13 intervals ≥100 ms; fixed-step physics 0.48 ms. Material builds 84/52 ms and 62/75 ms bursts; next 200 ms callback gap had ~27 ms measured outer CPU. Not a proven GPU/GC cause. See #161 trace links; later trace after #170 different route/weather (38.9 FPS, 2 ≥100 ms intervals), not matched A/B. Reproduce ordinary F3 with same commit/view/quality/backend/route/weather, startup vs steady-state; Firefox profiler for missing intervals; compare Pixel first.
- D-170/171 warm-up actual processed GLB sources: software dry terrain 63.4 ms→no visible main build, wet worker 34.1 ms→none; shadow builds remain. At wet view renderer-tracked bytes 32,975,485→33,111,432; warm-up elapsed worker 3.40 s/barrier 4.95 s under cloud load, not blocking CPU or GPU/JS heap. Compare default automatic vs `material-preparation=variants` (targeted direct/wet) vs legacy (direct). Measure startup, first-use presentation delay, resident resources and material events. Runtime/late terrain/shadow variants, compiler stalls, model prefetch unresolved; no whole-world preload.
- #163 D-172: exact isolated Node 24 evidence (not native game FPS): four reads × 12k camera states 192k→48k rays, 78.08→7.90 ms; five damaged cars × 3k updates 15k→0 unchanged scar uploads, 13.97→9.34 ms; seven residents × 50k track feeds 68.59→13.19 ms (exact checksums). Reproduce `node --experimental-strip-types scripts/benchmark-cpu-hotpaths.mjs --reference ../previous-checkout`.
- Rain/ocean D-151/152: laptop Firefox/WebGPU High 1735×801 DPR1. Dry ocean 59.6→59.3 FPS, GPU main median 11.9→13.4 ms. Fixed rain gas station SSR off/on original 53.0/46.6 FPS, revised 52.1/48.6; revised SSR CPU render-call 4.4→6.6 ms, ≥25 ms intervals 14→23%; no SSR GPU timing in those exports. No live AI/audio; repeat matched wet gameplay. SSR default on wet High/WebGPU, saved opt-out; sky fallback. D-188 raises intensity without changing ray/target budget; native wet visual and pacing recheck. Shelter 1 m static cover not dynamic vehicles/all GLB overhangs.
- Profiling rules: F3 trace is normal recording; callback intervals ≠ displayed frames; submission CPU ≠ GPU; nested sections overlap, missing samples unavailable. Separate tile prep/activation, material build, pipeline waits and actor sim. Do not infer native improvements from uniform upload, draw/triangle count or software measurements. Keep F013/D-147 comparison modes.

## F093/F013: Wheel query baseline (#161 A1, D-168)

- Node 24.24 cloud CPU, reference `cf867f1`, `node --experimental-strip-types scripts/benchmark-ground-queries.mjs --reference ../base-checkout`. Wetness .8, 122 Downtown lane centres × four wheel contacts, 50 repeats (24,400 contacts/run), warm-up then A/B/B/A/A/B/B/A; exact parity at 4,869 seeded/edge/seam/pad/quarry/nonfinite points. No renderer/actual physics steps or GC profile.
- Ordinary 488 contacts: 976 base + 488 curb → 488 base + 488 curb calls (-33.3%). Median 1179.29→757.72 ms, 48.33→31.05 μs/contact (-35.7%). Without reference comparator isolates caller on current point queries, not old bounds/index. Live simulation/rare stalls separate.

## F093/F013: Ordered point index baseline (#161 A2, D-169)

- A1 ref `1a028c9`, same wet 24,400 contacts/run and mirrored order: `node --experimental-strip-types scripts/benchmark-ground-queries.mjs --reference ../a1-checkout --index-only`. 11,145 exact point/surface-height/curb/wet-wheel checks. Both arms same 8 queries/four wheels.
- 122 lane centres 828.21→31.87 candidates/query (-96.15%). 31,602 media, 10,253 eligible, 19,101 memberships, 1,572 occupied/3,348 cells; typed payload 89,800 bytes/module + 13,392 temporary fill bytes. Index build 14.29–16.87 ms cloud. No process heap, GC, or startup measure.
- A1→A2 median 814.77→57.77 ms, 33.39→2.37 μs/contact (-92.9%). Separate cumulative `cf867f1` 44.68→2.19 μs/contact (-95.1%). Geometry/streaming X bands and independent rules unchanged. No native FPS claim.

## F094: Ground shader baseline (D-167)

- 2026-12-26, [PR #164](https://github.com/Jan-coder103/openvice/pull/164), merged `c3a3587`. Test modes → Ground shader comparison. A old noise, B packed maps, C B + material paths. Dry High shadows, 100% scale, 3 s warm-up, A/B/C/C/B/A, 1200 fixed steps per run, same 21 checkpoints within each device; traffic/residents/audio/weather off. Laptop Ubuntu Firefox 162 WebGPU 1735×801 DPR1; Pixel 10a Chrome 159 WebGPU 866×331 DPR2.625 (2273×868 buffer). 22/19 chunk activations respectively; two collision-wait frames each run. GPU timestamps unavailable on both devices.

| Device / variant | Pooled FPS | p95/p99 ms | ≥25 ms | Worst ms | Individual FPS |
|---|---:|---:|---:|---:|---|
| Laptop A | 44.96 | 34/67 | 27.3% | 166 | 45.57 / 44.35 |
| Laptop B | 52.77 | 33/34 | 12.5% | 133 | 53.70 / 51.85 |
| Laptop C | 51.72 | 34/50 | 13.9% | 184 | 50.75 / 52.70 |
| Pixel A | 59.50 | 16.8/16.8 | 0.8% | 50 | 59.41 / 59.60 |
| Pixel B | 59.83 | 16.8/16.8 | 0.3% | 33.4 | 59.81 / 59.84 |
| Pixel C | 59.95 | 16.8/16.8 | 0.1% | 33.3 | 60.00 / 59.89 |

- B: laptop +17.4% FPS, −54.2% share of intervals ≥25 ms; Pixel near 60-Hz cap, no ≥100 ms intervals across all six runs. C lacks clear additional benefit; retain comparison, not default. Median frame 17/16.7 ms respectively; GPU savings not measurable with these exports, rare laptop stalls remain. Revisit with denser world and normal F3 traces.

## F013: Downtown FSR 1 baseline (D-147)

- Setup 2026-12-20: owner laptop Ubuntu/Firefox 162.0 WebGPU High shadows 1735×801 DPR1. Test modes → Driving upscaling comparison (`?profile=upscaling-drive`), one `openvice-upscaling-drive-v1` JSON. Fixture [PR #135](https://github.com/Jan-coder103/openvice/pull/135) merged [`956b3b1`](https://github.com/Jan-coder103/openvice/commit/956b3b1f73358a1b0f2b7472a75a5a7517d6fd0f).
- Runs: 100%, 75% plain, 75% FSR 1, 50% plain, 50% FSR 1, reverse. Dry Downtown eastbound, same camera, 480 fixed steps, target 17 m/s. Checkpoints exact; 10 chunk activations, 0 collision waits/run. Traffic/residents off.

| Mode | Pooled FPS | Frame p95/p99 ms | ≥25 ms | GPU world+post p50/p95 ms |
|---|---:|---:|---:|---:|
| 100% native | 56.30 | 33/34 | 5.0% | 14.29/21.17 (n=96) |
| 75% plain | 58.75 | 17/33 | 2.1% | 8.99/15.59 (n=103) |
| 75% FSR 1 | 59.12 | 17/33 | 1.5% | 13.70/15.09 (n=104) |
| 50% plain | 56.30 | 17/50 | 4.2% | 7.34/12.67 (n=98) |
| 50% FSR 1 | 59.49 | 17/17 | 0.7% | 9.55/13.53 (n=106) |

- Caveats: FPS = animation callbacks, not displayed frames. GPU sparse, excludes shadows, world+post summed/sample before percentiles. FSR post alone ~5.7 ms either input.
- Decision: defaults + benchmark unchanged. 50% FSR saves ~4.7 ms median GPU vs native, gains only 3.2 FPS near 60. Plain 50% cheapest GPU, unstable 53.73–58.88, one 133 ms interval unexplained; not evidence FSR removes hitches. Earlier 6-run PR #134 separate: 56.93/58.75/57.35 FPS, GPU p50 14.29/9.44/13.76 ms native/75% plain/75% FSR. Motion image quality unassessed.
- Retest denser world: same laptop/tab focused/viewport/backend/quality/shadows; record deployed commit; separate JSON; compare repeats, GPU, long intervals, mean FPS; check markings/fences/foliage motion. If density = pedestrians/traffic, add matched live-play pass; fixture misses that load.

## Editor and catalog acceptance

See [Map Editor 2.0](MAP_EDITOR_V2.md) for implemented contracts and explicit limits. Original and v1 saves isolated. Editor laptop-first; Pixel gameplay separately. Software Chromium/WebGL 2 cases and actual screenshots passed; cloud Chromium 147/158 WebGPU blank/Dawn "Instance dropped in popErrorScope" reproduced on unchanged main a0c2463 before editor entry, not proof native WebGPU fails. Run native Firefox/WebGPU and Chrome where available.

| Scope | Remaining check / limitation |
|---|---|
| F141 catalog main-world GLBs | Day/night/rain, interior access, startup/streaming/frame tails on native Pixel/laptop. 55 original exact collision hashes; D-200 addition verified 86 exact 40 m cells and fixed-art finish parity; native F126–F128 visual/play acceptance still open. Variable facade dimensions and embedded warehouse bollard retained. |
| F133/F134 city data/stage | v1 import, named storage, reopen and recovery, camera/pick/ghost, editing/retained buffers, large-map latency; concurrent-tab saves are CAS conflict-safe (no merge/live sync); rollback needs a versionless-open build, see MAP_EDITOR_V2. |
| F135/F136 terrain/roads | D-192 native coast palette/wet sand/foam, natural beach taper and raster boundary, texture update after paint/undo, seam/road support and dense preview cost; seam, brush drag, visibility, clear support, actual bridge/one-way network; D-191 verify grade/cross-slope, irregular road and junction surface, uphill drive and dense-map preview timing; conservative blocked edits, no tunnels/stacked bridge interchange. Whole v2 play now exists, native integration open. |
| F144 visual asset browser | Native laptop cold/warm thumbnail browsing, readability and paging/filter responsiveness still need acceptance. Offline previews are neutral-light renders, not exact in-world lighting; aliases retain fitted size, authored variable facade/detail groups cannot be sampled as identical independent GLBs. |
| F143 density/dressing | Native laptop drag/render latency in large zoned districts, all four kind/tier views, manual/pinned protection, pavement/plant support and parking-to-road drive in integrated Play on Pixel/laptop. Isolated 2 km benchmark 392 occupied lots/1,000 manual props: ~78 ms full plan, ~26 ms local dirty replan, ~8 ms 16 tile mesh; software, not native frame timing. Unsupported/crowded lots fall back or skip incompatible dressing; distant overview omits small details. No automatic curb lowering. |
| F142 advanced road editing | Native laptop drag latency (512 m + full 2 km original copy), bend/junction/roundabout visibility, actual loop/exit and traffic give-way, zoning refill/split and undo/reopen. Roundabout ports fixed, new crossings during reshape require separate road construction; incompatible/unsafe parcel frontage blocks rather than auto-demolish. Software Chromium/Node evidence is not native FPS. |
| F137/F138 assets/zoning | All-catalog browse and preview, dense-city latency, parcel/approach fit and pin/manual protection. D-202 native keyboard smoothness/held rotation, floating selection, FPS/idle and collision toggle; Move/M, undo/reopen and START marker visibility. D-198 supplies all 12 building tiers; explicit lower-density fallback or vacancy for inadequate existing frontage. |
| F139/F140 play and original copy | 512 m harbor edit → undo/redo → Play/Return → save/reopen; both-island fork camera sweep and drive; Pixel touch walk/board/drive/brake/exit, traffic toggle and return; native D-192 movement heading, wall-time clock and notice layout check. Distinguish loaded car art and body. 4 m terrain/road fidelity approximate; quarry pit, independent lake and reservoir shell unsupported; grouped trim/partial collision and frozen signals/site behavior, no original missions/portals/actors or operable water/air/bike/swim. V1 local/JSON migration and original-save isolation remain required after D-192 retirement. D-202 removes arbitrary Play object/source caps inside resident neighborhood; verify native dense vegetation/landmark art and profile pacing/heap; editor wide-preview caps retained. |

## Other owner acceptance / tuning

- **F064**: touch buttons remain open per owner 2026-12-30; margins, camera/aim/fire/reload, soft lock and fullscreen recheck; boat/flight controls still missing, rain run, Safari/iOS open. F067 vegetation density remains open per owner 2026-12-30; denser planting and open east frontage visual recheck.
- **F086/F087/F091/F092/F094**: airport exterior/flight; eight-route delivery par/HUD/touch; ocean/foam/Pixel rain+water cost; promenade spurs/density; wet ground/grain shimmer + foundation verges. F078 night lighting/lamp arms, F093 curbs/body roll/car feel, F095 car sound and F113 food props owner-accepted 2026-12-30 (D-189); legacy engine deletion and boat handling remain separate.
- **F098–F103/F105–F107**: Pixel visual/device trips across causeway/rural/prison/downtown, street/arcade collision/camera, shop rooms, parking ramp/exit and waterfront shore. Static closed landmarks/rooms and no parking economy as scoped. F108 bustle accepted, matched dense-route pacing still open.
- **F114/F115/F116/F117/F118/F119/F120**: reload, motel and overall sound owner-accepted 2026-12-30 (D-199); explosion burst/despawn, jet ski visible player/model, ambulance visible model re-check; hospital treatment price/cast/marker (look + death respawn accepted D-189), ambulance shift timer/light/siren/patient/bay, Saturday market food purchase/cast/empty times (look accepted D-189). Pixel play.
- **F121–F128**: Portside yard/warehouse/deliveries; wind farm owner-accepted D-199; quarry deep-pit walking/conveyor re-check after D-199 plus ramp/shore/swim/shadow/rain and rumble; coast guard ship deck/hangar roof cutaway re-check after D-199 plus trespass/flight/boat/pier/crew/night, village plaza/roads/house access/cast, courthouse/HQ interiors/arrest/yard cruiser, Palm Ridge switchback drive/walk, summit deck/benches/view, parking/sign, cast/night lamps; reservoir basin/dam silhouette, crest drive, jetty fishing/boat containment, swim exit, spillway/channel, parking/sign, cast/night lamps. Pixel play.
- **F130/F131**: larger simple sand/dirt/grass prints (D-188), corrected winding and shadow error fixed; Pixel readability, tracks/rain wash/night and performance, bubble owner-accepted D-189. D-159 traffic arrows native readability; D-157/158 lawful junction/turnaround, block/rejoin and oncoming rejection. No bypass across unreserved gate, waits if unsafe, severe >18 m displacement not recovered; Custom v1 cars kinematic.
- **Cross-system playtests:** increased population density live Downtown (resident L2/L3 detail switch owner-accepted D-189); roadside bench/shelter collision, curb step, faded road/slab/radius, player knockdown, traffic braking/turnarounds; F070 event pacing, F077 scripted shop staff/visitor, F082–F084 service/rental pricing and local save, F085 lighthouse, F088 fishing, F089 fog/thunder, F090 beach (device feel/mix). These checks do not reopen accepted feature status.

## Known test / platform maintenance

- F027 synthetic board while tile collision pending, zero physics steps, same on base cf867f1 and A1. Readiness-gated wet drive parity passed; fix fixture separately, not runtime boarding.
- F013 F3 zoom expected 100 vs normal default 150, reproduced c3a3587 and D-167. P-D157 junction walk x=298.4 vs <297 on unchanged 6696b91 and D-157. Existing F041 extra-tile/exact-collider tier assertions fail on r187 and r188; pre-existing F033/F034 prop count mismatch and D-170 failed-lamp async count 27→29. Older D-119 delivery test failures on edf5719 and playtest branch; reverify current branch before changing assertions.
- Three r188 runtime vs 0.187 declarations: align when available after compatibility check. WebGPU/WebGL 2 matched hardware comparison still open; do not infer Firefox hardware from cloud probes.

## Problem register

| ID | Pri | Problem / next action | Status |
|---|---|---|---|
| P-001 | High | Unverified slipway ramp source; keep unplaced; use exact [asset evidence](../asset-licenses/README.md), review any new/changed bytes before distribution. | Open |
| P-002 | High | Historic laptop-only baseline gate superseded D-118. | Closed |
| P-003 | High | Historical native WebGPU absence resolved by target-phone capture D-118; no matched backend benchmark. | Closed |
| P-004 | Medium | Cross-tile road/navigation seams, traffic/resident route and junction native checks. | Open |
| P-005 | Medium | F3 may be browser-reserved; fallback button exists, verify physical key. | Open |
| P-006 | Medium | Camera/prop thresholds, reverse chassis and transport framing owner feel; preserve bridge landings. | Open |
| P-007 | High | 16×40 m cap, collision protection first; far-edge pop-in at fast/wide views, native sync activation/worker timing; previous 68 ms mesh build and separate material stalls. | Open |
| P-008 | Medium | Per-wheel/curb tuning and boat planar coast/dock, no spring/buoyancy simulation; owner feel. | Open |
| P-009 | Medium | Detailed phone/bench/voice/social behavior separate scope; existing reactions and daily routines local/bounded. | Open |
| P-010 | Medium | Separate interior/exterior lifecycles implemented; migrate safe return, device door load still worth measuring. | Resolved |
| P-011 | Medium | Verified Rapier external WASM; JS Vite size warning, profile splitting/startup before claiming gain. Full historical sizes in archived progress. | Open |
| P-012 | Low | Audio CC0 owner batch evidence, no Freesound IDs/URLs supplied; never infer. Retain per-file hashes. | Open |
| P-013 | Low | Listening: footsteps, engine timbre/honk, siren/pan cutoff, crash/props/squeal, boat/aircraft, swim/impact, ambience transitions; F095 sample vs legacy, F096 categories and F114 sounds. Tune only from review; do not delete legacy prematurely. | Open |
