# File map

Use repository-relative paths grouped by subsystem, one line per file. The description is exactly four English words; the path carries the detailed name. Keep the index updated when files change. Exclude generated files, dependencies and bulk assets; index their manifests instead. Split into subsystem indexes only when this file grows too large. Do not list proposed source paths as existing files.

## Project documents (existing in planning package)

| Path | Four-word purpose |
|---|---|
| .gitignore | Excludes generated local files |
| LICENSE | Defines project redistribution terms |
| README.md | Introduces project and documentation |
| AGENTS.md | Defines coding agent rules |
| game-development-docs/ORIGINAL_NOTES.txt | Preserves original owner notes |
| game-development-docs/GAME_DESIGN.md | Describes gameplay and vision |
| game-development-docs/ARCHITECTURE.md | Defines proposed technical boundaries |
| game-development-docs/GAME_DEVELOPMENT_PLAN.md | Orders implementation milestone gates |
| game-development-docs/FEATURE_ROADMAP.md | Queues ordered implementation features |
| game-development-docs/REQUIREMENTS.md | Tracks original requirement coverage |
| game-development-docs/PROGRESS.md | Records latest development progress |
| game-development-docs/PROBLEMS.md | Tracks unresolved project issues |
| game-development-docs/DECISIONS.md | Records decisions and questions |
| game-development-docs/FILE_MAP.md | Indexes repository file responsibilities |

## Foundation configuration

| Path | Four-word purpose |
|---|---|
| .npmrc | Enforces exact compatible dependencies |
| package.json | Defines dependencies and commands |
| package-lock.json | Locks reproducible dependency tree |
| tsconfig.json | Configures strict TypeScript checks |
| .github/workflows/pages.yml | Builds and publishes Pages |
| vite.config.mjs | Enforces reviewed public assets |
| index.html | Hosts main application entry |

## Source code

