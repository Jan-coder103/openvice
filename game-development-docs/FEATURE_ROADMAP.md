# Feature roadmap — v0.2

- Authoritative execution queue: table order, not ID magnitude. IDs and completed rows permanent. `[ ]` not built, `[~]` work started/built awaiting acceptance, `[!]` blocked, `[x]` verified complete. See [progress](PROGRESS.md) and [problems](PROBLEMS.md).
- Before each feature: explain scope/paths/dependencies/tests, get explicit owner assignment (D-012); no automatic next task or silent reorder. F101 is a parent brief, not an executable task.
- Next unimplemented: F129 → F145 → F147 → F148 → F149 → F150 → F060 → F063 (release last). F064 still lacks transport touch controls. F114 implemented, acceptance open. F132/F141/F133–F140 were separately assigned before F126–F129; native editor acceptance remains open.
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
| [x] | F075 | 11 | Map editor | R065 | Paint land mask/materials, heights, Bézier roads + directed traffic preview, place/rotate props, lasso seeded vegetation, save/import/export JSON; initial custom sandbox from editor/title. Historical implementation superseded by City Editor 2.0; old UI/play entries retired by D-192, v1 data/migration retained. |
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
| [~] | F114 | 14 | Remaining sound files | R020,R053 | D-145 built: magazine/reload audio, resident cars explode after 20 s smoke, procedural impact cue replaces removed samples. Owner accepted reload + overall sound 2026-12-30 (D-199); explosion burst/despawn re-check open. |
| [~] | F115 | 15 | Jet ski rental | R011,R045,R076 | In progress (D-148, owner 2026-12-20): $40 Harbor Charters rental, south charter finger, agile profile stern spray, docked return like rented boats, no races; owner accepted rental/driving/sound/particles 2026-12-30, invisible player/model fixed D-199, re-check open. |
| [~] | F116 | 15 | Motel safehouse | R036,R064,R076 | Palms Motel first island: buy $1500 reception, ownership save, owner suite bed skips dusk/night morning + heals, garage shared stored-car slot, restart spawn no resume place, MT marker; owner accepted motel 2026-12-30 (D-199). |
| [~] | F117 | 15 | Hospital and respawn | R036,R045,R076 | Hospital marked entrance; death respawn there not default spawn; landmark/respawn first, no interior treatment sim; prerequisite F118; built detail + treatment/death rules D-150; owner accepted hospital look + death respawn 2026-12-30 (D-189), treatment price/cast/marker checks remain open. |
| [~] | F118 | 15 | Emergency callouts | R011,R045,R076 | Board hospital ambulance = shift; collect injured, deliver bay, readable bonus timer, base + speed bonus, chain escalation, no fail softlock; built detail D-153; invisible ambulance fixed D-199, owner shift re-check open. |
| [x] | F119 | 15 | Golden palm collectibles | R036,R064,R076 | D-155 built: 20 glowing palms (10/island), $100 each, on-foot collection and saved IDs; no uncollected markers. Owner accepted 2026-12-30 (D-189). |
| [~] | F120 | 15 | Weekly market at the civic square | R036,R045,R067,R076 | D-155 built: Saturday dawn/day market, four fruit/fish stalls, three food trucks, bounded cast, food heals for cash. Owner accepted market look 2026-12-30 (D-189); food purchase/cast/empty-time checks remain open. |
| [~] | F121 | 16 | Industrial district Portside Works | R011,R045,R077 | OPEN owner Pixel acceptance: Portside Works harbor block, Marlin Freight walk-in warehouse, Heron Bay Packing factory + smoking chimneys, Bayshore tank farm/silos, fenced loading yard, rail siding wagons, worker cast, PW marker, F087 dock/office destinations; static tiles, no factory sim. |
| [~] | F122 | 16 | Wind farm | R036,R045,R077 | Owner accepted wind farm 2026-12-30 (D-199): North Ridge Wind Farm, 6 turbines slow out-of-sync rotors north-west second-island ridge, dirt service track from x=652 crossing, pads, fenced substation, technician cast, night beacons, rotor whoosh, WF marker; dynamic instanced rotors, static tile substation. |
| [~] | F123 | 16 | Quarry and gravel pit | R004,R036,R077 | Owner re-check open after D-199 fixes (air-walking, invisible conveyor): Heron Pit Quarry south plain, organic pit below grade (benches -2.4/-4.8 m, floor -7.2 m, spiral haul road), crusher/conveyor/stockpiles, pit-floor lake swim + sand shore, yard crew, QY marker. |
| [~] | F124 | 16 | Coast guard base | R011,R045,R077 | Owner re-check open after D-199 fixes (ship deck, hangar roof cutaway): Heron Coast Guard Station north coast east of prison, fenced apron/hangar/pad/watchtower/office/pier, trespass wanted, flyable helicopter loot, patrol boat + rescue ship, visitor parking/ambulance bay, CG marker. |
| [~] | F125 | 16 | Village Heron Village | R036,R045,R067,R077 | OPEN owner Pixel acceptance: Heron Village plaza cluster south of main street: green/ring lane/side streets, reserve-model house clusters, corner shop, chapel, water tower, signs, plaza cast, HV marker; downtown counterpoint. |
| [~] | F126 | 16 | Courthouse and police headquarters | R036,R045,R077 | Built D-194 on civic-and-retail-1 near civic square: portico/steps/cupola, shared plaza, HQ, fenced cruiser yard (trespass), visitor/accessible parking, courtroom + HQ lobby interiors, cast, CH marker, `?inspect=1&start=courthouse`; one-star officer hold arrests, fine capped, respawn outside HQ mirrors F117 death. Pixel acceptance open. |
| [~] | F127 | 16 | Viewpoint hill Palm Ridge | R004,R036,R077 | Built D-195 north pasture (empty grass, farm south/prison east/wind farm west; south-east plain stays free for F128): organic 18 m hill, spiral dirt switchback (west sunset face first, max ~21% grade), summit timber deck/railing/sittable benches/telescope/info board, palm grove, access track + marked parking/accessible bay/picnic shelter/sign, cast day3/rain1/night1, PR marker, `?inspect=1&start=palm-ridge` (+`-summit`). Pixel acceptance open. |
| [~] | F128 | 16 | Reservoir and dam | R004,R036,R077 | Built D-196 SE plain (empty grass, quarry/construction west, Downtown east): raised organic basin, levee 3.35, lake 2.6, dam crest 4.35 road/guardrail/riprap, spillway/pool/channel to coast, jetty fishing + contained boat, swim shore, access/parking/ramp/sign, cast day3/rain1/night1, RS marker, `?inspect=1&start=reservoir` (+`-dam`/`-jetty`). Pixel acceptance open. |
| [x] | F097 | 12 | Tile-size benchmark | R019,R073 | D-137 measured/accepted 40 m streaming, 16 resident, one load/update; 20 m authored grid; tilebench retired; fast far-edge pop-in open. |
| [~] | F130 | 16 | Ground tracks | R003,R019,R045 | Owner-assigned 2026-12-22, built: simple larger footprints player+NPC (30 m) dirt/sand/grass (D-188), tyre tracks dirt/sand, hard-brake marks incl. NPC/police, clear-oversteer drift marks; one ring-buffer draw, 30 s life, rain washes faster, dark pressed-in, low tier off (D-160); Pixel acceptance open. |
| [x] | F131 | 16 | Player occlusion bubble | R003,R019 | Owner-assigned 2026-12-22, built: building-only screen-space dither bubble (Three.js occlusion-dither technique), 90% centre ghost, medium radius, seated off, low tier on, screen-fixed hash, ?bubble=0 A/B (D-161); owner accepted 2026-12-30 (D-189). |
| [ ] | F129 | 16 | Baked exterior shadows and indirect lighting | R003,R019,R043,R061,R065,R078 | Prototype one Downtown block dusk vs existing: sharper static shadows, visible bounce, moving actors lit + nearby live shadows; pass → plan per-tile four phases both islands + opt-in editor bake Custom Maps; keep 2 s transitions; validate visual/frame/load/memory before rollout (D-144); brief below. |
| [x] | F132 | 17 | Editor asset and prefab catalog | R002,R020,R065,R079 | D-177 approved 209 catalog GLBs, 100 original reproducible exports with metadata, source/collision/role/credit gate; F141 migrated main-world art. |
| [~] | F141 | 17 | Main world on catalog GLBs, code generators removed | R002,R020,R065,R079 | D-179 built: 94 of 100 reviewed GLBs direct, 5 dimensional recipes retained, bollard embedded in warehouse. 55 exact original collision hashes; D-200 follow-up F126–F128 fixed art adds 50 canonical GLBs at 75 placements, 86 additional exact 40 m collision/vehicle-barrier comparisons. D-200 matched images owner-approved on 2026-12-31; native acceptance open; see inventory. |
| [~] | F133 | 17 | City document and shared map compilation | R005,R019,R065,R079,R082 | D-180 built: v2 sparse city data, exact v1 migration, named 512/1024/2048 m IndexedDB cities, JSON, autosave recovery, delta undo and dirty chunks. Native/storage acceptance open. |
| [~] | F134 | 17 | Real 3D city editor and tool shell | R003,R019,R061,R065,R079 | D-181 built: separate 3D city mode, real terrain/GLBs, free camera, categorized toolbar, select/ghost/delete/undo; fixed-screen START flag (D-191), nonblocking notice overlay and shared coastal materials (D-192). Native laptop/WebGPU acceptance open. |
| [~] | F135 | 17 | Terraforming and landscape brushes | R004,R005,R065,R080 | D-182 built: eight continuous terrain tools, shared seams/shore collision, protected support, atomic strokes, SVG toolbar; D-192 natural sand shore bevel and shared derived collision. Native drag/visual acceptance open. |
| [~] | F136 | 17 | Road profiles, upgrades and snapping | R011,R013,R019,R065,R080 | D-183 built: eight profiles, straight/curve/freehand/grid, snaps, T/X, upgrade/reverse, bridges, shared physical ribbons, directed lanes and suppressible fixtures; D-191 terrain-conforming ground roads up to 45% grade. Native acceptance open. |
| [~] | F137 | 17 | Full individual asset placement | R002,R020,R065,R079,R080 | D-184 built: all 209 assets + aliases, real ghost, search/filter, transforms/brushes, support/overlap/access checks, protected manual ownership; D-191 Move/M; D-202 floating inspector, smooth held Q/E and collision inspection. Native acceptance open. |
| [~] | F138 | 17 | Zoning and automatic building growth | R036,R065,R079,R081 | D-185 built: four zones/three densities, deterministic frontage growth, vacancy/pin/manual/undo, protected edits. Dense art gaps and native acceptance open. |
| [~] | F139 | 17 | Live traffic toggle and integrated Custom Map play | R005,R013,R016,R019,R059,R061,R065,R082 | D-186 built: legal-lane traffic toggle, no editor walkers, snapshot play on same map, walk/drive, exact history return; D-192 correct post-step player facing/gait and RAF clock epoch, single play route with legacy vegetation; D-202 admits all resident catalog art including vegetation. No operable boat/air/bike or swim; native/Pixel acceptance open. |
| [~] | F140 | 17 | Editable original-world copies | R005,R019,R065,R079,R082 | D-187 built: independent 512 m harbor / 2 km original fork, source poses/facades, connected roads, bounded site snapshots, edit/play. Native acceptance and fidelity limits: MAP_EDITOR_V2.md. |
| [~] | F142 | 17 | Advanced road and junction editing | R065,R080,R083 | D-197 built: draggable bend/junction handles, 12–48 m directed roundabouts with yielding entries, explicit frontage/footprint preview and atomic confirmed re-fit/access remap; pinned/manual protection, stable IDs/suppression, shared render/collision/traffic. Native laptop drag/visual and drive acceptance open. |
| [~] | F143 | 17 | Distinct zoning densities and lot dressing | R002,R020,R036,R081,R084 | D-198 built: 12 original native-size GLBs (221 reviewed total), exact density families and explicit fallback; seeded lot-owned walkways, connected drives/parking, yards and plants on shared terrain; chunk-local replan, protected ownership, confirmed regrow, Play/Return. Native laptop and Pixel acceptance open. |
| [~] | F144 | 17 | Visual asset browser and quick reuse | R002,R020,R079,R085 | D-201 built: 274 real hash-bound offline previews in 18 WebP atlases, complete 16-entry pages, search/category/role filters, persistent favorites/recent and read-only eyedropper with supported pose. No catalog GLB preload or live preview render; native laptop acceptance open. |
| [ ] | F145 | 17 | Multi-selection and reusable build templates | R065,R079,R080,R082,R086 | D-190: rectangle selection, group move/rotate/copy/delete, reusable object layouts (parks, blocks, parking); validated atomic previews, one undo per operation, independent saved templates. Depends F137/F140/F144; no source-map mutation. |
| [~] | F146 | 9 | Map-click cloud teleport | R006,R035,R044 | D-193 built: M map click teleports on foot, seated road vehicle or boat (stationary, heading kept) under white SVG clouds from both sides; safe authored landing nudged off water/buildings, destination collision resident + landing validated while covered, origin rollback on failure; taxi picker keeps map clicks, flight/bench/knockdown excluded with hint; wanted/jobs/save untouched. Pixel acceptance open. |
| [ ] | F147 | 17 | Play menu, atmosphere and basis for custom maps | R087 | D-203: title screen first, Play list original world + all saved maps, shared WorldSource wiring, day/night + weather + wet ground, lamp/vehicle light, base sound, swimming, health/death, wallet + save per map, minimap/large map, pause, complete touch, benches. One PR, many commits. Brief below. |
| [ ] | F148 | 17 | Life on custom maps: pedestrians, traffic, police | R088 | D-203: ambient pedestrians on foot lanes + actor-marker figures/animals, player-near traffic, more models, animated signals, police/wanted/arrest, weapons, ambience sources, generic reactions. One PR, many commits. Brief below. |
| [ ] | F149 | 17 | Complete vehicles on custom maps | R089 | D-203: wheel physics + profiles, motorcycle/bicycle, boat/jet ski, helicopter (terrain-relative), damage/explosion/wreck, fuel use, traffic takeover, wet grip. One PR, many commits. Brief below. |
| [ ] | F150 | 17 | POIs and generated content on custom maps | R090 | D-203: placeable POI roles (hospital/shop/workshop/fuel/marina/motel/bus stop), generated missions/jobs/fishing, generated interiors, refuel/repair, generic cutaway, window light, functional markers/signs. One PR, many commits. Brief below. |
| [ ] | F060 | 9 | Optional limited story | R031 | Deferred behind world-filling passes (D-122,D-131,D-141,D-142), editor extensions F142–F145 (D-190) and full-value custom-map play F147–F150 (D-203); story scope separate owner approval; free roam independent. |
| [ ] | F063 | 10 | Desktop release and contributor readiness | R028,R032,R060 | Last (D-098,D-122,D-131,D-141,D-142,D-203) after world filling + F147–F150 + story: license clearance, setup docs, tests, benchmark evidence complete. |

