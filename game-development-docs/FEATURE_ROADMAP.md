# Feature roadmap — v0.2

- Authoritative execution queue: table order, not ID magnitude. IDs and completed rows permanent. `[ ]` not built, `[~]` work started/built awaiting acceptance, `[!]` blocked, `[x]` verified complete. See [progress](PROGRESS.md) and [problems](PROBLEMS.md).
- Before each feature: explain scope/paths/dependencies/tests, get explicit owner assignment (D-012); no automatic next task or silent reorder. F101 is a parent brief, not an executable task.
- Next unimplemented: F126 → F127 → F128 → F129 → F060 → F063 (release last). F064 still lacks transport touch controls. F114 implemented, acceptance open. F132/F141/F133–F140 were separately assigned before F126–F129; native editor acceptance remains open.
- Full prior descriptions and measured history: [pre-cleanup roadmap](https://github.com/Jan-coder103/openvice/blob/46a4efd8fbd362d162c4e7e93d90688efded0e0a/game-development-docs/FEATURE_ROADMAP.md).

| Status | ID | Phase | Feature | Requirements | Scope / acceptance / open |
|---|---|---|---|---|---|
| [x] | F001 | 0 | Repository and dependency bootstrap | R027,R028,R032,R034,R056,R060,R061 | Pin TS/Three/Rapier, advisories checked; startup/typecheck/build pass. |
| [x] | F002 | 0 | Module boundaries and conventions | R032 | Ownership + typed contracts documented; dependency direction checked. |
| [x] | F065 | 0 | Model folder organization | R002,R020,R026 | Owner categories; 58 GLBs unchanged; inventory + shipping credits recorded. |
| [x] | F003 | 0 | CI and main-world smoke test | R024,R032,R060,R061 | Main-world automated checks; Firefox/Chrome WebGPU + forced WebGL 2 smoke or blockers recorded. |
| [x] | F004 | 0 | Asset registry and license inventory | R002,R020 | Asset metadata registered; unverified redistribution blocked. |
| [x] | F005 | 1 | Main scene and render loop | R001,R003,R010,R060,R061 | Clean start/teardown, WebGPU + automatic WebGL 2 fallback; both backends Firefox/Chrome or blockers. |
| [x] | F006 | 1 | Fixed-step physics adapter | R017,R056 | Rapier adapter owns bodies/colliders/cleanup; equal motion 30/60 FPS. |
| [x] | F007 | 1 | Input action mapping | R027,R035 | Keyboard actions device/sim independent. |
| [x] | F008 | 1 | Walking controller and collisions | R006,R010,R035,R037 | WASD land movement; obstacles block. |
| [x] | F009 | 1 | Fixed walking camera | R035,R055 | Elevated downward perspective, narrow configurable FOV; fixed north-up walking. |
| [x] | F010 | 1 | World context and tile identity | R005,R048 | Stable IDs; future context separation documented. |
| [x] | F011 | 1 | Tile streaming lifecycle | R005,R042 | Bounded load/unload, safe collision. |
| [x] | F012 | 1 | F3 diagnostic overlay | R023 | FPS/triangles/draw calls/tile+actor counts/collision toggles work; D-159 optional traffic arrows. |
| [x] | F013 | 1 | Opt-in profiling and benchmark route | R016,R023,R059,R061 | F3 diagnostics and route trace working; native baseline D-118. Matched backend comparison and exact budgets open. |
| [x] | F014 | 2 | Island layout and bridges | R004,R011,R033,R036,R057,R058 | Designed roads across tiles, ~800 m Florida Keys island; bridge approaches + quay safe; owner layout feedback applied. |
| [x] | F015 | 2 | Roads sidewalks and surface types | R036,R040 | Asphalt/dirt consistent across tiles. |
| [x] | F016 | 2 | Buildings and recognizable landmarks | R011,R036,R057,R058 | Gas station/supermarket/marina recur; seeded ≥20 houses, several shops, no overlaps. |
| [x] | F017 | 2 | Water beaches and dock geometry | R004,R036,R041,R057 | Coast/beaches/usable dock; walking boundary safe. |
| [x] | F018 | 2 | Fixed warm directional lighting | R003,R019,R043 | Colorful low-angle light stable across reload. |
| [x] | F019 | 2 | Bottom-left minimap | R044 | Minimap position/north-up agree world coords. |
| [x] | F020 | 3 | Seeded trees and bushes | R002,R012,R033,R057,R058 | Registered palm + ≥2 shrubs from `public/models/vegetation/`; seeded gardens/palms/trees/bushes reproducible, roads/paths/entrances clear. |
| [x] | F021 | 3 | Instancing culling and resource cache | R005,R016,R059 | Shared geometry/materials, cull/instance scenery; bounded resources repeated visits + teardown cleanup. |
| [x] | F066 | 3 | Static island model integration | R002,R004,R020,R036,R057,R058 | House/shop/gas-canopy GLBs on lots/landmarks; boardwalk/pier/shore props fit quay/dock/beach; stable placements, clear approaches, collision verified reload + tile boundaries. |
| [x] | F022 | 3 | Fixed graphics presets | R021,R059 | High/Balanced/Low in Settings, selection retained, never auto-switch (D-143). |
| [x] | F023 | 3 | Local ambient litter and lazy loading | R002,R022,R045,R058 | Registered bottle/cup litter; detail defers at speed, unloads offscreen; no collision change. |
| [x] | F024 | 4 | Shared vehicle data and lifecycle | R007,R008,R041 | Vehicle strategies share occupancy/lifecycle contracts. |
| [x] | F025 | 4 | Local parked car spawning | R002,R039 | Registered minivan/pickup/delivery van parked spawns fit sites, unload safely. |
| [x] | F026 | 4 | Vacant vehicle entry and exit | R037,R047 | Empty vehicles only; safe exits. |
| [x] | F027 | 4 | Semi-realistic car dynamics | R040,R056 | Arcade handling over Rapier: mass/inertia, speed/braking understeer, throttle oversteer where apt. |
| [x] | F028 | 4 | Surface-dependent traction | R040 | Dirt measurably less grip than asphalt. |
| [x] | F029 | 4 | Driving camera and minimap | R035,R044,R055 | Smoothed heading-follow driving + owner orbit; minimap shares heading, full map north-up. |
| [x] | F030 | 4 | Vehicle damage state and smoke | R046 | Damage cuts acceleration, eventually disables driving. |
| [x] | F031 | 4 | Boat physics and docking | R002,R041,R056 | Registered fishing boat separate physics; dock access, turn/drift/coast. |
| [x] | F032 | 4 | Interactive prop registry | R002,R049 | Street lights/fences/bins by asset ID, authored colliders/attributes for F033. |
| [x] | F033 | 4 | Knockable lights fences and bins | R049,R056 | Vehicle impacts activate physics props. |
| [x] | F034 | 4 | Transient prop reset and cleanup | R042,R050 | Offscreen unload/return restores props, no pop-in. |
| [x] | F035 | 5 | Traffic lane graph | R013 | Lane routes connect across tiles. |
| [x] | F036 | 5 | Local NPC vehicle traffic | R013,R039 | Traffic follows lanes, despawns beyond relevance. |
| [x] | F037 | 5 | Traffic intersection behavior | R013 | Benchmark route avoids routine deadlocks. D-157 dynamic local link choice built; owner driving acceptance pending. D-158 safe blockage bypass/rejoin built; native driving checks open. |
| [x] | F038 | 5 | NPC navigation and population | R002,R014,R051 | Pedestrians spawn locally, navigate sidewalks; suburban resident initial model, owner scope approval. |
| [x] | F039 | 5 | Pedestrian activity variants | R014,R051 | Occasional jogging resident; phone/bench future candidates, not this pass. |
| [x] | F040 | 6 | Material and texture upgrades | R020,R061 | Improved materials, no gameplay change. |
| [x] | F041 | 6 | Lighting shadows and visual polish | R003,R019,R061 | Visual upgrade within measured budget; gate closed D-118. |
| [~] | F067 | 6 | Neighborhood and vegetation infill | R011,R020,R045,R059 | OPEN acceptance: fill empty frontages houses + varied planting; entrances/sidewalks/sight lines/streaming/collision preserved; matching-view compare + profile richer island. |
| [x] | F042 | 6 | Swimming and open-water boat exit | R006,R037,R041 | Safe water enter/leave; slow boat exit to clear water, obstructed/unsafe rejected, dock exit kept. |
| [x] | F043 | 6 | Motorcycle dynamics | R007 | Distinct handling, safe transitions; sport bike separate handling, rider/banking, exit/reentry, streaming/cleanup (D-086). |
| [x] | F044 | 6 | Helicopter flight | R008 | Controlled flight, safe landing clear supported terrain, streaming. |
| [x] | F045 | 6 | Plane flight | R008 | Takeoff/flight/landing/streaming verified. |
| [x] | F046 | 6 | Passenger taxi mode | R009 | Passenger ride, no driver controls; reachable road stop from full map. |
| [x] | F047 | 6 | First shoreline wildlife | R002,R004 | One shore crab beach scuttle + one crocodile dry-bank idle/walk; exact clips, bounded residency/teardown; distinct alligator deferred. |
| [x] | F048 | 6 | Vehicle entry animations | R018 | Entry animations sync occupancy state. |
| [x] | F049 | 6 | Day night cycle | R043 | Four 120 s poses, 2 s eased transitions, warm dawn/dusk, readable moonlight, weaker night shadows. |
| [x] | F050 | 6 | Solid pedestrians and local reactions | R018,R051 | Pedestrians flee encroaching car, walk away walking contact, fall/get up/run sprint collision. |
| [x] | F051 | 7 | Occupied vehicle takeover | R047 | Supported side exit + reachable stopped car → same chassis control; driver falls/gets up/runs; taxi input dedicated. |
| [x] | F052 | 7 | Weapons and combat | R052 | Wheel hands/pistol/snowball; mouse heading, aimed pace/spread, first-hit scenery, visible throw; no NPC weapon response/police here. |
| [x] | F053 | 7 | Health HUD | R044,R052 | Minimap footer health + real vehicle impacts, seat/wear independent; no death/respawn/armor here (respawn D-150). |
| [x] | F054 | 7 | Police and wanted system | R052 | 1–2 stars, delayed offscreen cruiser, blocked sight cones, last-seen search, timed decay; detail GAME_DESIGN. |
| [x] | F055 | 7 | Audio integration | R053 | Registered audio on events, footsteps + local ambience, scene-owned release; assets D-088/D-089, ownership D-090. |
| [x] | F068 | 7 | Working traffic lights | R013,R020,R045 | Traffic-light model selected junctions; phases/stop lines agree AI; no conflicting greens, blocked exits clear. |
| [x] | F069 | 7 | Increased local traffic density | R013,R016,R039,R045,R059 | More encounters above initial 4-car cap, no visible spawn/routine gridlock; same-route counts/queues/frame timings target laptop. |
| [x] | F056 | 7 | Sandbox performance and detail gate | R016,R029,R045,R053,R059 | Living world playable without missions; benchmarks pass, gate closed D-118. |
| [x] | F057 | 8 | Economy and money rewards | R030,R054 | Zero-start wallet, each completion once; cash + reward notice; spending deferred then. |
| [x] | F058 | 8 | Reusable mission framework | R030,R054 | Supermarket→marina parcel cancel/retry, $150 once/session; markers/cleanup verified. |
| [x] | F059 | 8 | Repeatable theft delivery missions | R030 | Two beach contracts $200/valid stopped handoff assigned car; cancel/wrong/lost car no pay. |
| [x] | F061 | 9 | Interior world context transitions | R048 | Doors switch isolated contexts; island rebuild stable IDs, safe frontage return. |
| [x] | F062 | 9 | First enterable building interiors | R048 | Marina office + supermarket free-roam rooms, solid furniture, marked exits. |
| [x] | F072 | 9 | Workshop and personal garage | R062 | Earned cash repair/repaint; store/retrieve favorite in session; cross-restart via F074. |
| [x] | F071 | 11 | Procedural building interiors | R048 | Distinct reproducible room/building from stable ID/category/footprint; on-demand load, safe entry/exits/routes; F061/F062 boundary. |
| [x] | F073 | 9 | Tropical rain showers | R063 | Short showers, rain audio, wet asphalt less grip, drying; D-139 puddles/runoff held 30 s fade 3 s; no flooding; owner accepted 2026-12-17; stronger puddle reflections D-188, native visual recheck open. |
| [x] | F074 | 9 | Local save, resume and pause menu | R064 | Resume validated outdoor spot with cash/jobs/stored vehicle; Esc resume/exit/settings/confirmed reset; ambient actors regenerate. |
| [~] | F064 | 10 | Mobile input and performance support | R027 | Built touch walk/drive/interaction/pause, camera, loadout, aim/fire/reload. Boat/flight controls still missing; Pixel input/performance and Safari/iOS open. |
| [x] | F077 | 11 | Living shops and roadside food | R045,R048,R066 | Staff/customer door+counter routines supermarket/café/snack stand/food truck; on F061/F062/F071 before F070. |
| [x] | F070 | 11 | Local random events | R018,R042,R045 | Breakdown, orange pickup/return, dockside catch, café rain shelter; ≤1 active event, optional, no economy impact. |
| [x] | F076 | 9 | Dynamic procedural engine sound | R053 | After F055 (D-109): virtual gearbox auto shift/kickdown/idle player, pops/bangs sport-bike/pickup only, capped nearest-traffic voices; procedural WebAudio; listening P-013 open. |
| [x] | F075 | 11 | Map editor | R065 | Paint land mask/materials, heights, Bézier roads + directed traffic preview, place/rotate props, lasso seeded vegetation, save/import/export JSON; custom sandbox from editor/title. |
| [x] | F078 | 9 | Night lighting | R003,R019,R043 | Owner accepted night lighting + lamp arms 2026-12-30 (D-189): before F060 (D-120) headlights/taillights/brake lights driven cars + bike (parked dark, boat excluded), ~60% windows warm night, knockdown street lights dense boulevard/sparse local, pooled dynamic lights + player-headlight shadows, additive glow unlit materials; night only; lamp arms turned over carriageway 2026-12-17. |
| [x] | F079 | 12 | NPC daily routines | R014,R045,R051,R067 | Day/night population: early movement, midday shops/boulevard, evening home, quiet night cars parked near houses; bounded residency, no distant sim. |
| [x] | F080 | 12 | Fixed ambient scenes | R018,R045,R067 | Fixed authored scenes stream with relevance: musician, market stall, beachgoers, jogging group, playground children; bounded non-blocking. |
| [x] | F081 | 12 | NPC reactions to the player | R018,R051,R067 | Jump aside close vehicle, speech-bubble scold (voice later), witness phone after crash readable; throttled, never trap player. |
| [x] | F082 | 12 | Fuel system and gas station refuelling | R007,R045,R068 | Driven road vehicles consume fuel, refuel under widened translucent canopy for cash; low/empty readable, stranded recoverable, consumption not a chore. |
| [x] | F083 | 12 | Car dealership | R007,R045,R062,R068 | Walk-in glass showroom + fenced lot catalog/stock; buy cash → ownership garage/save (F072/F074), no duplicates. |
| [x] | F084 | 12 | Larger harbor with boat sales and rental | R004,R041,R068 | Harbor boats buy/rent cash; berths/boarding/return collision-safe; owned/rented survives save. |
| [x] | F085 | 12 | Lighthouse | R004,R011,R069 | Lighthouse rotating night beam reuses F078 budget; reachable approach, stable placement, streaming-safe collision. |
| [~] | F086 | 12 | Small airport | R008,R011,R069 | OPEN owner Pixel visual acceptance: runway → Palm Field airport tower/apron/markings/parked aircraft; plane/helicopter takeoff/landing/streaming verified. |
| [~] | F087 | 12 | Supermarket delivery jobs | R009,R045,R068 | OPEN owner Pixel acceptance: repeatable supermarket deliveries cash, markers, timer/condition readable, no story; eight rotating routes (incl. Portside) distance base pay + par speed bonus built. |
| [x] | F088 | 12 | Fishing | R004,R018,R069 | Fish shore/dock cast/wait/bite/catch; catches recorded simply; F070 dockside event separate. |
| [x] | F089 | 12 | Lightning and fog weather | R043,R063,R070 | Lightning chance + thunder in showers, fog smooth visibility; quality tiers, collision geometry never unfairly hidden; stale-fog fix render-shared uniforms, Chrome regressions passed. |
| [x] | F090 | 12 | Fuller beach life | R004,R045,R067 | Daytime beachgoers/towels/umbrellas/shore activity, thins night/rain, ambient budget. |
| [~] | F091 | 12 | Water visual rework | R003,R004,R019,R070 | OPEN owner Pixel acceptance: richer water low measured cost target phone, WebGL 2 correct; South Beach look both islands shelf color/broken crests/natural-shore foam existing pass, quay calmer; D-151/D-152 ocean/SSR settings. |
| [~] | F092 | 12 | Promenade | R004,R011,R045,R070 | OPEN acceptance: seafront promenade beach/pier/harbor, lamps/benches, clear walk/drive boundaries, F078 lighting + F080 scenes integrated. |
| [x] | F093 | 12 | Curbs and per-wheel player physics | R007,R071 | Owner accepted 14 cm curbs, body roll and car feel 2026-12-30 (D-189): sidewalks 14 cm arcade curb (7→14 owner 2026-12-17) drops crossings/driveways; player car (bike 2 wheels) per-wheel grip/load/drivetrain, NPC cheap; minivan/taxi FWD, pickup/delivery RWD, no handbrake, progressive breakaway; boat handling/tuning remains P-008. |
| [~] | F094 | 12 | Procedural ground texture | R003,R019,R072 | OPEN Pixel wet/full-world visual acceptance; dry #162 A/B/C measured, B generated mipmapped noise maps default (D-167): textured flat ground — grass/dry spots, asphalt tone/grain, sand/dirt grain, concrete tint/joints, no image asset; fine grain distance-fades anti-shimmer; High both scales, Balanced large, Low flat; South Beach palette both islands, stronger patches, wet margins; asphalt/concrete/custom existing finish; D-140 soil/grass building footprints. |
| [x] | F095 | 12 | Supplied player engine audio | R020,R053 | Owner accepted car sound 2026-12-30 (D-189); legacy deletion still separate decision: ahead story, depends F055/F076 + recorded permission; replace all player vehicle engine audio, legacy disabled retained, NPC unchanged; D-128 Astra provenance informal unrestricted permission, no CC0; sample playback implemented, tests/build/Chrome checks passed, unlock/master/teardown/isolation covered. |
| [x] | F096 | 12 | Audio category settings | R053,R064 | After F095 before story, depends F055/F074/F095: persistent Footsteps/Engines/Siren/Gunshots sliders under master, Escape Settings; defaults current mix, multiply master, active+future playback, survive pause/reload; tests/build/Chrome check passed (D-129). |
| [~] | F098 | 13 | Second island and east bridge | R004,R019,R036,R074 | OPEN owner visual/device review: extend east/northeast bridge same world, west bridge unchanged; second island ~original length ~2× wide land footprint; shoreline/landing/road spine first, rural near arrival, downtown far end reserved; safe foot/car crossing, seam streaming/collision, map, saves; 160 m causeway, 800×598 m land implemented. |
| [~] | F099 | 13 | Rural approach and local roads | R011,R045,R074 | OPEN owner visual/device review: after F098 rural fill open land/scattered buildings/greenery, local roads to spine, prison site reserved, downtown transition readable; paths/traffic/bounded residency; two country roads, three crossings, eight houses, seeded vegetation implemented. |
| [~] | F100 | 13 | Rural prison landmark | R011,R074 | OPEN owner visual/device review: Heron Key Correctional Center pentagonal fence, five towers, second fence, two open gates access drive; walk yard basketball/picnic/outdoor gym; four shells closed; no prison systems/missions. |
| [~] | F102 | 13 | Downtown streets and crossings | R011,R036,R074,R075 | OPEN owner visual/device review: east spine → NY-inspired grid, rural-urban transition; 5×4 grid ~220×253 m outer axes, twenty blocks, six cross streets, four avenues; sidewalks/curb cuts/crossings, three signalized boulevard junctions; parcels/routes reserved F103–F107; drive/walk/signal Chromium verified. |
| [~] | F103 | 13 | Art Deco skyline and street frontage | R019,R036,R075 | OPEN owner visual/device review: Marlin Tower 77.2 m spire + six lower pastel Art Deco shells (four 21–32 m street) skyline-2..4, open arcades closed doors; tile collision, day/night windows, upper cutaway only camera-blocking; sidewalk/collision/camera tested. |
| [x] | F104 | 13 | Civic square and shaded pocket park | R011,R045,R075 | Fountain plaza, shaded park and zebra shortcut; clear walking links, tile solids, no events/sports; accepted 2026-12-17. |
| [~] | F105 | 13 | Diner and record shop interiors | R036,R045,R067,R075 | OPEN owner visual/device review: Sunline Diner booths/staffed counter + Paradise Records browsing displays reserved parcels; tile-clipped façades → separate rooms, staffed counter + one visitor each; sidewalk-interior round trips/cleanup; no purchases/music licensing/economy. |
| [~] | F106 | 13 | Public parking deck | R007,R011,R064,R075 | OPEN owner visual/device review: Public Parking south-frontage-4 two open concrete levels, east car + west pedestrian ramps, marked bays, railings, service kiosk; public not owned storage; traction/ramp/edge collision, both decks, safe exit/checkpoint, save format unchanged. |
| [~] | F107 | 13 | Waterfront promenade and sunset lookout | R004,R011,R070,R075 | OPEN owner visual/device review: square → bayside promenade + viewing pier; shade/benches/F078 lighting; pocket-park crossing, planted parkway, 114 m promenade, railed timber pier compass-rose lookout; ordinary tiles day/night finish; walking loop/rail/collision/shore transitions; no harbor service/boat mechanics. |
| [x] | F108 | 13 | Downtown bustle and performance pass | R016,R019,R045,R067,R075 | Lunch/dusk plaza and diner routines, quiet nights, existing caps; bustle accepted 2026-12-17; matched Pixel trace open. |
| [x] | F109 | 14 | Rural farm | R011,R045,R074 | Heron Key Farm: track, barn/coop, fenced pasture, two cows/three chickens, FM marker; no farming economy; accepted. |
| [x] | F110 | 14 | Construction sites | R011,R045,R075 | City construction frame/crane and rural yard, equipment/worker cast, clear paths; no construction simulation; accepted. |
| [x] | F111 | 14 | Lifeguard and beach hut | R004,R045,R070 | South beach solid tower/hut and daylight lifeguard patrol, LG marker; no rescue; accepted. |
| [x] | F112 | 14 | Bus stops that buses use | R011,R045,R075 | Four served stops, 14 behind-sidewalk shelters, same-lane 3.8 s dwell with safe gates; no tickets/boarding; accepted. |
| [x] | F113 | 14 | Food props in scenes | R036,R045 | Owner accepted food props 2026-12-30 (D-189): four registered models dress Sunline Diner plates, Palm Cup pastry case, supermarket bread shelf, Sunset Snacks counter; static locally resident, no colliders/interactions/purchases. |
| [~] | F114 | 14 | Remaining sound files | R020,R053 | D-145 built: magazine/reload audio, resident cars explode after 20 s smoke, procedural impact cue replaces removed samples. Owner listening/play acceptance open. |
| [~] | F115 | 15 | Jet ski rental | R011,R045,R076 | In progress (D-148, owner 2026-12-20): $40 Harbor Charters rental, south charter finger, agile profile stern spray, docked return like rented boats, no races; owner Pixel play/listening open. |
| [~] | F116 | 15 | Motel safehouse | R036,R064,R076 | Palms Motel first island: buy $1500 reception, ownership save, owner suite bed skips dusk/night morning + heals, garage shared stored-car slot, restart spawn no resume place, MT marker; owner Pixel acceptance open (D-149). |
| [~] | F117 | 15 | Hospital and respawn | R036,R045,R076 | Hospital marked entrance; death respawn there not default spawn; landmark/respawn first, no interior treatment sim; prerequisite F118; built detail + treatment/death rules D-150; owner accepted hospital look + death respawn 2026-12-30 (D-189), treatment price/cast/marker checks remain open. |
| [~] | F118 | 15 | Emergency callouts | R011,R045,R076 | Board hospital ambulance = shift; collect injured, deliver bay, readable bonus timer, base + speed bonus, chain escalation, no fail softlock; built detail D-153, owner Pixel acceptance open. |
| [x] | F119 | 15 | Golden palm collectibles | R036,R064,R076 | D-155 built: 20 glowing palms (10/island), $100 each, on-foot collection and saved IDs; no uncollected markers. Owner accepted 2026-12-30 (D-189). |
| [~] | F120 | 15 | Weekly market at the civic square | R036,R045,R067,R076 | D-155 built: Saturday dawn/day market, four fruit/fish stalls, three food trucks, bounded cast, food heals for cash. Owner accepted market look 2026-12-30 (D-189); food purchase/cast/empty-time checks remain open. |
| [~] | F121 | 16 | Industrial district Portside Works | R011,R045,R077 | OPEN owner Pixel acceptance: Portside Works harbor block, Marlin Freight walk-in warehouse, Heron Bay Packing factory + smoking chimneys, Bayshore tank farm/silos, fenced loading yard, rail siding wagons, worker cast, PW marker, F087 dock/office destinations; static tiles, no factory sim. |
| [~] | F122 | 16 | Wind farm | R036,R045,R077 | OPEN owner Pixel acceptance: North Ridge Wind Farm, 6 turbines slow out-of-sync rotors north-west second-island ridge, dirt service track from x=652 crossing, pads, fenced substation, technician cast, night beacons, rotor whoosh, WF marker; dynamic instanced rotors, static tile substation. |
| [~] | F123 | 16 | Quarry and gravel pit | R004,R036,R077 | OPEN owner Pixel acceptance: Heron Pit Quarry south plain, organic pit below grade (benches -2.4/-4.8 m, floor -7.2 m, spiral haul road), crusher/conveyor/stockpiles, pit-floor lake swim + sand shore, yard crew, QY marker. |
| [~] | F124 | 16 | Coast guard base | R011,R045,R077 | OPEN owner Pixel acceptance: Heron Coast Guard Station north coast east of prison, fenced apron/hangar/pad/watchtower/office/pier, trespass wanted, flyable helicopter loot, patrol boat + rescue ship, visitor parking/ambulance bay, CG marker. |
| [~] | F125 | 16 | Village Heron Village | R036,R045,R067,R077 | OPEN owner Pixel acceptance: Heron Village plaza cluster south of main street: green/ring lane/side streets, reserve-model house clusters, corner shop, chapel, water tower, signs, plaza cast, HV marker; downtown counterpoint. |
| [ ] | F126 | 16 | Courthouse and police headquarters | R036,R045,R077 | Courthouse columns/steps near civic square + police HQ cruiser yard downtown; arrest respawn there mirrors F117 death; wanted system gains place. |
| [ ] | F127 | 16 | Viewpoint hill Palm Ridge | R004,R036,R077 | Palm Ridge low wooded hill 15-25 m (Florida flat, no mountain), switchback track + viewing platform rural; both-island view, sunset, palm hiding; terrain height main work. |
| [ ] | F128 | 16 | Reservoir and dam | R004,R036,R077 | Large inland lake second island dam/spillway/fishing jetty; F088 fishing + boating off-sea, shore paths; reuse F091 water; terrain project last with F127. |
| [x] | F097 | 12 | Tile-size benchmark | R019,R073 | D-137 measured/accepted 40 m streaming, 16 resident, one load/update; 20 m authored grid; tilebench retired; fast far-edge pop-in open. |
| [~] | F130 | 16 | Ground tracks | R003,R019,R045 | Owner-assigned 2026-12-22, built: simple larger footprints player+NPC (30 m) dirt/sand/grass (D-188), tyre tracks dirt/sand, hard-brake marks incl. NPC/police, clear-oversteer drift marks; one ring-buffer draw, 30 s life, rain washes faster, dark pressed-in, low tier off (D-160); Pixel acceptance open. |
| [x] | F131 | 16 | Player occlusion bubble | R003,R019 | Owner-assigned 2026-12-22, built: building-only screen-space dither bubble (Three.js occlusion-dither technique), 90% centre ghost, medium radius, seated off, low tier on, screen-fixed hash, ?bubble=0 A/B (D-161); owner accepted 2026-12-30 (D-189). |
| [ ] | F129 | 16 | Baked exterior shadows and indirect lighting | R003,R019,R043,R061,R065,R078 | Prototype one Downtown block dusk vs existing: sharper static shadows, visible bounce, moving actors lit + nearby live shadows; pass → plan per-tile four phases both islands + opt-in editor bake Custom Maps; keep 2 s transitions; validate visual/frame/load/memory before rollout (D-144); brief below. |
| [x] | F132 | 17 | Editor asset and prefab catalog | R002,R020,R065,R079 | D-177 approved 209 catalog GLBs, 100 original reproducible exports with metadata, source/collision/role/credit gate; F141 migrated main-world art. |
| [~] | F141 | 17 | Main world on catalog GLBs, code generators removed | R002,R020,R065,R079 | D-179 built: 94 of 100 reviewed GLBs direct, 5 dimensional recipes retained, bollard embedded in warehouse. 55 exact collision hashes. Day/night/rain/native acceptance open; see inventory. |
| [~] | F133 | 17 | City document and shared map compilation | R005,R019,R065,R079,R082 | D-180 built: v2 sparse city data, exact v1 migration, named 512/1024/2048 m IndexedDB cities, JSON, autosave recovery, delta undo and dirty chunks. Native/storage acceptance open. |
| [~] | F134 | 17 | Real 3D city editor and tool shell | R003,R019,R061,R065,R079 | D-181 built: separate 3D city mode, real terrain/GLBs, free camera, categorized toolbar, select/ghost/delete/undo; fixed-screen START flag (D-191). Native laptop/WebGPU acceptance open. |
| [~] | F135 | 17 | Terraforming and landscape brushes | R004,R005,R065,R080 | D-182 built: eight continuous terrain tools, shared seams/shore collision, protected support, atomic strokes, SVG toolbar. Native drag/visual acceptance open. |
| [~] | F136 | 17 | Road profiles, upgrades and snapping | R011,R013,R019,R065,R080 | D-183 built: eight profiles, straight/curve/freehand/grid, snaps, T/X, upgrade/reverse, bridges, shared physical ribbons, directed lanes and suppressible fixtures; D-191 terrain-conforming ground roads up to 45% grade. Native acceptance open. |
| [~] | F137 | 17 | Full individual asset placement | R002,R020,R065,R079,R080 | D-184 built: all 209 assets + aliases, real ghost, search/filter, transforms/brushes, support/overlap/access checks, protected manual ownership; D-191 Q/E rotation and Move/M in main Select. Native acceptance open. |
| [~] | F138 | 17 | Zoning and automatic building growth | R036,R065,R079,R081 | D-185 built: four zones/three densities, deterministic frontage growth, vacancy/pin/manual/undo, protected edits. Dense art gaps and native acceptance open. |
| [~] | F139 | 17 | Live traffic toggle and integrated Custom Map play | R005,R013,R016,R019,R059,R061,R065,R082 | D-186 built: legal-lane traffic toggle, no editor walkers, snapshot play on same map, walk/drive, exact history return. No operable boat/air/bike or swim; native/Pixel acceptance open. |
| [~] | F140 | 17 | Editable original-world copies | R005,R019,R065,R079,R082 | D-187 built: independent 512 m harbor / 2 km original fork, source poses/facades, connected roads, bounded site snapshots, edit/play. Native acceptance and fidelity limits: MAP_EDITOR_V2.md. |
| [ ] | F060 | 9 | Optional limited story | R031 | Deferred behind world-filling passes (D-122,D-131,D-141,D-142); story scope separate owner approval; free roam independent. |
| [ ] | F063 | 10 | Desktop release and contributor readiness | R028,R032,R060 | Last (D-098,D-122,D-131,D-141,D-142) after world filling + story: license clearance, setup docs, tests, benchmark evidence complete. |

## Ordering decisions

- D-098/D-122/D-131/D-141/D-142: living sandbox, interiors, original-island and second-island districts before optional story/release; preserve assigned queue. F118 depends on F117. F101 covers F102–F108; routes/parcels before skyline, park, shops, parking, waterfront and routines.
- D-175/D-176/D-178/D-180: creative [Map Editor 2.0](MAP_EDITOR_V2.md) asset catalog → main-world reusable GLBs → shared map format → editor tools → play → original fork. F075 retained. Owner separately assigned F133 before F141 visual acceptance; the latter remains open.
- Remainder of D-138 asset reserve: use approved assets eventually; no deleting unused models (D-145 two impact-audio exceptions). Remaining unplaced buildings/vehicles/vegetation/props and rabbit wait owner placement. Exact asset rights and intake in [asset evidence](../asset-licenses/README.md).
- Deferred checkpoint racing is not scheduled. Native acceptance distinct from merged implementation. Story scope requires separate approval; release includes license, setup, checks and benchmark evidence.

## Baked exterior lighting prototype (F129)

- Matched Downtown dusk block/alley vs current High; static crisp lightmaps + indirect bounce, local live actor shadows and coherent actor lighting. Broad vertex colors alone cannot supply detailed edges. Movable/knockable objects must not leave stale shadows.
- Only after a successful prototype, qualify four day states and 2 s transitions (watch double shadow edges); per-tile offline data streamed with world, no startup rebake; optional editor bake keyed by map content invalidates lighting edits, unbaked maps retain current path.
- Compare visuals, moved car, tile boundaries, main/shadow GPU/CPU, p95/p99, loading, download and resident memory, WebGL 2 fallback. No assumed FPS gain or rollout approval.
