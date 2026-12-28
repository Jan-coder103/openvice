# Open problems

- Terse list. Close only with evidence; history stays in Git.
- Full old reports: [PROBLEMS at 57a77cd](https://github.com/Jan-coder103/openvice/blob/57a77cdcdb96a08c5737a207d06563d63b93327b/game-development-docs/PROBLEMS.md), [PROGRESS at 57a77cd](https://github.com/Jan-coder103/openvice/blob/57a77cdcdb96a08c5737a207d06563d63b93327b/game-development-docs/PROGRESS.md). Not current F041/F056 blockers; gates closed D-118.
- Defect entries need: reproduction, expected/actual, paths, owner, verification.

## Current baselines

- F139 (D-186): boats/aircraft/bicycles placed but not operable in Custom Map play; no swimming (shore respawn); placement collision footprint boxes, not source-mesh; frozen daylight; junction flow uses reservation, not main-world traffic reservations/bypass. Native laptop Firefox/Chrome, native WebGPU, Pixel play and large-map (2 km) pacing acceptance open; software Chromium evidence only, no native FPS claim.

- #163 D-172 candidates 1–3 implemented; isolated Node 24 CPU evidence only. Four identical camera requests per 12,000 synthetic view states: 192,000→48,000 rays, exact checksum; mirrored median 78.08→7.90 ms. Five damaged actors, 3,000 moving updates (one smoking): unchanged scar uploads 15,000→0, median 13.97→9.34 ms. Seven live residents, 50,000 feeds: full snapshot/map→narrow writer median 68.59→13.19 ms, exact record checksum/parity. Actual main uses final bounds directly and filters undamaged vehicles before pose/size allocation. No claims of native FPS, GPU time, allocation bytes/s or GC reductions. Signals and retail selection remain #163; matched native laptop/Pixel route and frame-tail counts open.

- D-171 automatic loader prep: same-build software Chromium High WebGPU wet construction-city D-170 variants→automatic: worker main material build 34.1 ms→none; shadow build remains (16.4/4.2 ms, not causal timing); 21 colliders both, same worker rig/clip + forklift/barriers/bench/shelter ready, SSR active. Auto worker warm-up elapsed 3398.7 ms, barriers 4954.2 ms under software/cloud load; fallback art may remain longer until ready. Resource counters 32,975,485→33,111,432 bytes at sampled wet view; not JS heap/physical GPU memory. Dry normal startup 15 vs 3 material-prepare events including initial-world in one capture; dynamic assets arrive at different times, no native FPS/startup claim. Native same-route A/B `material-preparation=variants` vs automatic (launch defaults), inspect active material events and loading/presentation delay. Remaining procedural terrain, shadow and runtime-dependent variants (new light contexts/LOD/quality changes), actual compiler pauses, model prefetch, Firefox GC/gray tracing open.

- D-170 material preparation: owner laptop F3 2026-12-26 after #167, 901 frames/30.0 FPS, p95 66/p99 100/max 200 ms, 13 intervals ≥100 ms; dawn, drying, SSR active 819/901, no GPU timings. Physics 0.48 ms/fixed step. Worker first use 84 ms, unnamed mesh 52 ms, multi-build bursts 62/75 ms; 75 ms at SSR active→idle, next interval 200 ms with only ~27 ms measured outer CPU spans. No proof of cause for latter (no aligned Firefox profile). D-170 improves initial loaded view and registered template variant coverage; shadow variants, later-created actor/terrain/materials, streaming and cache lifetime remain open. No whole-world asset preload; 109 registered GLBs total 30,108,624 bytes compressed, expanded/transcoded cost larger. Native owner startup duration and memory, same-weather F3 A/B (`material-preparation=legacy` vs default), GC/gray tracing separate.

- Issue #162: B selected after native dry High tests (D-167). Prior ablations saved ~5 ms GPU with detail disabled, not measured retained-detail savings. Retest wet/SSR, live gameplay, native motion tiling/coast and quality tiers, GPU timestamps if available. #161 long stalls separate; no claim that GC is fixed.

- Issue #161 A1: duplicate base query removed (D-168); CPU query timing improved, native frame tails and memory causality still open. A2 ordered X/Z point-only index built (D-169), exact parity and −92.9% isolated query elapsed vs A1; kept mesh/streaming X bands and independent height/tie semantics. 70–82 ms Firefox GC slices, 107–142 ms gray tracing in #161; 185 ms Vsync IPC gap and historical >750 ms stalls unassigned. Recheck GC/gray duration/rate and live simulation ms per fixed step on matching native route, separately from mean FPS; Pixel control before deeper GC work. Local stall-diagnosis branch is not in main.

- F027 browser fixture: forced synthetic callbacks attempt boarding while collision tile data pending (0 physics steps); same failure on cf867f1 and A1. Readiness-gated sync-tile wet van A/B (44 identical checkpoints, 224 steps, drive/brake/exit/disposal) passes; no runtime boarding regression. Keep existing test unchanged.

- F013 existing F3 browser trace assertion: normal game default zoom 150%, test expects 100%; reproduced on unchanged c3a3587 and D-167 with software Chromium, 480×320 and extended startup allowance. Separate test maintenance, not a ground regression.

- F131: High shadow material construction fixed; software Chromium WebGPU (SwiftShader Vulkan) and WebGL 2 roadside/skyline rear verified. Native Pixel ghost/shadow appearance, vehicle/Low/night and frame-tail comparison still open.

- F130: footprint winding/undefined mask edges fixed; tested actual track layer on software WebGL 2 + WebGPU and authored beach walk. Native Pixel appearance, rain fade and real frame cost still unverified; no performance changes.

- D-159: native Pixel/Firefox traffic-arrow readability open. Overlay depicts permitted topology, not current signals/reservations, live individual routes or temporary bypass paths.

- D-158: no bypass or off-lane rejoin across unreserved junctions; no clear path → wait/retry, very severe displacement beyond 18 m not recovered. Test native blocker near narrow road, oncoming traffic, collision onto dry verge; timing and native FPS not yet measured. Custom NPCs remain kinematic (no physical ram displacement).

- P-D157: original fixed junction browser fixture player walk reaches x=298.4, expected <297, identical on unchanged 6696b91 and D-157 with 30 s startup allowance; not a new navigation regression; re-check the raised-sidewalk path separately. D-157 dynamic traffic: native test through Downtown and rural turnarounds, cross-traffic queues, stop-line alignment. Bounded short connections skip invalid curves or unsafe gate spacing; if no legal link, keep straight/stop. Custom Maps retain collision-checked kinematic motion (no authored signal/taxi rules). D-158 safe local bypass/rejoin added; no native FPS result.

- Three r188 migration: native Firefox/Pixel frame time and visual acceptance pending. Matched High WebGPU/WebGL 2, same viewport and route, dry + wet SSR checked separately; software results are not hardware FPS. Align Three declarations when published. Two F041 browser assertions (extra resident tiles; exact collider count after tier change) fail identically on r187 and r188 in software Chromium; not a new acceptance gate.

- F091/F073 coastal/rain laptop (D-151/D-152): Firefox/WebGPU High 1735×801 DPR1. Dry Ocean 59.6→59.3 FPS; median GPU main 11.9→13.4 ms. Fixed gas-station Rain pooled FPS SSR off→on: original 53.0→46.6, revised 52.1→48.6. Revised+SSR: CPU render-call mean 4.4→6.6 ms; intervals ≥25 ms 14%→23%. No GPU timestamps SSR path. Short, no live traffic/agents/audio; repeat full gameplay; no Pixel inference.

## F093/F013: Wheel query baseline (#161 A1, D-168)

- 2026-12-26, Node 24.24 cloud CPU, reference `cf867f1`, `node --experimental-strip-types scripts/benchmark-ground-queries.mjs --reference ../base-checkout`. No renderer, Rapier steps, live actors or GC profiler. Wetness .8; 122 Downtown lane centres × four contacts, 50 repeats (24,400 contacts/run), warm-up then A/B/B/A/A/B/B/A. 4,869 parity points incl. seeded whole-map samples, map-layer edges, 20/40 m seams both signs, parking, quarry and non-finite/out-of-map. Exact surface kind/height, curb and wet/dry wheel samples; same parking plan.
- A per 488 contacts: base 976 + curb 488 = 1,464 scans; B base 488 + curb 488 = 976 (−33.3% ordinary asphalt). A sample rounds 1170.65/1065.80/1187.92/1373.76 ms; B 753.63/721.11/761.81/918.92 ms. Median 1179.29→757.72 ms, 48.33→31.05 μs/contact (−35.7% isolated elapsed). Actual pad/other-surface mix differs; not a whole-frame estimate, GPU or GC result.
- Without `--reference` comparator isolates the caller on current point queries (not old scalar/bounds behavior). A2 measured independently below. Device FPS and rare stalls require matched native F3/stall-diagnosis runs.

## F093/F013: Ordered point index baseline (#161 A2, D-169)

- 2026-12-26 cloud Node 24.24, A1 reference `1a028c9`. `node --experimental-strip-types scripts/benchmark-ground-queries.mjs --reference ../a1-checkout --index-only`. Same 488 wet (.8) asphalt contacts, 50 repeats/run, A/B/B/A/A/B/B/A after warmup. Both arms 488 base + 488 curb calls, same geometry, no renderer/physics step. 11,145 point samples compare exact kind/y, curb, wet/dry wheel answers incl. authored polygon edges, 20/40 m seams/negative coordinates, parking, quarry, non-finite/out-of-map; no change in classification.
- Candidate entries over 122 lane centres: 101,042→3,888 total, mean 828.21→31.87 (−96.15%). Four-wheel samples: 403,786→15,529 over 488 contacts; no fallback. 31,602 media; 10,253 eligible; 19,101 memberships; 1,572 occupied/3,348 grid cells. 76,404 index bytes + 13,396 offsets = 89,800 retained typed-array bytes (~87.7 KiB) per module instance; 13,392 temporary fill cursor bytes, no polygon copies, bounded envelope. Build 14.29 ms (index-only) /16.87 ms (separate cumulative run); not process heap, worker startup or GC measurements.
- A1 timings 810.89/818.64/789.04/833.05 ms; A2 56.34/56.74/60.16/58.81 ms for 24,400 contacts each. Median 814.77→57.77 ms, 33.39→2.37 μs/contact (−92.9%). Separate cumulative pre-A1 reference cf867f1 measured 1090.09→53.34 ms, 44.68→2.19 μs/contact (−95.1%); 4,869 exact parity points. No actual FPS, allocations or GC claim. Compare live simulation per fixed step and stall classes on owner devices; #163 CPU work separate.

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

- Run FPS: native 54.60/57.99; 75% plain 58.24/59.25; 75% FSR 59.12/59.13; 50% plain 53.73/58.88; 50% FSR 59.24/59.74. Scene→canvas: 1735×801; 1301×600; 1301×600→1735×801; 867×400; 867×400→1735×801.
- Caveats: FPS = animation callbacks, not displayed frames. GPU sparse, excludes shadows, world+post summed/sample before percentiles. FSR post alone ~5.7 ms either input.
- Decision: defaults + benchmark unchanged. 50% FSR saves ~4.7 ms median GPU vs native, gains only 3.2 FPS near 60. Plain 50% cheapest GPU, unstable 53.73–58.88, one 133 ms interval unexplained; not evidence FSR removes hitches. Earlier 6-run PR #134 separate: 56.93/58.75/57.35 FPS, GPU p50 14.29/9.44/13.76 ms native/75% plain/75% FSR. Motion image quality unassessed.
- Retest denser world: same laptop/tab focused/viewport/backend/quality/shadows; record deployed commit; separate JSON; compare repeats, GPU, long intervals, mean FPS; check markings/fences/foliage motion. If density = pedestrians/traffic, add matched live-play pass; fixture misses that load.

## Recent open follow-ups

- F141 (D-179): owner visual walkthrough day/night/rain and native startup/streaming/frame-tail check on target Pixel/laptop outstanding. 55 collider/vehicle-barrier hashes identical; small Float32 seam visual-triangle difference. Variable facade/site dimensions retain source generation, embedded warehouse bollard no duplicate. F133/F134 assigned separately; owner acceptance still open.
- F138 (D-185; R036,R065,R079,R081): actual zoning/parcel growth implemented; medium/high-density residential and high-density commercial/industrial models absent, fallback to lower approved density shown. Fill is contiguous on one road side; narrow/steep/overlapping lots reject, vacant fit failures display reason. Conflicting road splits/upgrades/terracing require clearing/resolving affected parcels before repainting; no silent demolition. Registered approach anchors used when available, nominal facade otherwise; native editor latency/visual acceptance and full v2 playable collision/access F139 open. Current limit 96 parcels per edit, 512 parcels/zones, 2,048 placements.
- F137 (D-184; R002,R020,R065,R079,R080): native laptop/Firefox/WebGPU catalog browsing, ghost readability and large-placement-count latency acceptance open. Footprint thumbnails are metadata silhouettes, not model renders; real GLB ghost loads on selection. Preview bounded to nearest 128 placements / 24 sources. Visual/solid/interaction parity in integrated v2 play remains F139; manual-building zoning protection is enforced by F138 growth.
- F136 (D-183; R011,R013,R019,R065,R080): native laptop/Firefox/WebGPU authoring and performance acceptance remain open. Preview/authoring bounded (128 edges, 4,096 normalized points, 16 km); imported unsupported/oversized infrastructure is blocked, no tunnel/stacked bridge interchange. Live v2 physical driving, pedestrians, car-access enforcement for paths and dynamic signal/traffic simulation F139; compiled road/bridge collision and graph verified separately. Full parcel-aware edits and asset placement F137/F138; attached parcel splits protected.
- F135 (D-182; R004,R005,R065,R080): native laptop/Firefox/WebGPU drag latency and visual acceptance remain open. Conservative blocking of protected support or unknown imported profiles/footprints; full profile/parcel/catalog-aware resolution F136–F138. Detailed chunks have real shore faces and shared collision geometry; coarse overview visual-only, full v2 footing/traffic/play F139. Old F075 path retains its existing authored shore safety rules.
- F134 (D-181; R065,R079): native laptop/Firefox camera, tool ownership, ghost readability, larger-city edit latency and retained buffers; real native WebGPU still open. Software Chromium 158 and 147 WebGPU show blank rendering and Dawn “Instance dropped in popErrorScope”; reproduced before opening editor on unchanged main a0c2463. WebGL 2 fallback exercised. F135–F139: complete terrain/profile/zoning/catalog tools, integrated v2 collision/play, persistent history across play, broad native budgets. Existing F133 concurrent-tab revision/storage limitations remain; no claim of cross-tab atomic editing.

- F118 (D-153): Pixel play acceptance open: shift feel, timer/bonus, siren/light, patient load/bay stop.
- F115/F116/F117 (D-148/D-149/D-150): Pixel play acceptance open. F117 death/treatment feel + price; F116 suite/bed/garage/spawn; F115 steering/spray/engine listening.
- Road corners 2026-12-20: screenshots approved; in-game Pixel check open.
- F056 detail levels (D-146): geometry/vertex saving only. Check visible switching moving live play; paired Level 2/3 target hardware before population increase/FPS claim.
- F073 rain layers: 1 m static cover from streamed terrain + authored fallback; not dynamic vehicles, all GLB overhangs, narrow canopies. Procedural optics; SSR opt-in/setting. Fixed view excludes audio, startup transition, movement, AI. Confirm shelter mix + timing owner hardware.
- F056 rat first-use (R016,R059; 2026-12-19): owner Firefox traces 80–83 ms synchronous main-pass rat node build. Warm-up needs native laptop confirmation. Second unnamed MeshBasicMaterial ~52–53 ms + 2 long driving callback gaps unassigned. Sustained GPU main cost untouched.
- F056 resident submission (R016,R059): repeat Civic Square NPC benchmark owner laptop, original vs combined same build. Draw reduction proven, native frame gain not. Density unchanged.
- F114 sounds (D-145; R020,R053; P-013): listening open reload clip vs 1.8 s, both explosions, procedural tick. Play open 20 s countdown, blast, chains. Traffic cars no damage model, don't explode; water doesn't stop countdown.
- Population F069/F079: density + frame pacing live Downtown open; caps raised without local test run requested.
- P-007 tile mesh (F011/F097; R005,R019,R042): laptop 68 ms downtown build + separate material stalls. Clipping/allocation reduced, geometry/lifecycle unchanged. Phase timings attribute spikes; laptop pacing + synchronous activation cost unverified. First-use materials separate.
- F022 presets (D-143; issue #48): no adaptive preset change in play. Manual change may rebuild materials on resume. Unrelated stutter/device pacing unaddressed.
- P-007 streaming stall: relevance cap once dropped physics-required tiles. Fix fits collision footprints in budget before view. Evidence software-rendered; confirm owner laptop original route incl. fixed 160% zoom. Desktop far-edge pop-in zoom 70 owner-check open.
- F113 food (R036,R045): owner visual open. Decorative; no purchase/consumption/interaction. Software WebGL 2 ≠ native/device perf.

## Owner acceptance / tuning still open

- F078 night: Pixel visual lamp density/glow/brake tint/window share + night trace open. Not reported 2026-12-17 checklist. Lamp arms over carriageway re-check open. Real lights capped/tier, device-unmeasured. In progress.
- F093/P-008 driving (R007): feel accepted conditional 14 cm curbs; curb + body roll/dive/squat re-check open. Tune provisional drive force/grip/curb; boat coast/drift/reverse/dock; car damage/grip. No per-wheel spring simulation; planar float, no waves.
- F094 ground: dry device comparison measured (D-167); patch/dry strength, wet/full-world visuals, fine-grain driving shimmer and native GPU timings open. F094 in progress. Foundation verges D-140: authored walls only, not custom props/paved-slab buildings; visual/device open.
- F095 engine audio (R020,R053; D-128): listening road/boat/plane/heli open; one recording set shared, mapped per feed. Permission owner-confirmed Astra + friend verbal unrestricted, recorded asset-licenses/2026-12-15-engine-permission.md; not independent provenance/CC0. Keep legacy until explicit removal. Firefox/device mix/perf unmeasured.
- F096 categories (R053,R064; D-129): no correctness failure. Device mix listening part P-013/F095; sliders don't approve legacy removal. Firefox/full suite not run.
- F092 promenade: bench/lamp density, spurs, night glow Pixel playtest open; two bands join via town sidewalks, not continuous coastal path. In progress.
- F091 water: glitter/foam strength + Pixel cost open; bounded fragment, no extra pass, no device measurement yet. Later look approved D-151; native times still open.
- F090 beach: scenic non-blocking; no swimming/beach sports sim. Pixel frame/appearance playtest open.
- F089 weather: flash intensity, thunder mix, fog Pixel perf open. Software behavior only. Fog regression fixed: stale object-group uniforms; typecheck/Node/build/Chrome pixel + main-island cycle pass; Firefox/native/owner exact view unrechecked (R043,R063,R070).
- F088 fishing: 2 spots, one catch count, no sellable inventory. Bite timing/touch feel playtest open.
- F087 deliveries: pay/par/6 destinations provisional. Pixel HUD/bonus fairness car+foot/touch cancel open. Active job lost reload by design.
- F086 airport: exterior landmarks; tower/hangar/terminal closed, parked plane display. No taxi apron↔strip; flyable starts runway. Owner visual/device perf unmeasured.
- F085 lighthouse: exterior, not climbable/enterable. Beacon visual, no new shadow light. Device perf unmeasured.
- F084 charter: one charter/boat model, no refund/timer. Save restores home berth access, not open-water hull pose. Phone steering/touch open.
- F083 dealer: one garage slot; no resale/trade-in/financing/second slot. Device validation separate Chromium.
- F082 fuel: consumption/reserve/prices provisional. Native/device feel unmeasured.
- F067 infill: owner too sparse first pass; denser 458→540 plants re-check Pixel open. East oceanfront x≈305..347 open by design, shallow standard houses. `north-back-2` ranch reference never placed, harmless; clean if F066 revisited. Spec pinned `&shadows=original`.
- F064 touch: Pixel joystick good; button margin, camera-button and aim/fire feel (toggle vs hold, soft-lock cone) re-check open. Boat/flight controls, rain run, Safari/iOS open. D-118 capture: 30 s WebGPU High walk/run/steal/drive 60 FPS p99 16.8/max 17.1 ms.
- F133–F140 editor v2 (planned D-175): [implementation/acceptance plan](MAP_EDITOR_V2.md). Open: v1 migration and large-map native edit budgets/storage, procedural road/parcel/height seam correctness, all-asset placement roles, deterministic zoning and original-world copy coverage; desktop editor primary, Pixel gameplay separate. F133–F139 runtime built; all native/device gates remain open. No native performance claim.
- F140 original fork: 4 m raster shore/height/material approximation, regenerated road cross-sections/foot routes/turnaround details, quarry independent lake and deep pit unsupported, some static site trim/collision approximate or grouped (not individual edit), dynamic source portals/quests/actors/boats/flight not equivalent. Visible copy coverage explained in Cities. Native laptop Firefox/WebGPU and Pixel play/drive + dense-map frame-tail/heap open. No original world or v1 save overwrite.
- F075 editor v1: one local slot (JSON retain more), 192 m workspace, top-down, same-grade roads, sandbox. No bridge/tunnel, original-island edit, swim/aircraft, imports, missions, published maps. Device editor/play perf + advanced traffic policies open; D-118 covers original island, not editor.
- F070 events: breakdown ambient idle non-blocking driver; no help/tow/burglary. D-116 supermarket/pier/café separate. Pacing feedback open. Pixel FPS evidence D-118 city/coast 60.
- F077 shops: staff/customers non-blocking scripted local, no full navigation/purchase. Placement/pacing playtest open; no laptop/phone perf claim. Events F070 separate.
- F098/F099 island/rural (R004,R011,R074): owner visual + device pacing causeway/rural/return unmeasured. Use regular Pixel play, not inspection/tilebench. Prison/downtown separate; no dense-block capacity implied.
- F100 prison: owner visual/device perf open. Static exterior, gates free roam, buildings closed, sports scenic. Native/Firefox unverified.
- F102 downtown (R011,R075): owner visual/device perf open. Side-street tips + waterfront corridor future parcels/paths. Native/Firefox unclaimed.
- F103 skyline: owner/device pacing open. Exterior only; no interiors/rooftops/later parcels. Native/Firefox unclaimed.
- F105 shops (R067,R075): owner visual/device open. Furniture/routines scenic; no transactions/records/licensed music. Rooms streamed indoor sessions, not see-through connected.
- F106 deck: owner/device pacing open. Display cars/kiosk/signs scenery; no paid parking/storage/autonomous parking/traffic routing. Save format unchanged.
- F107 waterfront: owner visual/phone pacing open. Lanterns night material, no dynamic light. Lookout scenery; no berth/fishing/NPC routine; F108 street life.
- F091/F094 rollout: South Beach approved, two-island requested. Rollout visual + Pixel pacing open; screenshots software WebGL 2. No new reflection pass. Old failures then: 3 island assertions (NE road tiers, supermarket collision, tidal collider) + F042 swim 2.1337890625 vs 2 m both builds; island grid later fixed, entry/return check covers swim transitions.

## Accepted, limits kept

- Accepted 2026-12-17: F112 bus stops (curbside dwell; no bays/boarding/economy), F110 construction (forklift/arm scenic), F111 lifeguard (solid tower, no walk-under/rescue; spec no Playwright), F108 bustle (no matched Pixel capture/perf claim; quiet night on admission), F104 square/park (static fountain, no events/sports/seated routines, unsignalized zebra), F073 puddles D-139 (visual only, grip unchanged, may revisit).
- F073 fast reflection historical, default superseded D-151: SSR misses off-screen scenery, half-res thin water can vanish, sky gradient on misses, no reflected clouds, first wet frame may compile. Pixel pacing/MRT cost unverified. Keep WebGL 2 fallback.
- Pages hosting live subpath, deployment/page/manifest verified; F063 separate. Taxi: paved lanes + fitted turns only, no arbitrary multi-junction navigation; owner drivability open. F074 saves origin/profile-local, no sync; future unlocks need schema. F071/F072 originally software Chromium only; F074 durable garage.

## Performance / streaming knowledge

- Laptop profiling (D-108/D-111/D-112/D-113; issue #43): CPU material builds explain some long frames, not all. Stutter without shadows; mismatched shadow runs / no loading events don't prove GPU stall. Batching/tile/physics cut isolated work, no proven laptop FPS gain. Don't skip shadow refresh without caster/animation evidence. Use ordinary traces / baseline switches A/B. D-118 gates closed; laptop best effort.
- Actor visibility (F056, R016/R019/R023/R059/R061): conservative skin culling only pose bounds miss view. Software draw comparison ≠ device FPS. Native/device validation separate. Rain reflection keeps original visibility.
- Shader uploads (F056, R016/R023/R059/R061): Firefox `GPUQueue.writeBuffer` CPU under Three uniform bindings, not tile geometry. Share app terrain params; never intercept/suppress Three writes globally. WebGL 2 counts calls/bytes, no native GPU claim. Laptop frame/FPS unverified.
- Material prep (F056, R016/R023/R059/R061): laptop palm 41 ms, lamp 53 ms first capture; duplicate cache/GPU compile unproven. Quay WebGL 2 A/B no synchronous target main build initial presentation. Native/device pacing unverified. Variants/shadow pass not guaranteed warm. Two F033/F034 fixtures stale prop count fail main+branch; shared-lamp fixture covers fallback/teardown.
- D-106 diagnostics: camera presets implemented D-119. Confirm feel/gait/sprint sound owner devices; touch emulation ≠ physical. Local smoke can't find owner bottleneck. GPU pass timing needs supported recognized WebGPU. D-107 WebGL 2 whole-render samples, not per-pass. Laptop extension validity + recorder effect owner test open. Missing samples ≠ zero.
- F069 traffic: 6-car cap focused regressions + short laptop comparisons PROGRESS. Signal crossing initial 18 s p99 37.9 vs 28.4 ms cap4; one car waited 35.5 s. Limited observation, not island gridlock/perf verdict. F056 closed D-118; remaining gameplay gridlock. Longer representative routes + tail profile still useful; `profile=benchmark` disables traffic.
- D-119 regression: 3 older Chromium delivery routes fail drop-off main `edf5719` + playtest branch before workshop. Targeted garage test independent. Older failure open; delivery logic unchanged there.

## Problem register

| ID | Pri | Problem / risk | Next action | Status |
|---|---|---|---|---|
| P-001 | High | 96 Polyfork meshes CC BY 4.0 inventoried; 24 no embedded notices. Slipway ramp page inaccessible; 16 no-notice matched model pages + triangle counts | Keep separate evidence asset-licenses/README.md; get direct slipway confirmation; F004 enforces approvals/hashes/credits/coverage; review additions individually | Open |
| P-002 | High | Firefox integrated-GPU baseline recorded; Chrome supplemental profiles; paired F013 auto vs forced WebGL 2 uncollected/deferred | Superseded D-118: laptop baseline no gate; phone/modern target, laptop best effort | Closed (superseded) |
| P-003 | High | Was: Firefox no WebGPU API; Chrome API no adapter, WebGL 2 UHD 620 Mesa; laptop native unverified | Resolved D-118 Pixel Chrome native WebGPU 30 s High shadows p99 16.8 ms GPU timestamps. Laptop WebGL 2 only; no same-hardware backend comparison | Closed |
| P-004 | Medium | Cross-tile road/navigation seams | F035–F037 directed vehicle seams/queued turns; F038 pedestrian navigation | Open |
| P-005 | Medium | Browser/OS may reserve F3 | Visible Diagnostics (F3) button; confirm physical F3 owner Firefox/Chrome | Open |
| P-006 | Medium | 800 m graybox NE widening/harbor owner-reviewed; camera/prop thresholds unresolved | Review F029 smoothing + reverse chassis facing owner hardware, dock/transport framing. Bridge landings reserve future regions | Open |
| P-007 | High | Streaming may remove collision / pop-in | F014 walking/island, F031 boat hull/shore/dock/limit/return protect. Extend faster actors, profile target. Distance-prioritized 16-tile cap since 2026-12-17 wide desktop view killed scene laptop; zoom-70 far pop-in owner-check. Pixel D-118 117 mesh + 116 activate, none >33.3 ms; not pop-in/faster-actor proof. F097 40 m accepted 2026-12-17, rare far pop-in very fast | Open |
| P-008 | Medium | Car/boat feel tuning | F030/F031 thresholds provisional. F093 per-wheel + 14 cm curbs, body visual, no spring sim; feel accepted conditional doubling, re-check open. Tune profiles + boat; planar float no waves | Open |
| P-009 | Medium | Detailed NPC behavior undecided | F050 contact/vehicle reactions; F079 routines; F081 avoidance/bubbles/phone witness. Bench/voice/deeper social separate scope | Open |
| P-010 | Medium | Interiors must not share live exterior resources | F061 serialized teardown/recreate; round trips/restart disposal/stable IDs. Rare failures rollback; device door load unmeasured | Resolved |
| P-011 | Medium | Rapier externalized: JS 5,435.03/1,992.27 gzip → 1,324.38/361.90 kB; WASM 3,082.10/1,187.63 kB. Vite warns >500 kB | Keep verified binary, ship generated assets; profile JS splitting before startup-gain claim. Paired laptop measurement PROGRESS | Open |
| P-012 | Low | D-088 audio no Freesound IDs/URLs. Owner confirms 17-file batch CC0 1.0; 14 public after D-121. Batch confirmation + hashes recorded; source pages not reopenable from repo | Add per-file URLs only if owner supplies; never infer names/tags | Open |
| P-013 | Low | F055 mix/loops + F076 engine levels automated only. Listening 2026-12-13 keyboard-like → noise/formant/drive/jitter; round 2 bright → duller steps, rolled engine top/sub-bass, honking. Top five siren 30 m cutoff, crash/prop, squeal/road/wind, boat/aircraft, splash/swim/land/hurt unheard. F095/F096/F114 add samples/categories/reload/explosions | Owner playtest timbre, honk, siren cutoff/pan, crash materials, squeal, boat/aircraft, feedback, SFX/ambience, coast/night crossfade/loops; tune from review only | Open |

## Legacy open notes (pre-D-118 unless stated)

- F032–F034 props (D-064): masses/colliders/impulses provisional; F033 proxies/impacts fitted, threshold/impulse tuning open; F034 distant unload/reset. No owner benchmark.
- F036/F037 traffic: populations/braking provisional; blocked-exit + right turns verified; left turns/wider tuning excluded. Native/owner perf unverified.
- Phase 5: viewport/rig changed workload; recheck baseline recorded viewport. Gate later D-118.
- F040 finish: laptop quay finished/original 1920×993 High WebGL 2 mean 16.666/16.868, p95 17.2/18.3, p99 18/31 ms (365/362 samples). No mean penalty; tail outlier inconclusive.
- F041 shadows (D-071): shadowed mean 16.952–17.145, p95 17.3–19.8, p99 32.6–33.4; original 16.714–16.717, 17.0–17.3, 18.0–18.9 ms. Bias -0.0002/lift 0.08 m provisional. Historical after D-118.
- F049 day cycle: tall off-screen objects exceed F041 caster reach dawn/dusk; cadence/phase provisional. Compare pinned phases before frame claims.
- F067 profile `north-west-1`: shadowed 16.803/17.6/19.6, original 16.850/18.0/19.8 ms mean/p95/p99. Visual open above. Spec pinned `&shadows=original` like F018/F040 comparisons.
- F042 swimming (D-073): speed 2 m/s, float 0.35 m, prone idle rig provisional; no swim clip. Water walls session-owned. Verification 2026-12-10 Node/build/Chrome/Firefox pass; full suite/native/perf unclaimed.
- F043/F044/F045/F046: D-074 superseded D-086 bike. Arcade motion/taxi stopping provisional; no native/integrated perf evidence.
- F047 wildlife: alligator deferred D-077; crocodile land, crab sand. F048 transfer: no cabin clips/shared door, exact hands excluded. F050/F051: radii/prediction/panic provisional, ejected ≤2, may reject, no door art.
- F052/F053 combat: spread/aim/health provisional; scenery only then, death later F117, mobile combat via touch aim/fire, Pixel feel open. F054 police: paved+bounded detours, early officer deploy, no off-map/airborne; occlusion solid colliders.
- F030: parked:8 4.56 m/s integrity 0.923 no smoke; parked:1 fixture resolved, rules unchanged.
- F043 bike (D-086): 260 kg, accel/traction/turn/reverse/banking provisional; upright proxy, no suspension/balance/wheel rig. Owner feel/perf open.
- F068 signals (D-087): 8/2/1/12/2/1 s + 8 verge placements provisional; green wait for reservation correct; poles decorative, no fines/police policy.
- F057/F058/F059: cash/completion originally session-reset, persistence later F074; driven car re-offer only after tile restores fresh; unload/disabled ends contract.