## Ordering decisions

- D-098/D-122/D-131/D-141/D-142: living sandbox, interiors, original-island and second-island districts before optional story/release; preserve assigned queue. F118 depends on F117. F101 covers F102–F108; routes/parcels before skyline, park, shops, parking, waterfront and routines.
- D-175/D-176/D-178/D-180: creative [Map Editor 2.0](MAP_EDITOR_V2.md) asset catalog → main-world reusable GLBs → shared map format → editor tools → play → original fork. F075 legacy data/migration retained; 2D UI/standalone sandbox retired by D-192. Owner separately assigned F133 before F141 visual acceptance; the latter remains open.
- D-190: after F140 and before F060, advanced road editing → zoning variety → visual asset browser → group tools/templates (F142–F145). Existing F126–F129 order and prior acceptance gates unchanged; separate assignment for each. The proposed overview/minimap/LOD feature is excluded.
- Remainder of D-138 asset reserve: use approved assets eventually; no deleting unused models (D-145 two impact-audio exceptions). Remaining unplaced buildings/vehicles/vegetation/props and rabbit wait owner placement. Exact asset rights and intake in [asset evidence](../asset-licenses/README.md).
- D-203: after F146 and before F060, full-value custom-map play F147 → F148 → F149 → F150 (F129/F145 stay before per D-190); few large features, each one PR with many separate commits; routines/casts #203, bus/taxi #204, aircraft/runway #205 are issues only, not features.
- Deferred checkpoint racing is not scheduled. Native acceptance distinct from merged implementation. Story scope requires separate approval; release includes license, setup, checks and benchmark evidence.