| Path | Four-word purpose |
|---|---|
| src/world/props.ts | Places and streams props |
| src/world/street-lights.ts | Places knockdown street lights |
| src/world/promenade.ts | Authors seafront promenade bands |
| tests/promenade.test.mjs | Checks promenade bands furniture |
| tests/browser/promenade.spec.mjs | Exercises harbor promenade visit |
| tests/street-lights.test.mjs | Verifies street light placement |
| src/rendering/props.ts | Renders rigid prop poses |
| src/rendering/wireframe-view.ts | Renders grey triangle wireframe |
| tests/wireframe-view.test.mjs | Checks wireframe pass restore |
| src/rendering/material-warmup.ts | Queues targeted material preparation |
| src/props/index.ts | Registers interactive prop definitions |
| src/main.ts | Wires main application lifecycle |
| src/gameplay/weather.ts | Samples outdoor shower timing |
| src/rendering/actor-visibility.ts | Culls offscreen animated skins |
| src/rendering/atmosphere.ts | Shades fog and flashes |
| src/rendering/water.ts | Shades animated island water |
| src/rendering/coastal-sky.ts | Samples shared coastal sky |
| src/rendering/ocean-detail.ts | Generates tiled foam detail |
| src/rendering/assets/coastal-sky.jpg | Supplies directional cloud panorama |
| asset-licenses/2026-12-20-coastal-sky.md | Records owner panorama permission |
| src/rendering/ground.ts | Shades procedural ground texture |
| src/world/foundation-verges.ts | Generates soft foundation verges |
| tests/foundation-verges.test.mjs | Checks verges and seams |
| tests/browser/foundation-verges.spec.mjs | Compares batched building verges |
| src/rendering/island-coasts.ts | Samples authored coastline shading |
| tests/island-coasts.test.mjs | Checks coast seam interpolation |
| tests/ground.test.mjs | Checks ground shading parameters |
| tests/browser/ground.spec.mjs | Exercises ground quality tiers |
| tests/browser/manual-quality.spec.mjs | Checks fixed graphics presets |
| tests/browser/quality-settings.mjs | Drives pause graphics controls |
| tests/water.test.mjs | Checks water shading parameters |
| tests/browser/water.spec.mjs | Exercises both island coasts |
| src/audio/thunder.ts | Synthesizes outdoor thunder rumble |
| tests/atmosphere.test.mjs | Checks deterministic atmosphere cues |
| tests/browser/atmosphere.spec.mjs | Exercises real island atmosphere |
| tests/browser/atmosphere-position.spec.mjs | Checks stationary fog updates |
| src/gameplay/local-save.ts | Validates browser progress snapshots |
| src/gameplay/wallet.ts | Owns unique session rewards |
| src/gameplay/fuel.ts | Owns fuel transaction rules |
| src/world/fuel-station.ts | Defines forecourt and cutaway |
| src/ui/fuel.ts | Renders fuel gauge dialog |
| src/ui/fuel.css | Styles fuel display controls |
| tests/fuel.test.mjs | Verifies fuel and recovery |
| tests/browser/fuel.spec.mjs | Exercises actual pump service |
| src/gameplay/dealership.ts | Owns vehicle purchase policy |
| src/world/dealership.ts | Authors showroom and stock |
| src/ui/dealership.ts | Presents dealer purchase choices |
| src/ui/dealership.css | Styles dealer catalog controls |
| tests/motor-economy.test.mjs | Verifies purchased fuel persistence |
| tests/dealership.test.mjs | Verifies single ownership transactions |
| tests/browser/dealership.spec.mjs | Exercises dealer purchase retrieval |
| src/gameplay/workshop.ts | Owns service garage state |
| src/world/workshop.ts | Defines coastal garage geometry |
| src/ui/workshop.ts | Presents workshop controls accessibly |
| src/ui/workshop.css | Styles workshop service dialog |
| src/rendering/vehicle-paint.ts | Recolors private body geometry |
| tests/workshop.test.mjs | Verifies garage transaction invariants |
| src/gameplay/vehicle-jobs.ts | Tracks repeatable vehicle contracts |
| src/world/vehicle-jobs.ts | Authors beach vehicle jobs |
| tests/vehicle-jobs.test.mjs | Verifies vehicle contract rules |
| tests/browser/local-save.spec.mjs | Exercises resume and reset |
| tests/browser/vehicle-jobs.spec.mjs | Plays two vehicle contracts |
| src/ui/launch-menu.ts | Builds diagnostic launch dialog |
| src/ui/launch-menu.css | Styles diagnostic launch dialog |
| src/debug/launch-options.ts | Catalogs startup query options |
| tests/launch-options.test.mjs | Guards startup catalog coverage |
| tests/browser/launch-menu.spec.mjs | Checks diagnostic launcher flows |
| src/ui/pause-menu.ts | Presents pause and settings |
| src/ui/pause-menu.css | Styles pause title screens |
| src/ui/wallet.ts | Displays balance and payouts |
| src/ui/wallet.css | Styles compact cash footer |
| tests/local-save.test.mjs | Verifies durable checkpoint contracts |
| tests/wallet.test.mjs | Verifies safe reward transactions |
| src/gameplay/interior-session.ts | Runs isolated indoor sessions |
| src/gameplay/retail.ts | Samples bounded shop routines |
| src/editor/map.ts | Validates versioned island drafts |
| src/editor/roads.ts | Builds directed Bézier lanes |
| src/editor/terrain.ts | Builds custom terrain geometry |
| src/editor/traffic.ts | Animates bounded custom traffic |
| src/editor/play.ts | Runs isolated custom sandbox |
| src/editor/editor.ts | Drives canvas editing interactions |
| src/editor/editor.css | Styles editor and sandbox |
| src/editor/modes.ts | Switches alternate title modes |
| tests/map-editor.test.mjs | Verifies custom map contracts |
| tests/browser/map-editor.spec.mjs | Exercises authored island roundtrip |
| src/gameplay/breakdown.ts | Schedules bounded roadside events |
| src/gameplay/oranges.ts | Samples interactive orange spills |
| src/gameplay/angler.ts | Samples dockside fishing poses |
| src/gameplay/cafe-shelter.ts | Reacts to patio rainfall |
| src/gameplay/island-retail.ts | Authors island customer routes |
| src/world/retail-fixtures.ts | Defines roadside service fixtures |
| src/world/breakdown-sites.ts | Authors clear roadside sites |
| src/world/neighborhood-sites.ts | Authors neighborhood scene coordinates |
| src/world/fishing-spots.ts | Authors shoreline fishing spots |
| src/gameplay/fishing.ts | Runs timed fishing attempts |
| src/rendering/line-fishing.ts | Draws active fishing gear |
| tests/fishing.test.mjs | Checks fishing and saves |
| tests/browser/fishing.spec.mjs | Exercises original island fishing |
| src/rendering/neighborhood-art.ts | Renders oranges and catches |
| src/gameplay/deliveries.ts | Advances optional delivery objectives |
| src/gameplay/emergency.ts | Advances emergency callout objectives |
| src/world/interiors.ts | Defines namespaced room portals |
| src/world/island-interiors.ts | Indexes island interior doors |
| src/world/procedural-interiors.ts | Generates deterministic indoor layouts |
| src/world/room-boxes.ts | Builds shared interior geometry |
| src/world/food-display.ts | Authors static food placements |
| src/world/deliveries.ts | Authors supermarket delivery routes |
| src/world/emergency.ts | Authors emergency patient sites |
| src/rendering/delivery-marker.ts | Draws active delivery waypoint |
| src/rendering/emergency-lights.ts | Flashes ambulance roof lights |
| src/ui/delivery.ts | Presents optional delivery objectives |
| src/ui/delivery.css | Styles mission and waypoints |
| tests/interiors.test.mjs | Verifies room identity contracts |
| tests/deliveries.test.mjs | Verifies delivery lifecycle rules |
| tests/browser/interiors.spec.mjs | Exercises real building doors |
| tests/retail.test.mjs | Verifies retail route geometry |
| tests/food-display.test.mjs | Verifies supported food placements |
| tests/breakdown.test.mjs | Verifies roadside event scheduling |
| tests/neighborhood.test.mjs | Verifies neighborhood event rules |
| tests/browser/retail.spec.mjs | Exercises live shop routines |
| tests/browser/breakdown.spec.mjs | Exercises roadside event lifecycle |
| tests/browser/neighborhood.spec.mjs | Exercises live neighborhood events |
| tests/browser/delivery.spec.mjs | Plays through supermarket delivery |
| src/audio/index.ts | Owns streamed game audio |
| src/audio/settings.ts | Defines shared audio preferences |
| tests/browser/audio-settings.spec.mjs | Checks persistent category controls |
| src/audio/engine-model.ts | Models virtual gearbox rpm |
| src/audio/engine-voice.ts | Synthesizes procedural engine voices |
| src/audio/sample-engine.ts | Mixes supplied engine samples |
| tests/sample-engine.test.mjs | Verifies sample engine lifecycle |
| tests/browser/sample-engine.spec.mjs | Checks integrated sample playback |
| asset-licenses/2026-12-15-engine-permission.md | Records supplied engine permission |
| public/audio/ENGINE_PERMISSION.txt | Ships supplied permission statement |
| src/audio/footsteps.ts | Synthesizes gait-synced footsteps |
| src/audio/honk.ts | Times blocked-traffic honks |
| src/audio/siren.ts | Fades police siren distance |
| src/audio/impacts.ts | Synthesizes crash prop impacts |
| src/audio/tires.ts | Synthesizes tire road noise |
| src/audio/craft.ts | Synthesizes boat aircraft engines |
| src/audio/player-feedback.ts | Synthesizes player feedback sounds |
| tests/player-feedback.test.mjs | Tests player feedback sounds |
| tests/craft-audio.test.mjs | Tests boat aircraft audio |
| tests/tires.test.mjs | Tests tire squeal levels |
| tests/impacts.test.mjs | Tests procedural impact sounds |
| tests/siren.test.mjs | Tests siren distance cutoff |
| tests/honk.test.mjs | Tests blocked-traffic honking |
| tests/footsteps.test.mjs | Tests procedural footstep timing |
| tests/engine-audio.test.mjs | Tests gearbox engine audio |
| src/police/index.ts | Owns local police response |
| src/police/routes.ts | Routes cruisers along lanes |
| src/police/wanted.ts | Tracks wanted level timing |
| src/rendering/police-art.ts | Renders police cone overlays |
| src/ui/wanted.ts | Presents wanted status indicators |
| src/ui/wanted.css | Styles wanted status indicators |
| src/ui/audio.ts | Controls master sound settings |
| src/ui/audio.css | Styles accessible audio control |
| tests/audio.test.mjs | Tests audio playback cleanup |
| tests/browser/weather.spec.mjs | Exercises real outdoor showers |
| tests/browser/public-base.spec.mjs | Checks hosted asset requests |
| tests/browser/audio.spec.mjs | Checks integrated audio lifecycle |
| tests/police.test.mjs | Verifies police response rules |
| tests/browser/police.spec.mjs | Plays through wanted consequences |
| src/world/map-preparation.ts | Schedules cached map preparation |
| src/world/map-preparation.worker.ts | Builds transferable map payloads |
| src/world/map-preparation-kernel.ts | Shares pure map builders |
| src/world/map-preparation-buffers.ts | Finds unique transferable buffers |
| src/ui/loading-splash.ts | Shows genuine startup progress |
| tests/map-preparation.test.mjs | Checks worker cache behavior |
| tests/browser/map-preparation.spec.mjs | Exercises splash and reuse |
| src/world/index.ts | Manages world tile residency |
| src/world/island.ts | Builds streamed island geometry |
| src/world/east-island.ts | Authors second island layout |
| src/world/downtown.ts | Authors downtown street parcels |
| src/world/downtown-shops.ts | Authors detailed downtown storefronts |
| src/world/public-parking.ts | Authors stacked public parking |
| tests/public-parking.test.mjs | Checks parking geometry contracts |
| tests/browser/public-parking.spec.mjs | Exercises both parking levels |
| tests/downtown-shops.test.mjs | Checks downtown shop layouts |
| tests/browser/downtown-shops.spec.mjs | Exercises downtown shop transitions |
| src/world/skyline.ts | Authors downtown skyline geometry |
| src/world/civic-square.ts | Authors civic square park |
| src/world/downtown-waterfront.ts | Authors downtown coastal geometry |
| tests/downtown-waterfront.test.mjs | Checks pier support seams |
| tests/browser/downtown-waterfront.spec.mjs | Exercises waterfront walking route |
| tests/civic-square.test.mjs | Checks square park contracts |
| tests/browser/civic-square.spec.mjs | Exercises square park traversal |
| tests/skyline.test.mjs | Checks skyline geometry contracts |
| tests/browser/skyline.spec.mjs | Exercises walkable downtown arcades |
| tests/downtown.test.mjs | Checks downtown street contracts |
| tests/browser/downtown.spec.mjs | Exercises downtown street traversal |
| src/world/prison.ts | Authors detailed prison compound |
| src/world/construction.ts | Authors two construction sites |
| tests/construction.test.mjs | Checks worksite spatial contracts |
| tests/browser/construction.spec.mjs | Exercises both worksite entrances |
| src/world/farm.ts | Authors rural farm compound |
| tests/farm.test.mjs | Checks farm fences animals |
| tests/browser/farm.spec.mjs | Exercises farm gate entry |
| src/world/lifeguard.ts | Authors lifeguard beach post |
| src/world/motel.ts | Authors Palms Motel site |
| src/world/hospital.ts | Authors Town Hospital site |
| tests/lifeguard.test.mjs | Checks lifeguard post patrol |
| tests/browser/lifeguard.spec.mjs | Exercises lifeguard beach inspection |
| tests/prison.test.mjs | Checks gates and geometry |
| tests/browser/prison.spec.mjs | Traverses streamed prison yard |
| tests/east-island.test.mjs | Checks island expansion geometry |
| tests/browser/east-island.spec.mjs | Exercises east island traversal |
| src/world/vegetation.ts | Plans deterministic plant placement |
| src/world/scenery.ts | Fits registered island scenery |
| src/world/ambient.ts | Selects nearby ambient detail |
| src/world/boating.ts | Defines boat berth boundaries |
| src/world/charter-pier.ts | Places charter pier fixtures |
| src/world/lighthouse.ts | Authors coastal lighthouse landmark |
| src/rendering/lighthouse-beam.ts | Draws rotating night beacon |
| src/world/airport.ts | Authors Palm Field airport |
| src/rendering/airport-lights.ts | Draws night airfield lighting |
| src/gameplay/marina-charter.ts | Owns private charter transactions |
| src/gameplay/motel.ts | Owns motel purchase, sleep |
| src/gameplay/hospital.ts | Owns treatment, death bill |
| src/ui/marina-charter.ts | Presents marina checkout choices |
| src/ui/motel.ts | Presents motel purchase choices |
| src/ui/hospital.ts | Presents hospital treatment choices |
| src/ui/marina-charter.css | Styles marina charter controls |
| src/ui/motel.css | Styles motel purchase controls |
| src/ui/hospital.css | Styles hospital treatment controls |
| src/world/swimming.ts | Classifies safe swimming access |
| src/world/parking.ts | Fits deterministic parking bays |
| src/world/ambient-scenes.ts | Authors fixed island scenes |
| src/world/beach-life.ts | Authors beach visitor pockets |
| src/rendering/beach-fixtures.ts | Batches original beach fixtures |
| src/gameplay/ambient-scenes.ts | Streams bounded ambient scenes |
| tests/fixed-ambient-scenes.test.mjs | Verifies ambient scene residency |
| tests/browser/fixed-ambient-scenes.spec.mjs | Exercises fixed island scenes |
| src/gameplay/daily-routines.ts | Selects phased population policies |
| tests/daily-routines.test.mjs | Verifies daily admission rules |
| tests/browser/daily-routines.spec.mjs | Plays original island routines |
| src/pedestrians/index.ts | Simulates bounded sidewalk residents |
| src/wildlife/index.ts | Advances local shoreline patrols |
| src/rendering/wildlife.ts | Animates reviewed wildlife rigs |
| src/rendering/resident-reaction.ts | Samples shared fall poses |
| src/rendering/resident-geometry.ts | Combines compatible resident skins |
| src/rendering/resident-detail.ts | Selects resident detail levels |
| tests/resident-detail.test.mjs | Checks resident detail transitions |
| src/rendering/residents.ts | Owns independent animated rigs |
| tests/resident-reaction-art.test.mjs | Verifies resident reaction animation |
| tests/browser/street-reactions.spec.mjs | Exercises sidewalk street reactions |
| tests/resident-reactions.test.mjs | Verifies solid pedestrian reactions |
| tests/browser/resident-reactions.spec.mjs | Tests pedestrian contact gameplay |
| tests/player-health.test.mjs | Verifies player impact health |
| tests/browser/health.spec.mjs | Verifies rendered health lifecycle |
| tests/combat.test.mjs | Tests arcade combat behavior |
| tests/browser/combat.spec.mjs | Verifies integrated pointer combat |
| tests/residents.test.mjs | Verifies supported pedestrian routes |
| tests/browser/residents.spec.mjs | Verifies animated resident lifecycle |
| src/traffic/bus-service.ts | Plans finite bus stops |
| src/world/bus-stops.ts | Places marked curbside shelters |
| tests/bus-service.test.mjs | Checks bounded bus service |
| tests/browser/bus-service.spec.mjs | Exercises real bus stops |
| src/traffic/lanes.ts | Connects directed tile lanes |
| src/traffic/junctions.ts | Plans and gates intersections |
| src/traffic/signals.ts | Times and places signals |
| src/rendering/signals.ts | Renders streamed signal indicators |
| src/traffic/traffic.ts | Plans local traffic motion |
| src/traffic/residency.ts | Owns active traffic actors |
| src/world/district.ts | Places stable neighborhood lots |
| src/world/building-art.ts | Emits original exterior geometry |
| src/core/index.ts | Coordinates simulation session lifecycles |
| src/debug/index.ts | Presents opt-in scene diagnostics |
| src/debug/chunks.ts | Draws live chunk overview |
| src/debug/chunks.css | Styles chunk diagnostic map |
| src/debug/zoom.ts | Controls optional camera zoom |
| src/debug/zoom.css | Styles camera zoom controls |
| src/debug/performance.ts | Presents performance recording controls |
| src/profiling/actor-stress.ts | Runs staged actor benchmarks |
| src/profiling/npc-stress.ts | Benchmarks animated pedestrian crowds |
| src/profiling/vehicle-stress.ts | Benchmarks mixed vehicle fleets |
| tests/vehicle-stress.test.mjs | Guards fleet composition spacing |
| tests/npc-stress.test.mjs | Guards deterministic crowd placement |
| src/profiling/resolution.ts | Compares paired render resolutions |
| src/profiling/rain-comparison.ts | Exports matched rain traces |
| src/profiling/ocean-comparison.ts | Records matched beach flights |
| tests/browser/ocean-comparison.spec.mjs | Checks coast traces reflections |
| src/profiling/drive-detail.ts | Summarizes route render diagnostics |
| src/profiling/resolution-route.ts | Defines automated Downtown driving |
| src/profiling/trace.ts | Records bounded performance timelines |
| src/rendering/gpu-timing.ts | Samples supported GPU passes |
| src/rendering/render-timing.ts | Measures render submission scopes |
| src/rendering/webgl-timing.ts | Samples whole WebGL renders |
| src/profiling/index.ts | Profiles main world performance |
| src/rendering/index.ts | Owns main graphics lifecycle |
| src/rendering/camera.ts | Smooths heading and zoom |
| src/rendering/vehicle-damage.ts | Renders vehicle wear smoke |
| src/rendering/vegetation.ts | Loads tile owned greenery |
| src/rendering/scenery.ts | Batches streamed static scenery |
| src/rendering/rain.ts | Renders bounded camera streaks |
| src/rendering/rain-cover.ts | Rasterizes local static shelter |
| src/rendering/rain-puddles.ts | Shades localized surface rainwater |
| src/rendering/drive-upscaling.ts | Composes benchmark FSR upscaling |
| src/rendering/rain-reflections.ts | Composes optional puddle reflections |
| src/rendering/rain-sky.ts | Shades procedural sky reflections |
| tests/rain-sky.test.mjs | Checks reflected daylight palette |
| tests/browser/rain-reflections.spec.mjs | Checks reflection weather transitions |
| tests/rain-puddles.test.mjs | Checks gutter shader inputs |
| tests/rain-cover.test.mjs | Checks projected shelter heights |
| tests/browser/rain-comparison.spec.mjs | Checks combined rain export |
| src/rendering/surface-texture.ts | Owns procedural material textures |
| src/rendering/shadow-plan.ts | Plans sun shadow windows |
| src/rendering/day-night.ts | Samples authored lighting phases |
| src/rendering/night-lights.ts | Owns pooled night lighting |
| tests/night-lights.test.mjs | Verifies night lamp logic |
| src/rendering/terrain-light.ts | Shades terrain through phases |
| src/rendering/shadows.ts | Owns shared sun shadows |
| src/world/surface-finish.ts | Classifies authored surface finishes |
| src/physics/index.ts | Owns physics simulation resources |
| src/player/index.ts | Controls walking swimming transitions |
| src/vehicles/index.ts | Owns shared vehicle state |
| src/vehicles/interaction.ts | Plans vehicle exit positions |
| src/vehicles/transfer.ts | Interpolates vehicle transfer paths |
| src/rendering/transfer-art.ts | Samples procedural boarding poses |
| src/vehicles/boating.ts | Models separate water dynamics |
| src/vehicles/aircraft.ts | Models arcade helicopter motion |
| src/vehicles/flight-session.ts | Manages resident aircraft ownership |
| src/world/helipad.ts | Places marked helicopter pads |
| src/world/runway.ts | Defines authored grass airstrip |
| src/vehicles/plane.ts | Models arcade plane dynamics |
| src/rendering/airfield.ts | Batches visual airfield markings |
| src/vehicles/driving.ts | Models arcade driving motion |
| src/vehicles/wheel-physics.ts | Simulates per-wheel player physics |
| src/vehicles/motorcycle.ts | Models distinct motorcycle handling |
| src/vehicles/damage.ts | Derives collision damage severity |
| src/vehicles/driving-traction.ts | Classifies surface traction factors |
| src/physics/vehicle.ts | Creates planar driving chassis |
| src/input/movement.ts | Normalizes logical movement axes |
| src/input/index.ts | Maps keyboard movement actions |
| src/ui/index.ts | Presents scene lifecycle controls |
| src/ui/touch-controls.ts | Captures simultaneous touch controls |
| src/ui/touch-controls.css | Places responsive touch overlays |
| src/ui/minimap.ts | Draws local island maps |
| src/quality/index.ts | Stores fixed graphics presets |
| src/style.css | Styles main world viewport |
| src/assets/README.md | Documents reviewed asset ownership |
| src/assets/public-url.ts | Resolves public deployment paths |
| src/assets/index.ts | Validates reviewed model metadata |