## Full-value custom-map play (F147–F150, D-203)

Owner rule: few large features, each implemented as ONE PR with many separate commits (one commit per system/topic, reviewable/revertable). No second drifting runtime: shared system wiring fed by one world source; original adapter behaviour-identical. Every feature: main-world regression + Pixel acceptance + reproducible measurement (protocol below); merge is not acceptance. Editor Play stays as build test; menu Play is the full game. This brief is the canonical contract; other docs link here instead of duplicating it.

### Shared runtime boundary (F147 gate, first milestone in its PR)
- World source = second world, not second game: world-scoped identity + validated revision, tile preparation/residency + collision readiness, exact surface/support/water queries (elevated decks, local water levels), map projections, indexed sites/semantic roles, explicit capability availability per system. Spawn/bounds/lane lists alone are not parity.
- Three/Rapier handles stay inside adapters; systems consume the contract only. No original-coordinate system starts on a city without matching data; missing capability = explicit unavailable, never silent fallback to original sites.
- Order inside F147: original-world adapter + characterization tests first (behaviour-identical), then city adapter over existing compiler. Same session/system lifecycle for menu Play and editor Play; only persistence/return policy differs (menu Play writes progress, editor Play disposable/non-writing, exact history return).
- Repeated original → custom → editor → original transitions: cancellation, disposal, failed-load rollback to previous world/menu; no leaked residents, listeners, audio or physics bodies.
- F129 baked data keyed to city identity + revision/content; edited/unbaked maps fall back to current lighting path, never stale bake.

### Per-city progress contract (F147, extensible F149/F150)
- Key = immutable city ID (never name) + validated world revision, separate versioned progress namespace; original save key/bytes and legacy v1 migration untouched. Copies/imports are new cities: never inherit another city's wallet, garage, ownership, rentals or rewards.
- Rename keeps progress; edit under existing checkpoint revalidates support + referenced IDs, falls back to valid spawn, preserves unaffected progress; delete removes or explicitly orphans progress (no silent reuse by a later city); corrupt/unplayable map rejected with reason, progress not overwritten.
- Gameplay never modifies/autosaves the city document; editor Play never writes progress. F149/F150 extend the same schema (ownership, garage, rentals, completed jobs, rewards, world day) with explicit per-city reset.
- Tests: rename/edit/delete/copy/import/corrupt cases, storage failure (quota/blocked) without corrupting city document or original save, original-save sentinel bytes unchanged.

### Cross-feature dependencies (no promise before its owner lands)
- Input/teleport capability table per mode: F147 walk + current road vehicle (touch + map teleport tested for exactly those; F064 transport touch still open, not silently claimed complete); F149 enables + tests bike/boat/jet ski/helicopter touch when operable, helicopter excluded from map teleport as in F146; fixed-wing stays #205.
- Arrest ≠ death: F148 arrest → validated spawn (standalone, no POI needed), death → spawn; F150 adds explicit accessible police/respawn role and hospital role, keeping the two outcomes distinct (original: arrest Police HQ F126, death hospital F117).
- Safe behaviour before POIs exist: fuel empty, death, wanted and job cancellation on maps without refuel/repair/hospital POIs must never soft-lock (F149 fuel use ships with stranded-vehicle recovery; refuel/repair places follow F150).
- Wet ground: F147 guarantees support-relative wet darkening/puddles only where support height is valid; no floating puddles on high terrain/decks, explicit dry fallback elsewhere (resolves promise vs limit below).