| src/combat/index.ts | Advances arcade loadout actions |
| src/input/combat.ts | Owns pointer and wheel |
| src/ui/combat.ts | Presents wheel and crosshair |
| src/ui/combat.css | Styles original loadout overlay |
| src/player/health.ts | Owns session player health |
| src/ui/health.ts | Presents player health meter |
| src/ui/health.css | Styles compact health footer |
| src/rendering/combat-art.ts | Renders equipment and effects |
| src/rendering/jet-spray.ts | Renders bounded jet spray |

## Automated checks

| Path | Four-word purpose |
|---|---|
| tests/streaming.test.mjs | Verifies streaming collision ownership |
| tests/world.test.mjs | Verifies world identity boundaries |
| tests/island.test.mjs | Verifies island geometry collision |
| tests/camera.test.mjs | Verifies shared camera projection |
| tests/dependencies.test.mjs | Verifies graphics physics dependencies |
| tests/player.test.mjs | Verifies walking collision behavior |
| tests/swimming.test.mjs | Verifies swimming transition safety |
| tests/browser/swimming.spec.mjs | Verifies playable swimming lifecycle |
| tests/prop-impacts.test.mjs | Verifies prop physics residency |
| tests/traffic-lanes.test.mjs | Verifies directed road seams |
| tests/junctions.test.mjs | Verifies junction reservation policy |
| tests/signals.test.mjs | Verifies signal admission safety |
| tests/signal-art.test.mjs | Verifies signal visual ownership |
| tests/browser/signals.spec.mjs | Verifies playable signal behavior |
| tests/traffic.test.mjs | Verifies local traffic ownership |
| tests/browser/traffic.spec.mjs | Verifies streamed playable traffic |
| tests/browser/junctions.spec.mjs | Verifies real queued turns |
| tests/browser/prop-impacts.spec.mjs | Verifies roadside prop lifecycle |
| tests/props.test.mjs | Verifies prop metadata contracts |
| tests/browser/props.spec.mjs | Verifies runtime registry initialization |
| tests/vehicles.test.mjs | Verifies vehicle occupancy lifecycle |
| tests/vehicle-entry.test.mjs | Verifies safe vehicle exits |
| tests/boating.test.mjs | Verifies boating and docking |
| tests/charter-pier.test.mjs | Checks pier and saves |
| tests/marina-charter.test.mjs | Verifies charter transaction invariants |
| tests/motel.test.mjs | Verifies motel safehouse invariants |
| tests/hospital.test.mjs | Verifies hospital respawn invariants |
| tests/emergency.test.mjs | Verifies emergency callout rules |
| tests/browser/marina-charter.spec.mjs | Exercises real charter trips |
| tests/browser/motel.spec.mjs | Exercises motel purchase, suite |
| tests/browser/hospital.spec.mjs | Exercises treatment, death respawn |
| tests/browser/emergency.spec.mjs | Plays ambulance shift start |
| tests/lighthouse.test.mjs | Checks coastal lighthouse geometry |
| tests/browser/lighthouse.spec.mjs | Exercises lighthouse night visit |
| tests/airport.test.mjs | Checks airport geometry streaming |
| tests/browser/airport.spec.mjs | Exercises airport day night |
| tests/browser/boating.spec.mjs | Verifies playable boating lifecycle |
| tests/driving.test.mjs | Verifies arcade handling behaviors |
| tests/motorcycle.test.mjs | Verifies motorcycle handling ownership |
| tests/wheel-physics.test.mjs | Verifies per-wheel physics behavior |
| tests/browser/motorcycle.spec.mjs | Verifies playable motorcycle lifecycle |
| tests/weather.test.mjs | Verifies shower timing lifecycle |
| tests/driving-traction.test.mjs | Compares surface traction behavior |
| tests/driving-body.test.mjs | Verifies Rapier driving contacts |
| tests/vehicle-damage.test.mjs | Verifies impact damage propulsion |
| tests/vehicle-damage-rendering.test.mjs | Verifies damage effect ownership |
| tests/browser/vehicle-damage.spec.mjs | Verifies island crash damage |
| tests/browser/driving.spec.mjs | Verifies in-game driving ownership |
| tests/browser/driving-camera.spec.mjs | Verifies driving camera transitions |
| tests/browser/streaming-driving.spec.mjs | Checks driving streaming progress |
| tests/browser/vehicle-entry.spec.mjs | Verifies in-game seat transitions |
| tests/parking.test.mjs | Verifies clear parking footprints |
| tests/browser/parking.spec.mjs | Verifies parked vehicle residency |
| tests/touch-movement.test.mjs | Verifies radial movement input |
| tests/input.test.mjs | Verifies action keyboard ownership |
| tests/physics.test.mjs | Verifies physics timing ownership |
| tests/startup.test.mjs | Verifies startup lifecycle behavior |
| tests/assets.test.mjs | Verifies asset redistribution enforcement |
| scripts/check-assets.mjs | Checks asset redistribution evidence |
| scripts/external-rapier-wasm.mjs | Externalizes verified physics binary |
| tests/external-rapier-wasm.test.mjs | Verifies physics binary extraction |
| tests/browser/main.spec.mjs | Verifies main scene behavior |
| tests/minimap.test.mjs | Verifies northward map projection |
| tests/vegetation.test.mjs | Verifies deterministic vegetation clearance |
| tests/resident-geometry.test.mjs | Checks merged skin fidelity |
| tests/actor-visibility.test.mjs | Verifies conservative skin bounds |
| tests/vegetation-rendering.test.mjs | Verifies instanced vegetation ownership |
| tests/material-warmup.test.mjs | Checks targeted preparation lifecycle |
| tests/props-rendering.test.mjs | Checks shared lamp ownership |
| tests/scenery.test.mjs | Verifies scenery fallback ownership |
| tests/surface-finish.test.mjs | Verifies finish sampling seams |
| tests/day-night.test.mjs | Verifies phased lighting timing |
| tests/browser/day-night.spec.mjs | Verifies rendered phase transitions |
| tests/shadow-plan.test.mjs | Verifies sun shadow planning |
| tests/browser/lighting.spec.mjs | Verifies sun shadow rendering |
| tests/browser/materials.spec.mjs | Compares rendered material finishes |
| tests/browser/infill.spec.mjs | Verifies island infill rendering |
| tests/ambient.test.mjs | Verifies ambient selection rules |
| tests/browser/ambient.spec.mjs | Verifies streamed ambient details |
| tests/quality.test.mjs | Tests graphics preference persistence |
| tests/browser/touch.spec.mjs | Plays touch island interactions |
| tests/browser/minimap.spec.mjs | Verifies minimap and orbit |
| tests/debug.test.mjs | Verifies diagnostic cadence sampling |
| tests/profiling.test.mjs | Verifies bounded profiling samples |
| tests/streaming-tiles.test.mjs | Verifies streaming tile budget |
| tests/browser/debug.spec.mjs | Verifies gameplay diagnostic controls |
| tests/debug-zoom.test.mjs | Verifies bounded zoom fallback |
| tests/debug-chunks.test.mjs | Verifies chunk map projection |
| tests/drive-detail.test.mjs | Checks route draw attribution |
| tests/resolution-benchmark.test.mjs | Checks sparse comparison statistics |
| tests/performance-trace.test.mjs | Verifies bounded trace recording |
| tests/render-timing.test.mjs | Verifies scoped render timing |
| tests/browser/debug-zoom.spec.mjs | Verifies playable zoom calibration |
| tests/browser/debug-chunks.spec.mjs | Verifies read-only chunk controls |
| tests/browser/scenery-batches.spec.mjs | Compares matched scenery rendering |
| tests/browser/performance-trace.spec.mjs | Verifies live performance recording |
| tests/browser/material-preparation.spec.mjs | Verifies streamed material preparation |
| tests/browser/playtest-vehicles.spec.mjs | Verifies vehicle playtest fixes |
| tests/browser/playtest-player.spec.mjs | Verifies player playtest improvements |
| tests/browser/profiling.spec.mjs | Verifies browser benchmark exports |
| src/traffic/taxi.ts | Models passenger taxi ownership |
| tests/taxi.test.mjs | Verifies passenger taxi policies |
| tests/traffic-takeover.test.mjs | Verifies traffic ownership handoff |
| tests/browser/traffic-takeover.spec.mjs | Verifies playable vehicle takeover |
| tests/wildlife.test.mjs | Checks dry wildlife patrols |
| tests/browser/wildlife.spec.mjs | Verifies animated shoreline wildlife |
| tests/wildlife-glb.test.mjs | Checks trimmed wildlife clips |
| asset-licenses/2026-12-15-wildlife-animation-trim.md | Records modified wildlife approvals |
| tests/browser/taxi.spec.mjs | Verifies mapped taxi rides |
| tests/plane.test.mjs | Verifies arcade plane motion |
| tests/helicopter.test.mjs | Verifies arcade helicopter motion |
| tests/browser/aircraft.spec.mjs | Verifies main world flight |
| tests/transfer-art.test.mjs | Verifies procedural boarding poses |
| tests/vehicle-transfer.test.mjs | Verifies vehicle transfer timing |
| playwright.config.mjs | Configures production browser checks |
| .github/workflows/check.yml | Runs automated foundation checks |