### F147 Play menu, atmosphere, basis
- Title screen first (boot change): Play → list original world + all saved maps (name/size/date, spawn status, invalid maps marked with reason); editor Save → main menu → play map without editor detour. Summary store for the list; do not load every city JSON (incl. backups) for the menu.
- Pause menu in custom play (resume/settings/exit to title); touch + map teleport for walk/current road vehicle per capability table above; benches sittable; occlusion bubble + wireframe parity checked.
- Day/night cycle running; weather rain/fog/lightning; support-relative wet darkening + puddles/SSR (no original height/boulevard assumptions, dry fallback); lamp glow + vehicle lights registered for resident art; base sound incl. F095/F096 spatial/category audio + settings (engine, steps, rain, thunder; siren distance rules later with F148 police); F130 footprints/tyre tracks shared.
- Swimming with shore exit instead of water respawn; health/death → map spawn; wallet + own save per map (position + money separate, original save untouched); minimap + large map generated from document (land/water/roads/markers), map teleport parity checked.
- Acceptance Pixel: save map in editor → menu list → play; night/rain/lamps visible; swim ashore; pause/exit; save survives restart; original world unchanged.


### F148 Life: pedestrians, traffic, police
- Ambient pedestrians on city foot lanes: junction turns/crossings, foot height on terrain/bridges, density by zone + day phase + rain, resident-mesh/detail-switch budget as main world; generic reactions (avoid, flee, witness) where system is already generic.
- Actor markers become fixed figures/animals (standing/patrol/wildlife site), no longer inert decoration; wildlife only where marker/zone seeds it.
- Traffic: player-near spawning/despawning, more models/variants incl. service types that need no route concept, animated signal heads, honking/bypass/driver presence where generic; caps measured on Pixel, no silent density cut.
- Police/wanted/arrest on city lanes: offence triggers generic (theft, trespass only where POI/zone defines it, F150), pursuit routing, arrest → validated spawn (police/respawn role F150, distinct from death/hospital), fine from per-map wallet; weapons/combat with NPC targets, health already F147.
- Ambience place sources derived from zones/placements (harbour, industry, nature), no hard-coded original centres.
- Acceptance Pixel: lively street day/night/rain, pedestrians cross junctions, wanted stars + arrest, traffic density + frame tail, original unchanged.