Future subsystem directories are described in ARCHITECTURE.md; add them only when implemented.

## Model files and evidence

| Path | Four-word purpose |
|---|---|
| public/models/manifest.json | Inventories reviewed model metadata |
| public/models/ATTRIBUTION.txt | Credits redistributed Polyfork models |
| asset-licenses/README.md | Records asset licensing evidence |
| asset-licenses/2026-12-09-model-intake.md | Records added model evidence |
| public/models/vehicles/air/.gitkeep | Preserves aircraft asset directory |

Bulk GLBs are indexed by the model manifest rather than individual file rows.

## Original model authoring

| Path | Four-word purpose |
|---|---|
| scripts/models/original-models.mjs | Authors original model geometry |
| scripts/models/export-original-models.mjs | Exports original binary models |
| scripts/models/review.html | Previews generated exported models |
| scripts/models/capture-review.mjs | Captures model review images |
| asset-licenses/2026-12-10-codex-models.md | Records original model provenance |
| tests/original-models.test.mjs | Validates original exported geometry |
| asset-licenses/previews/codex-models.jpg | Shows reviewed original exports |

## Audio catalog and evidence

| Path | Four-word purpose |
|---|---|
| public/audio/manifest.json | Indexes reviewed audio metadata |
| asset-licenses/2026-12-10-freesound-audio.md | Records audio license evidence |

Bulk audio files are indexed by the audio manifest rather than individual file rows.

## Supplied engine reference

| Path | Four-word purpose |
|---|---|
| rally-engine-integration/INTEGRATION.md | Documents supplied integration limitations |
| rally-engine-integration/README.md | Explains supplied reference demo |
| rally-engine-integration/integration/engine-audio.ts | Provides unintegrated sample engine |

Supplied reference retained unchanged. F095 ships the 16 hash-reviewed files through public/audio/manifest.json under the D-128 owner-confirmed permission record; the demo itself is not shipped.