### F149 Complete vehicles
- Player cars on wheel physics with per-model profiles (replace simplified stepDriving in custom play), surface/wet grip, curb behaviour parity; every drivable kind art follows physics body (enter, move, exit, re-enter test per kind).
- Motorcycle + bicycle operable (no width exclusion); boat + jet ski operable with dock/board/exit and water rules; helicopter operable with terrain-relative altitude (city terrain up to 64 m), landing validation.
- Damage/smoke/explosion/wreck despawn; fuel consumption with stranded recovery (refuel/repair places F150); traffic cars can be taken over/stolen with driver/wanted consequences (F148); knockable props shared; vehicle ownership/purchase/rental/garage only with F150 POIs + progress schema, else explicitly unavailable.
- Acceptance Pixel: drive car/motorcycle/boat/jet ski/helicopter, steal traffic car, damage + wreck, wet grip, original unchanged.

### F150 POIs and generated content
- Placeable POI roles in editor (document semantics, validation, markers): hospital (death/arrest respawn, treatment), shop/market, workshop, fuel station, marina, motel/safehouse, bus stop (routing itself issue #204), police/trespass zones where defined.
- Generated missions/jobs from placements/roads/shores: deliveries, ambulance shift at hospital POI, jobs, fishing at suitable shore/jetty; stable POI/mission IDs, validated road/foot/shore access, collision-safe entrances, deterministic generation; no eligible destination = no offer (never road-less/impossible job); no duplicated rewards on reopen/edit; definitions generated, logic shared; no original-coordinate mission lists. Visual assets stay decorative unless independently validated as functional role.
- Generated interiors for POI buildings + doors; refuel/repair/garage, vehicle ownership/purchase/rental and motel bed/checkpoint at POIs; functional markers/signs; generic cutaway (roof hiding by metadata, not original special cases); window light on catalog buildings.
- Acceptance Pixel: enter shop and buy, refuel/repair, finish a generated mission on own map, death → hospital POI, original unchanged.

### Parity / deferral matrix (nothing forgotten; shared, generated with role, or explicitly deferred)
| System | Where |
|---|---|
| Play menu list, summary store, spawn validation, boot/title, pause, touch/teleport capability table, benches, occlusion bubble, wireframe | F147 (transport modes F149) |
| Day/night, weather/rain/fog/lightning, support-relative wet ground/puddles/SSR, lamp + vehicle light, base sound, F095/F096 spatial/category audio + settings, F130 footprints/tyre tracks | F147 (tracks completed F149) |
| Swimming/shore exit, health/death→spawn, wallet, save per map, minimap/large map/markers, map teleport parity | F147 |
| Pedestrians, actor-marker figures/animals/wildlife seeding, NPC reactions (generic), ambience place sources | F148 |
| Traffic expansion (near spawn, models, signals, honk/bypass/driver), police/wanted/arrest→spawn, weapons/combat, knockable props | F148/F149 |
| Car wheel physics/profiles, motorcycle/bicycle, boat/jet ski, helicopter, damage/explosion/wreck, fuel use, traffic takeover, wet grip | F149 |
| POI roles, hospital treatment/respawn, shops/market, workshop, fuel station, marina, motel, bus stop placement | F150 |
| Missions/jobs/deliveries/ambulance/fishing (generated, stable IDs), interiors/doors, refuel/repair/garage, vehicle ownership/purchase/rental, motel bed/checkpoint, cutaway, window light, sign/marker logic | F150 (progress schema F147) |
| NPC routines/casts/daily schedules, ambient scenes, F070 random events, F119 collectibles | Issue #203 / deferred: authored locations not ported; generated only with compatible role, else out of scope |
| Bus lines, taxi routing/fares | Issue #204 only |
| Fixed-wing aircraft, runway editor concept | Issue #205 only |
| Footprint-box placement collision | Limit until F150 interiors/cutaway; doors/L-shapes blocked before |
| Main-world regression, Pixel acceptance, reproducible measurement protocol | Every feature F147–F150 |

### Acceptance protocol (every feature, reproducible)
- Fixtures: tiny sparse map (incl. no roads/POIs), sloped/coastal map, dense 2 km original-world copy; repeated menu → Play → return → reload and original → custom → editor → original transitions, original-save sentinel checked.
- Matched comparison original before/after: same route, time/weather, quality/backend, traffic caps; record p50/p95/p99/max frame intervals, counts of >50/100 ms stalls, fixed-step debt, resident tiles/models/actors, memory/GC, cold/warm map load. Baseline before F147, regression tolerance agreed before each implementation; stable 30 FPS on Pixel preferred over stutters.
- Pixel and laptop Firefox measured separately; software browser tests prove function only. Keep WebGL2 fallback, user graphics presets, material preparation, bounded residency; no silent reduction of collision, density or physics.
- Per feature checks: typecheck, Node suite, asset gate, root/Pages build, targeted real-browser tests; counts and unrun checks reported honestly.

### Limits / non-goals
- Place-bound original content (casts, market stalls, motel suite, story) exists on a custom map only via POI/marker placement or generation; an original-world copy becomes a living city with the same rules, not the original game with all authored content.
- Buildings stay footprint solid boxes without entrances until F150; window light, bus/taxi routing and runways each need their own concept, not mere wiring; puddles only support-relative (dry fallback, see dependencies).
- No multiplayer, remote publishing, city-service economy or direct shipping-world editing (unchanged D-175/D-192 contracts).

## Baked exterior lighting prototype (F129)

- Matched Downtown dusk block/alley vs current High; static crisp lightmaps + indirect bounce, local live actor shadows and coherent actor lighting. Broad vertex colors alone cannot supply detailed edges. Movable/knockable objects must not leave stale shadows.
- Only after a successful prototype, qualify four day states and 2 s transitions (watch double shadow edges); per-tile offline data streamed with world, no startup rebake; optional editor bake keyed by map content invalidates lighting edits, unbaked maps retain current path.
- Compare visuals, moved car, tile boundaries, main/shadow GPU/CPU, p95/p99, loading, download and resident memory, WebGL 2 fallback. No assumed FPS gain or rollout approval.
