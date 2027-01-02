# File map

Repository-relative paths grouped by subsystem, one row per file, exactly four English words per description. Keep current on additions/renames; omit generated files, dependencies and bulk model/audio assets (use manifests).

## Project documents

| Path | Four-word purpose |
|---|---|
| AGENTS.md | Defines coding agent rules |
| LICENSE | Defines project redistribution terms |
| README.md | Introduces project and documentation |
| game-development-docs/ARCHITECTURE.md | Defines current technical contracts |
| game-development-docs/DECISIONS.md | Records decisions and questions |
| game-development-docs/EDITOR_ASSET_INVENTORY.md | Classifies authored art families |
| game-development-docs/FEATURE_ROADMAP.md | Queues ordered implementation features |
| game-development-docs/FILE_MAP.md | Indexes repository file responsibilities |
| game-development-docs/GAME_DESIGN.md | Describes gameplay and vision |
| game-development-docs/GAME_DEVELOPMENT_PLAN.md | Orders implementation milestone gates |
| game-development-docs/MAP_EDITOR_V2.md | Defines creative city contracts |
| game-development-docs/ORIGINAL_NOTES.txt | Preserves original owner notes |
| game-development-docs/PROBLEMS.md | Tracks unresolved project issues |
| game-development-docs/PROGRESS.md | Records latest development progress |
| game-development-docs/REQUIREMENTS.md | Tracks original requirement coverage |

## Configuration and CI

| Path | Four-word purpose |
|---|---|
| .github/workflows/check.yml | Runs automated foundation checks |
| .github/workflows/pages.yml | Builds and publishes Pages |
| .gitignore | Excludes generated local files |
| .npmrc | Enforces exact compatible dependencies |
| index.html | Hosts main application entry |
| package-lock.json | Locks reproducible dependency tree |
| package.json | Defines dependencies and commands |
| playwright.config.mjs | Configures production browser checks |
| tsconfig.json | Configures strict TypeScript checks |
| vite.config.mjs | Enforces reviewed public assets |

## Source: assets

| Path | Four-word purpose |
|---|---|
| src/assets/README.md | Documents reviewed asset ownership |
| src/assets/catalog-canonical.ts | Identifies canonical catalog models |
| src/assets/catalog-model-bounds.json | Stores measured model metadata |
| src/assets/catalog-prefab-bounds.json | Stores authored prefab measurements |
| src/assets/catalog-thumbnails.json | Maps source thumbnail revisions |
| src/assets/catalog.ts | Indexes editor asset metadata |
| src/assets/index.ts | Validates reviewed model metadata |
| src/assets/public-url.ts | Resolves public deployment paths |

## Source: audio

| Path | Four-word purpose |
|---|---|
| src/audio/craft.ts | Synthesizes boat aircraft engines |
| src/audio/engine-model.ts | Models virtual gearbox rpm |
| src/audio/engine-voice.ts | Synthesizes procedural engine voices |
| src/audio/footsteps.ts | Synthesizes gait matched footsteps |
| src/audio/honk.ts | Times blocked traffic honks |
| src/audio/impacts.ts | Synthesizes crash prop impacts |
| src/audio/index.ts | Owns streamed game audio |
| src/audio/player-feedback.ts | Synthesizes player feedback sounds |
| src/audio/sample-engine.ts | Mixes supplied engine samples |
| src/audio/settings.ts | Defines shared audio preferences |
| src/audio/siren.ts | Fades police siren distance |
| src/audio/thunder.ts | Synthesizes outdoor thunder rumble |
| src/audio/tires.ts | Synthesizes tire road noise |

## Source: combat

| Path | Four-word purpose |
|---|---|
| src/combat/index.ts | Advances arcade loadout actions |

## Source: core

| Path | Four-word purpose |
|---|---|
| src/core/index.ts | Coordinates simulation session lifecycles |

## Source: debug

| Path | Four-word purpose |
|---|---|
| src/debug/chunks.css | Styles chunk diagnostic map |
| src/debug/chunks.ts | Draws live chunk overview |
| src/debug/index.ts | Presents opt-in scene diagnostics |
| src/debug/launch-options.ts | Catalogs startup query options |
| src/debug/performance.ts | Presents performance recording controls |
| src/debug/traffic-arrows.ts | Builds directed traffic overlays |
| src/debug/zoom.css | Styles camera zoom controls |
| src/debug/zoom.ts | Controls optional camera zoom |

## Source: editor

| Path | Four-word purpose |
|---|---|
| src/editor/city-actor-markers.ts | Seeds actor marker patrols |
| src/editor/city-life-context.ts | Derives city life context |
| src/editor/city-asset-browser.ts | Plans browser preference queries |
| src/editor/city-asset-thumbnail.ts | Displays bounded atlas thumbnails |
| src/editor/city-authored-art.ts | Builds authored prefab geometry |
| src/editor/city-coast.ts | Derives raster coast distances |
| src/editor/city-compiler.ts | Compiles dirty city chunks |
| src/editor/city-detail-codec.ts | Encodes bounded site geometry |
| src/editor/city-editor.css | Styles city editor interface |
| src/editor/city-editor.ts | Controls city editor interactions |
| src/editor/city-objects.ts | Plans catalog object placement |
| src/editor/city-original.ts | Snapshots authored world copies |
| src/editor/city-motion.ts | Integrates continuous editor input |
| src/editor/city-placement-art.ts | Shares placement collision geometry |
| src/editor/city-progress.ts | Stores per-city gameplay progress |
| src/editor/city-pois.ts | Compiles validated functional sites |
| src/editor/city-poi-progress.ts | Stores city service ledger |
| src/editor/city-play.ts | Runs integrated city play |
| src/editor/city-road-edit.ts | Coordinates atomic frontage edits |
| src/editor/city-road-mesh.ts | Builds solid road ribbons |
| src/editor/city-road-network.ts | Plans connected road transactions |
| src/editor/city-road-profiles.ts | Defines road profile catalog |
| src/editor/city-stage.ts | Owns city rendering lifecycle |
| src/editor/city-store.ts | Stores named cities safely |
| src/editor/city-terrain-brush.ts | Authors atomic terrain strokes |
| src/editor/city-tool-icons.ts | Defines city toolbar icons |
| src/editor/city-play-fixtures.ts | Defines exact play fixtures |
| src/editor/city-support.ts | Indexes spatial support queries |
| src/editor/city-traffic.ts | Simulates bounded legal traffic |
| src/editor/city-vehicles.ts | Defines city vehicle policy |
| src/editor/city-view-data.ts | Adapts compiled city geometry |
| src/editor/city-world-source.ts | Adapts cities to runtime |
| src/editor/city-lot-dressing.ts | Plans resident lot dressing |
| src/editor/city-zoning.ts | Plans deterministic frontage growth |
| src/editor/city.ts | Validates versioned city documents |
| src/editor/editor.css | Styles integrated play HUD |
| src/editor/legacy-plants.ts | Preserves migrated vegetation lassos |
| src/editor/map.ts | Validates versioned island drafts |
| src/editor/modes.ts | Coordinates city mode lifecycles |
| src/editor/roads.ts | Builds directed Bézier lanes |
| src/editor/terrain.ts | Builds custom terrain geometry |
| src/editor/traffic.ts | Animates bounded custom traffic |

## Source: entry

| Path | Four-word purpose |
|---|---|
| src/main.ts | Wires main application lifecycle |
| src/style.css | Styles main world viewport |

## Source: gameplay

| Path | Four-word purpose |
|---|---|
| src/gameplay/ambience.ts | Derives place ambience levels |
| src/gameplay/ambient-scenes.ts | Streams bounded ambient scenes |
| src/gameplay/angler.ts | Samples dockside fishing poses |
| src/gameplay/breakdown.ts | Schedules bounded roadside events |
| src/gameplay/cafe-shelter.ts | Reacts to patio rainfall |
| src/gameplay/daily-routines.ts | Selects phased population policies |
| src/gameplay/dealership.ts | Owns vehicle purchase policy |
| src/gameplay/deliveries.ts | Advances optional delivery objectives |
| src/gameplay/emergency.ts | Advances emergency callout objectives |
| src/gameplay/fishing.ts | Runs timed fishing attempts |
| src/gameplay/fuel.ts | Owns fuel transaction rules |
| src/gameplay/golden-palms.ts | Owns golden palm collection |
| src/gameplay/arrest.ts | Owns arrest fine settlement |
| src/gameplay/hospital.ts | Owns treatment, death bill |
| src/gameplay/interior-session.ts | Runs isolated indoor sessions |
| src/gameplay/island-retail.ts | Authors island customer routes |
| src/gameplay/local-save.ts | Validates browser progress snapshots |
| src/gameplay/marina-charter.ts | Owns private charter transactions |
| src/gameplay/market.ts | Owns market schedule, food |
| src/gameplay/poi-roles.ts | Defines functional site roles |
| src/gameplay/motel.ts | Owns motel purchase, sleep |
| src/gameplay/oranges.ts | Samples interactive orange spills |
| src/gameplay/retail.ts | Samples bounded shop routines |
| src/gameplay/teleport.ts | Resolves safe teleport landings |
| src/gameplay/vehicle-jobs.ts | Tracks repeatable vehicle contracts |
| src/gameplay/wallet.ts | Owns unique session rewards |
| src/gameplay/session-atmosphere.ts | Owns shared session controllers |
| src/gameplay/weather.ts | Samples outdoor shower timing |
| src/gameplay/workshop.ts | Owns service garage state |

## Source: input

| Path | Four-word purpose |
|---|---|
| src/input/combat.ts | Owns pointer, wheel, touch |
| src/input/index.ts | Maps keyboard movement actions |
| src/input/movement.ts | Normalizes logical movement axes |
| src/input/touch-mode.ts | Maps vehicle touch modes |

## Source: pedestrians

| Path | Four-word purpose |
|---|---|
| src/pedestrians/index.ts | Simulates bounded sidewalk residents |
| src/pedestrians/lane-controller.ts | Walks pedestrians along lanes |

## Source: physics

| Path | Four-word purpose |
|---|---|
| src/physics/index.ts | Owns physics simulation resources |
| src/physics/vehicle.ts | Creates planar driving chassis |

## Source: player

| Path | Four-word purpose |
|---|---|
| src/player/bench-sitting.ts | Models bench sitting state |
| src/player/health.ts | Owns session player health |
| src/player/index.ts | Controls walking swimming transitions |
| src/player/knockdown.ts | Models player road knockdown |

## Source: police

| Path | Four-word purpose |
|---|---|
| src/police/index.ts | Owns local police response |
| src/police/routes.ts | Routes cruisers along lanes |
| src/police/wanted.ts | Tracks wanted level timing |

## Source: profiling

| Path | Four-word purpose |
|---|---|
| src/profiling/actor-stress.ts | Runs staged actor benchmarks |
| src/profiling/drive-detail.ts | Summarizes route render diagnostics |
| src/profiling/index.ts | Shares route movement summaries |
| src/profiling/npc-stress.ts | Benchmarks animated pedestrian crowds |
| src/profiling/ocean-comparison.ts | Records matched beach flights |
| src/profiling/rain-comparison.ts | Exports matched rain traces |
| src/profiling/real-load.ts | Benchmarks live world segments |
| src/profiling/resolution-route.ts | Defines automated Downtown driving |
| src/profiling/resolution.ts | Compares paired render resolutions |
| src/profiling/trace.ts | Records bounded performance timelines |
| src/profiling/vehicle-stress.ts | Benchmarks mixed vehicle fleets |

## Source: props

| Path | Four-word purpose |
|---|---|
| src/props/index.ts | Registers interactive prop definitions |
| src/props/policy.ts | Shares knockable prop policy |

## Source: quality

| Path | Four-word purpose |
|---|---|
| src/quality/index.ts | Stores fixed graphics presets |

## Source: rendering

| Path | Four-word purpose |
|---|---|
| src/rendering/actor-visibility.ts | Culls offscreen animated skins |
| src/rendering/airfield.ts | Batches visual airfield markings |
| src/rendering/airport-lights.ts | Draws night airfield lighting |
| src/rendering/assets/coastal-sky.jpg | Supplies directional cloud panorama |
| src/rendering/atmosphere.ts | Shades fog and flashes |
| src/rendering/beach-fixtures.ts | Batches original beach fixtures |
| src/rendering/camera.ts | Smooths heading and zoom |
| src/rendering/catalog-box-art.ts | Renders catalog fixture meshes |
| src/rendering/coast-guard-art.ts | Renders station night beacon |
| src/rendering/coastal-sky.ts | Samples shared coastal sky |
| src/rendering/combat-art.ts | Renders equipment and effects |
| src/rendering/day-night.ts | Samples authored lighting phases |
| src/rendering/delivery-marker.ts | Draws active delivery waypoint |
| src/rendering/poi-signs.ts | Renders nearby functional signage |
| src/rendering/drive-upscaling.ts | Composes benchmark FSR upscaling |
| src/rendering/emergency-lights.ts | Flashes ambulance roof lights |
| src/rendering/golden-palm-art.ts | Draws floating golden palms |
| src/rendering/gpu-timing.ts | Samples supported GPU passes |
| src/rendering/ground-maps.ts | Builds periodic ground maps |
| src/rendering/ground-view-bounds.ts | Caches exact ground bounds |
| src/rendering/ground.ts | Shades multiple ground paths |
| src/rendering/index.ts | Owns main graphics lifecycle |
| src/rendering/island-coasts.ts | Samples authored coastline shading |
| src/rendering/jet-spray.ts | Renders bounded jet spray |
| src/rendering/lighthouse-beam.ts | Draws rotating night beacon |
| src/rendering/line-fishing.ts | Draws active fishing gear |
| src/rendering/market-art.ts | Draws leased market stalls |
| src/rendering/material-warmup.ts | Queues processed source preparation |
| src/rendering/neighborhood-art.ts | Renders oranges and catches |
| src/rendering/night-lights.ts | Owns pooled night lighting |
| src/rendering/occlusion-bubble.ts | Dither bubble reveals player |
| src/rendering/ocean-detail.ts | Generates tiled foam detail |
| src/rendering/police-art.ts | Renders police cone overlays |
| src/rendering/portside-smoke.ts | Renders bounded chimney smoke |
| src/rendering/props.ts | Renders rigid prop poses |
| src/rendering/quarry-art.ts | Renders conveyor rock load |
| src/rendering/rain-cover.ts | Rasterizes local static shelter |
| src/rendering/rain-puddles.ts | Shades localized surface rainwater |
| src/rendering/rain-reflections.ts | Composes optional puddle reflections |
| src/rendering/rain-sky.ts | Shades procedural sky reflections |
| src/rendering/raster-coasts.ts | Samples shared coastal shading |
| src/rendering/rain.ts | Renders bounded camera streaks |
| src/rendering/render-timing.ts | Measures render submission scopes |
| src/rendering/resident-detail.ts | Selects resident detail levels |
| src/rendering/resident-geometry.ts | Combines compatible resident skins |
| src/rendering/resident-reaction.ts | Samples shared fall poses |
| src/rendering/residents.ts | Owns independent animated rigs |
| src/rendering/scenery.ts | Batches streamed static scenery |
| src/rendering/shadow-plan.ts | Plans sun shadow windows |
| src/rendering/shadows.ts | Owns shared sun shadows |
| src/rendering/signals.ts | Renders streamed signal indicators |
| src/rendering/surface-texture.ts | Owns procedural material textures |
| src/rendering/terrain-light.ts | Shades terrain through phases |
| src/rendering/tracks.ts | Ring-buffer ground track decals |
| src/rendering/transfer-art.ts | Samples procedural boarding poses |
| src/rendering/vegetation.ts | Loads tile owned greenery |
| src/rendering/vehicle-damage.ts | Renders vehicle wear smoke |
| src/rendering/vehicle-paint.ts | Recolors private body geometry |
| src/rendering/water.ts | Shades animated island water |
| src/rendering/webgl-timing.ts | Samples whole WebGL renders |
| src/rendering/wildlife.ts | Animates reviewed wildlife rigs |
| src/rendering/wind-farm-art.ts | Renders rotating wind turbines |
| src/rendering/wireframe-view.ts | Renders grey triangle wireframe |

## Source: traffic

| Path | Four-word purpose |
|---|---|
| src/traffic/bus-service.ts | Plans finite bus stops |
| src/traffic/connections.ts | Indexes and selects connections |
| src/traffic/fleet.ts | Defines shared traffic fleet |
| src/traffic/junctions.ts | Plans and gates intersections |
| src/traffic/lanes.ts | Connects directed tile lanes |
| src/traffic/navigation.ts | Builds local route choices |
| src/traffic/reactions.ts | Plans bounded reactive maneuvers |
| src/traffic/rejoin.ts | Indexes reachable lane entries |
| src/traffic/residency.ts | Owns active traffic actors |
| src/traffic/signals.ts | Times and places signals |
| src/traffic/taxi.ts | Models passenger taxi ownership |
| src/traffic/takeover.ts | Defines shared takeover policy |
| src/traffic/traffic.ts | Plans local traffic motion |
| src/traffic/lane-controller.ts | Decides shared traffic behaviour |

## Source: ui

| Path | Four-word purpose |
|---|---|
| src/ui/audio.css | Styles accessible audio control |
| src/ui/audio.ts | Controls master sound settings |
| src/ui/cloud-transition.css | Styles teleport cloud overlay |
| src/ui/cloud-transition.ts | Animates teleport cloud cover |
| src/ui/combat.css | Styles original loadout overlay |
| src/ui/combat.ts | Presents wheel and crosshair |
| src/ui/dealership.css | Styles dealer catalog controls |
| src/ui/dealership.ts | Presents dealer purchase choices |
| src/ui/delivery.css | Styles mission and waypoints |
| src/ui/delivery.ts | Presents optional delivery objectives |
| src/ui/fuel.css | Styles fuel display controls |
| src/ui/fuel.ts | Renders fuel gauge dialog |
| src/ui/poi-services.ts | Renders interactive service dialog |
| src/ui/poi-services.css | Styles interactive service dialog |
| src/ui/health.css | Styles compact health footer |
| src/ui/health.ts | Presents player health meter |
| src/ui/hospital.css | Styles hospital treatment controls |
| src/ui/hospital.ts | Presents hospital treatment choices |
| src/ui/index.ts | Presents scene lifecycle controls |
| src/ui/launch-menu.css | Styles diagnostic launch dialog |
| src/ui/launch-menu.ts | Builds diagnostic launch dialog |
| src/ui/loading-splash.ts | Shows genuine startup progress |
| src/ui/marina-charter.css | Styles marina charter controls |
| src/ui/marina-charter.ts | Presents marina checkout choices |
| src/ui/market.css | Styles market food controls |
| src/ui/market.ts | Presents market food choices |
| src/ui/minimap.ts | Draws local island maps |
| src/ui/motel.css | Styles motel purchase controls |
| src/ui/motel.ts | Presents motel purchase choices |
| src/ui/pause-menu.css | Styles pause title screens |
| src/ui/pause-menu.ts | Presents pause and settings |
| src/ui/play-list.ts | Loads saved map entries |
| src/ui/settings-panel.css | Styles shared settings panel |
| src/ui/settings-panel.ts | Presents shared settings controls |
| src/ui/touch-controls.css | Places responsive touch overlays |
| src/ui/touch-controls.ts | Captures simultaneous touch controls |
| src/ui/wallet.css | Styles compact cash footer |
| src/ui/wallet.ts | Displays balance and payouts |
| src/ui/wanted.css | Styles wanted status indicators |
| src/ui/wanted.ts | Presents wanted status indicators |
| src/ui/workshop.css | Styles workshop service dialog |
| src/ui/workshop.ts | Presents workshop controls accessibly |

## Source: vehicles

| Path | Four-word purpose |
|---|---|
| src/vehicles/aircraft.ts | Models arcade helicopter motion |
| src/vehicles/boating.ts | Models separate water dynamics |
| src/vehicles/damage.ts | Derives collision damage severity |
| src/vehicles/driving-traction.ts | Classifies surface traction factors |
| src/vehicles/controller.ts | Steps shared vehicle controller |
| src/vehicles/definitions.ts | Defines every vehicle kind |
| src/vehicles/driving.ts | Models arcade driving motion |
| src/vehicles/flight-session.ts | Manages resident aircraft ownership |
| src/vehicles/index.ts | Owns shared vehicle state |
| src/vehicles/interaction.ts | Plans vehicle exit positions |
| src/vehicles/motorcycle.ts | Models distinct motorcycle handling |
| src/vehicles/plane.ts | Models arcade plane dynamics |
| src/vehicles/transfer.ts | Interpolates vehicle transfer paths |
| src/vehicles/wheel-physics.ts | Simulates per-wheel player physics |

## Source: wildlife

| Path | Four-word purpose |
|---|---|
| src/wildlife/index.ts | Advances local shoreline patrols |

## Source: world

| Path | Four-word purpose |
|---|---|
| src/world/airport.ts | Authors Palm Field airport |
| src/world/ambient-scenes.ts | Authors fixed island scenes |
| src/world/ambient.ts | Selects nearby ambient detail |
| src/world/beach-life.ts | Authors beach visitor pockets |
| src/world/bench-seats.ts | Registers main world benches |
| src/world/boating.ts | Defines boat berth boundaries |
| src/world/breakdown-sites.ts | Authors clear roadside sites |
| src/world/building-art.ts | Emits original exterior geometry |
| src/world/bus-stops.ts | Places marked curbside shelters |
| src/world/catalog-box-art.ts | Prepares catalog fixture groups |
| src/world/catalog-placement-data.json | Stores authored catalog placements |
| src/world/catalog-tile-art.ts | Decodes bounded catalog triangles |
| src/world/charter-pier.ts | Places charter pier fixtures |
| src/world/civic-square.ts | Authors civic square park |
| src/world/coast-guard.ts | Authors coast guard station |
| src/world/courthouse.ts | Defines civic layout collision |
| src/world/construction.ts | Authors two construction sites |
| src/world/dealership.ts | Authors showroom and stock |
| src/world/deliveries.ts | Authors supermarket delivery routes |
| src/world/district.ts | Places stable neighborhood lots |
| src/world/downtown-shops.ts | Authors detailed downtown storefronts |
| src/world/downtown-waterfront.ts | Authors downtown coastal geometry |
| src/world/downtown.ts | Authors downtown street parcels |
| src/world/east-island.ts | Authors second island layout |
| src/world/emergency.ts | Authors emergency patient sites |
| src/world/farm.ts | Authors rural farm compound |
| src/world/fishing-spots.ts | Authors shoreline fishing spots |
| src/world/food-display.ts | Authors static food placements |
| src/world/foundation-verges.ts | Generates soft foundation verges |
| src/world/fuel-station.ts | Defines forecourt and cutaway |
| src/world/helipad.ts | Places marked helicopter pads |
| src/world/hospital.ts | Authors Town Hospital site |
| src/world/index.ts | Manages world tile residency |
| src/world/interiors.ts | Defines namespaced room portals |
| src/world/island-interiors.ts | Indexes island interior doors |
| src/world/island.ts | Builds streamed island geometry |
| src/world/lifeguard.ts | Authors lifeguard beach post |
| src/world/lighthouse.ts | Authors coastal lighthouse landmark |
| src/world/map-preparation-buffers.ts | Finds unique transferable buffers |
| src/world/map-preparation-kernel.ts | Shares pure map builders |
| src/world/map-preparation.ts | Schedules cached map preparation |
| src/world/map-preparation.worker.ts | Builds transferable map payloads |
| src/world/market.ts | Authors weekly market layout |
| src/world/motel.ts | Authors Palms Motel site |
| src/world/neighborhood-sites.ts | Authors neighborhood scene coordinates |
| src/world/world-source.ts | Defines shared world contract |
| src/world/palm-ridge.ts | Defines ridge terrain layout |
| src/world/parking.ts | Fits deterministic parking bays |
| src/world/point-index.ts | Indexes ordered ground candidates |
| src/world/portside.ts | Authors Portside Works district |
| src/world/prefab-art.ts | Exports parametric prefab recipes |
| src/world/prefab-parts.ts | Exports remaining fixture recipes |
| src/world/prison.ts | Authors detailed prison compound |
| src/world/procedural-interiors.ts | Generates deterministic indoor layouts |
| src/world/promenade.ts | Authors seafront promenade bands |
| src/world/props.ts | Places and streams props |
| src/world/public-parking.ts | Authors stacked public parking |
| src/world/quarry.ts | Authors Heron Pit quarry |
| src/world/reservoir.ts | Defines reservoir terrain layout |
| src/world/retail-fixtures.ts | Defines roadside service fixtures |
| src/world/room-boxes.ts | Builds shared interior geometry |
| src/world/runway.ts | Defines authored grass airstrip |
| src/world/scenery.ts | Fits registered island scenery |
| src/world/skyline.ts | Authors downtown skyline geometry |
| src/world/street-lights.ts | Places knockdown street lights |
| src/world/surface-finish.ts | Classifies authored surface finishes |
| src/world/swimming.ts | Classifies safe swimming access |
| src/world/vegetation.ts | Plans deterministic plant placement |
| src/world/vehicle-jobs.ts | Authors beach vehicle jobs |
| src/world/village.ts | Authors Heron Village cluster |
| src/world/wind-farm.ts | Authors North Ridge windfarm |
| src/world/workshop.ts | Defines coastal garage geometry |

## Node tests and fixtures

| Path | Four-word purpose |
|---|---|
| tests/actor-visibility.test.mjs | Verifies conservative skin bounds |
| tests/airport.test.mjs | Checks airport geometry streaming |
| tests/ambient.test.mjs | Verifies ambient selection rules |
| tests/assets.test.mjs | Verifies asset redistribution enforcement |
| tests/atmosphere.test.mjs | Checks deterministic atmosphere cues |
| tests/audio.test.mjs | Tests audio playback cleanup |
| tests/bench-sitting.test.mjs | Verifies bench sitting behavior |
| tests/boating.test.mjs | Verifies boating and docking |
| tests/breakdown.test.mjs | Verifies roadside event scheduling |
| tests/bus-service.test.mjs | Checks bounded bus service |
| tests/camera.test.mjs | Verifies shared camera projection |
| tests/catalog-main-world.test.mjs | Verifies catalog world integration |
| tests/civic-catalog-parity.test.mjs | Checks civic export parity |
| tests/charter-pier.test.mjs | Checks pier and saves |
| tests/city-document.test.mjs | Verifies city document contracts |
| tests/city-life.test.mjs | Verifies custom map life |
| tests/city-editor-polish.test.mjs | Verifies motion collision contracts |
| tests/city-editor-view.test.mjs | Verifies city view contracts |
| tests/city-objects.test.mjs | Verifies object placement contracts |
| tests/city-original.test.mjs | Verifies independent original forks |
| tests/city-road-edit.test.mjs | Verifies editable road transactions |
| tests/city-roads.test.mjs | Verifies road topology contracts |
| tests/city-terrain-brush.test.mjs | Verifies terrain stroke contracts |
| tests/city-play-fixtures.test.mjs | Verifies exact play fixtures |
| tests/city-support.test.mjs | Verifies indexed support parity |
| tests/city-traffic.test.mjs | Verifies traffic play contracts |
| tests/city-vehicles.test.mjs | Verifies city vehicle policy |
| tests/city-asset-browser.test.mjs | Verifies browser preference contracts |
| tests/city-density.test.mjs | Verifies density dressing contracts |
| tests/city-zoning.test.mjs | Verifies zoning transaction contracts |
| tests/civic-square.test.mjs | Checks square park contracts |
| tests/coast-guard.test.mjs | Verifies coast guard invariants |
| tests/courthouse.test.mjs | Verifies courthouse complex invariants |
| tests/combat.test.mjs | Tests arcade combat behavior |
| tests/construction.test.mjs | Checks worksite spatial contracts |
| tests/craft-audio.test.mjs | Tests boat aircraft audio |
| tests/daily-routines.test.mjs | Verifies daily admission rules |
| tests/day-night.test.mjs | Verifies phased lighting timing |
| tests/dealership.test.mjs | Verifies single ownership transactions |
| tests/debug-chunks.test.mjs | Verifies chunk map projection |
| tests/debug-zoom.test.mjs | Verifies bounded zoom fallback |
| tests/debug.test.mjs | Verifies diagnostic cadence sampling |
| tests/deliveries.test.mjs | Verifies delivery lifecycle rules |
| tests/dependencies.test.mjs | Verifies graphics physics dependencies |
| tests/downtown-shops.test.mjs | Checks downtown shop layouts |
| tests/downtown-waterfront.test.mjs | Checks pier support seams |
| tests/downtown.test.mjs | Checks downtown street contracts |
| tests/drive-detail.test.mjs | Checks route draw attribution |
| tests/driving-body.test.mjs | Verifies Rapier driving contacts |
| tests/driving-traction.test.mjs | Compares surface traction behavior |
| tests/driving.test.mjs | Verifies arcade handling behaviors |
| tests/east-island.test.mjs | Checks island expansion geometry |
| tests/editor-catalog.test.mjs | Checks catalog coverage contracts |
| tests/emergency.test.mjs | Verifies emergency callout rules |
| tests/engine-audio.test.mjs | Tests gearbox engine audio |
| tests/external-rapier-wasm.test.mjs | Verifies physics binary extraction |
| tests/farm.test.mjs | Checks farm fences animals |
| tests/fishing.test.mjs | Checks fishing and saves |
| tests/fixed-ambient-scenes.test.mjs | Verifies ambient scene residency |
| tests/fixtures/f141-collider-golden.json | Stores baseline collision hashes |
| tests/fixtures/f126-collider-golden.json | Stores civic collision hashes |
| tests/fixtures/f141-palm-ridge-art.json | Stores ridge geometry hashes |
| tests/fixtures/f141-palm-ridge-collider.json | Stores ridge collision hashes |
| tests/fixtures/f141-reservoir-collider-golden.json | Stores reservoir collision hashes |
| tests/food-display.test.mjs | Verifies supported food placements |
| tests/footsteps.test.mjs | Tests procedural footstep timing |
| tests/foundation-verges.test.mjs | Checks verges and seams |
| tests/fuel.test.mjs | Verifies fuel and recovery |
| tests/golden-palms.test.mjs | Verifies collectible reward persistence |
| tests/ground-view-bounds.test.mjs | Verifies cached footprint parity |
| tests/ground.test.mjs | Checks ground shading parameters |
| tests/helicopter.test.mjs | Verifies arcade helicopter motion |
| tests/honk.test.mjs | Tests blocked traffic honking |
| tests/hospital.test.mjs | Verifies hospital respawn invariants |
| tests/impacts.test.mjs | Tests procedural impact sounds |
| tests/input.test.mjs | Verifies action keyboard ownership |
| tests/interiors.test.mjs | Verifies room identity contracts |
| tests/island-coasts.test.mjs | Checks coast seam interpolation |
| tests/island.test.mjs | Verifies island geometry collision |
| tests/junctions.test.mjs | Verifies junction reservation policy |
| tests/launch-options.test.mjs | Guards startup catalog coverage |
| tests/lifeguard.test.mjs | Checks lifeguard post patrol |
| tests/lighthouse.test.mjs | Checks coastal lighthouse geometry |
| tests/local-save.test.mjs | Verifies durable checkpoint contracts |
| tests/legacy-plants.test.mjs | Verifies retained legacy vegetation |
| tests/map-editor.test.mjs | Verifies custom map contracts |
| tests/map-preparation.test.mjs | Checks worker cache behavior |
| tests/marina-charter.test.mjs | Verifies charter transaction invariants |
| tests/market.test.mjs | Verifies market scheduling purchases |
| tests/material-warmup.test.mjs | Checks automatic preparation lifecycle |
| tests/minimap.test.mjs | Verifies northward map projection |
| tests/motel.test.mjs | Verifies motel safehouse invariants |
| tests/motor-economy.test.mjs | Verifies purchased fuel persistence |
| tests/motorcycle.test.mjs | Verifies motorcycle handling ownership |
| tests/navigation.test.mjs | Verifies dynamic route continuity |
| tests/neighborhood.test.mjs | Verifies neighborhood event rules |
| tests/night-lights.test.mjs | Verifies night lamp logic |
| tests/npc-stress.test.mjs | Guards deterministic crowd placement |
| tests/occlusion-bubble.test.mjs | Checks bubble trigger mask |
| tests/original-models.test.mjs | Validates original exported geometry |
| tests/parking.test.mjs | Verifies clear parking footprints |
| tests/pedestrian-lanes.test.mjs | Verifies lane pedestrian controller |
| tests/performance-trace.test.mjs | Verifies bounded trace recording |
| tests/physics.test.mjs | Verifies physics timing ownership |
| tests/plane.test.mjs | Verifies arcade plane motion |
| tests/player-feedback.test.mjs | Tests player feedback sounds |
| tests/player-health.test.mjs | Verifies player impact health |
| tests/player-knockdown.test.mjs | Verifies player knockdown behavior |
| tests/palm-ridge-catalog.test.mjs | Checks ridge export parity |
| tests/palm-ridge.test.mjs | Verifies Palm Ridge invariants |
| tests/player.test.mjs | Verifies walking collision behavior |
| tests/point-index.test.mjs | Verifies ordered point indexing |
| tests/police.test.mjs | Verifies police response rules |
| tests/portside.test.mjs | Verifies Portside Works invariants |
| tests/prison.test.mjs | Checks gates and geometry |
| tests/profiling.test.mjs | Verifies bounded profiling samples |
| tests/promenade.test.mjs | Checks promenade bands furniture |
| tests/prop-impacts.test.mjs | Verifies prop physics residency |
| tests/props-rendering.test.mjs | Checks shared lamp ownership |
| tests/original-vehicle-characterization.test.mjs | Pins original vehicle behaviour |
| tests/props-policy.test.mjs | Verifies shared prop policy |
| tests/props.test.mjs | Verifies prop metadata contracts |
| tests/public-parking.test.mjs | Checks parking geometry contracts |
| tests/quality.test.mjs | Tests graphics preference persistence |
| tests/quarry.test.mjs | Verifies quarry lake benches |
| tests/reservoir.test.mjs | Verifies reservoir dam invariants |
| tests/rain-cover.test.mjs | Checks projected shelter heights |
| tests/rain-puddles.test.mjs | Checks gutter shader inputs |
| tests/rain-sky.test.mjs | Checks reflected daylight palette |
| tests/real-load.test.mjs | Verifies real load benchmarks |
| tests/render-timing.test.mjs | Verifies scoped render timing |
| tests/resident-detail.test.mjs | Checks resident detail transitions |
| tests/resident-geometry.test.mjs | Checks merged skin fidelity |
| tests/resident-reaction-art.test.mjs | Verifies resident reaction animation |
| tests/resident-reactions.test.mjs | Verifies solid pedestrian reactions |
| tests/residents.test.mjs | Verifies supported pedestrian routes |
| tests/resolution-benchmark.test.mjs | Checks sparse comparison statistics |
| tests/retail.test.mjs | Verifies retail route geometry |
| tests/sample-engine.test.mjs | Verifies sample engine lifecycle |
| tests/scenery.test.mjs | Verifies scenery fallback ownership |
| tests/shadow-plan.test.mjs | Verifies sun shadow planning |
| tests/signal-art.test.mjs | Verifies signal visual ownership |
| tests/signals.test.mjs | Verifies signal admission safety |
| tests/siren.test.mjs | Tests siren distance cutoff |
| tests/skyline.test.mjs | Checks skyline geometry contracts |
| tests/startup.test.mjs | Verifies startup lifecycle behavior |
| tests/streaming-tiles.test.mjs | Verifies streaming tile budget |
| tests/streaming.test.mjs | Verifies streaming collision ownership |
| tests/street-lights.test.mjs | Verifies street light placement |
| tests/surface-finish.test.mjs | Verifies finish sampling seams |
| tests/swimming.test.mjs | Verifies swimming transition safety |
| tests/taxi.test.mjs | Verifies passenger taxi policies |
| tests/teleport.test.mjs | Verifies teleport landing rules |
| tests/tires.test.mjs | Tests tire squeal levels |
| tests/touch-movement.test.mjs | Verifies radial movement input |
| tests/tracks.test.mjs | Verifies ground track geometry |
| tests/traffic-arrows.test.mjs | Verifies directed overlay geometry |
| tests/traffic-lanes.test.mjs | Verifies directed road seams |
| tests/traffic-reactions.test.mjs | Verifies physical traffic reactions |
| tests/traffic-takeover-policy.test.mjs | Verifies shared takeover policy |
| tests/traffic-takeover.test.mjs | Verifies traffic ownership handoff |
| tests/traffic.test.mjs | Verifies local traffic ownership |
| tests/transfer-art.test.mjs | Verifies procedural boarding poses |
| tests/vegetation-rendering.test.mjs | Verifies instanced vegetation ownership |
| tests/vegetation.test.mjs | Verifies deterministic vegetation clearance |
| tests/vehicle-controller.test.mjs | Verifies shared controller parity |
| tests/vehicle-damage-rendering.test.mjs | Verifies damage effect ownership |
| tests/vehicle-damage.test.mjs | Verifies impact damage propulsion |
| tests/vehicle-definitions.test.mjs | Verifies complete definition table |
| tests/vehicle-entry.test.mjs | Verifies safe vehicle exits |
| tests/vehicle-jobs.test.mjs | Verifies vehicle contract rules |
| tests/vehicle-stress.test.mjs | Guards fleet composition spacing |
| tests/vehicle-transfer.test.mjs | Verifies vehicle transfer timing |
| tests/vehicles.test.mjs | Verifies vehicle occupancy lifecycle |
| tests/village.test.mjs | Verifies village cluster invariants |
| tests/wallet.test.mjs | Verifies safe reward transactions |
| tests/water.test.mjs | Checks water shading parameters |
| tests/weather.test.mjs | Verifies shower timing lifecycle |
| tests/wheel-physics.test.mjs | Verifies per-wheel physics behavior |
| tests/wildlife-glb.test.mjs | Checks trimmed wildlife clips |
| tests/wildlife.test.mjs | Checks dry wildlife patrols |
| tests/wind-farm.test.mjs | Verifies wind farm invariants |
| tests/wireframe-view.test.mjs | Checks wireframe pass restore |
| tests/workshop.test.mjs | Verifies garage transaction invariants |
| tests/world.test.mjs | Verifies world identity boundaries |

## Browser tests

| Path | Four-word purpose |
|---|---|
| tests/browser/aircraft.spec.mjs | Verifies main world flight |
| tests/browser/airport.spec.mjs | Exercises airport day night |
| tests/browser/ambient.spec.mjs | Verifies streamed ambient details |
| tests/browser/atmosphere-position.spec.mjs | Checks stationary fog updates |
| tests/browser/atmosphere.spec.mjs | Exercises real island atmosphere |
| tests/browser/audio-settings.spec.mjs | Checks persistent category controls |
| tests/browser/audio.spec.mjs | Checks integrated audio lifecycle |
| tests/browser/bench-sitting.spec.mjs | Exercises bench sitting interactions |
| tests/browser/boating.spec.mjs | Verifies playable boating lifecycle |
| tests/browser/breakdown.spec.mjs | Exercises roadside event lifecycle |
| tests/browser/bus-service.spec.mjs | Exercises real bus stops |
| tests/browser/city-coast.spec.mjs | Exercises shared coastal visuals |
| tests/browser/city-editor-polish.spec.mjs | Exercises editor polish parity |
| tests/browser/city-editor.spec.mjs | Exercises real city editor |
| tests/browser/city-notice.spec.mjs | Verifies stable nonblocking notices |
| tests/browser/city-objects.spec.mjs | Exercises catalog object tools |
| tests/browser/city-original.spec.mjs | Exercises authored world roundtrip |
| tests/browser/city-play.spec.mjs | Exercises traffic play roundtrip |
| tests/browser/f149-review-water.spec.mjs | Exercises shore vehicle recovery |
| tests/browser/f149-vehicles.spec.mjs | Exercises complete vehicle journeys |
| tests/browser/f150-pois.spec.mjs | Exercises functional city services |
| tests/browser/city-road-edit.spec.mjs | Exercises advanced road authoring |
| tests/browser/city-roads.spec.mjs | Exercises actual road tooling |
| tests/browser/city-terrain.spec.mjs | Exercises real terrain editing |
| tests/browser/city-asset-browser.spec.mjs | Exercises visual catalog interactions |
| tests/browser/city-density.spec.mjs | Exercises density district gameplay |
| tests/browser/city-zoning.spec.mjs | Exercises real zoning tools |
| tests/browser/civic-square.spec.mjs | Exercises square park traversal |
| tests/browser/coast-guard.spec.mjs | Exercises coast guard trespass |
| tests/browser/courthouse.spec.mjs | Exercises courthouse complex visit |
| tests/browser/combat.spec.mjs | Verifies integrated pointer combat |
| tests/browser/construction.spec.mjs | Exercises both worksite entrances |
| tests/browser/cpu-hotpaths.spec.mjs | Exercises combined CPU optimization |
| tests/browser/daily-routines.spec.mjs | Plays original island routines |
| tests/browser/day-night.spec.mjs | Verifies rendered phase transitions |
| tests/browser/dealership.spec.mjs | Exercises dealer purchase retrieval |
| tests/browser/debug-chunks.spec.mjs | Verifies read-only chunk controls |
| tests/browser/debug-zoom.spec.mjs | Verifies playable zoom calibration |
| tests/browser/debug.spec.mjs | Verifies gameplay diagnostic controls |
| tests/browser/delivery.spec.mjs | Plays through supermarket delivery |
| tests/browser/downtown-shops.spec.mjs | Exercises downtown shop transitions |
| tests/browser/downtown-waterfront.spec.mjs | Exercises waterfront walking route |
| tests/browser/downtown.spec.mjs | Exercises downtown street traversal |
| tests/browser/driving-camera.spec.mjs | Verifies driving camera transitions |
| tests/browser/driving.spec.mjs | Verifies in-game driving ownership |
| tests/browser/east-island.spec.mjs | Exercises east island traversal |
| tests/browser/emergency.spec.mjs | Plays ambulance shift start |
| tests/browser/f147-multitab.spec.mjs | Verifies cross-tab save safety |
| tests/browser/f147-play-menu.spec.mjs | Verifies saved-map play menu |
| tests/browser/farm.spec.mjs | Exercises farm gate entry |
| tests/browser/fishing.spec.mjs | Exercises original island fishing |
| tests/browser/fixed-ambient-scenes.spec.mjs | Exercises fixed island scenes |
| tests/browser/foundation-verges.spec.mjs | Compares batched building verges |
| tests/browser/fuel.spec.mjs | Exercises actual pump service |
| tests/browser/ground.spec.mjs | Exercises ground quality tiers |
| tests/browser/health.spec.mjs | Verifies rendered health lifecycle |
| tests/browser/hospital.spec.mjs | Exercises treatment, death respawn |
| tests/browser/infill.spec.mjs | Verifies island infill rendering |
| tests/browser/interiors.spec.mjs | Exercises real building doors |
| tests/browser/junctions.spec.mjs | Verifies real queued turns |
| tests/browser/launch-menu.spec.mjs | Checks diagnostic launcher flows |
| tests/browser/lifeguard.spec.mjs | Exercises lifeguard beach inspection |
| tests/browser/lighthouse.spec.mjs | Exercises lighthouse night visit |
| tests/browser/lighting.spec.mjs | Verifies sun shadow rendering |
| tests/browser/local-save.spec.mjs | Exercises resume and reset |
| tests/browser/main.spec.mjs | Verifies main scene behavior |
| tests/browser/manual-quality.spec.mjs | Checks fixed graphics presets |
| tests/browser/map-editor.spec.mjs | Exercises legacy city migration |
| tests/browser/map-preparation.spec.mjs | Exercises splash and reuse |
| tests/browser/marina-charter.spec.mjs | Exercises real charter trips |
| tests/browser/material-preparation.spec.mjs | Verifies streamed material preparation |
| tests/browser/materials.spec.mjs | Compares rendered material finishes |
| tests/browser/minimap.spec.mjs | Verifies minimap and orbit |
| tests/browser/motel.spec.mjs | Exercises motel purchase, suite |
| tests/browser/motorcycle.spec.mjs | Verifies playable motorcycle lifecycle |
| tests/browser/navigation.spec.mjs | Exercises live junction choices |
| tests/browser/neighborhood.spec.mjs | Exercises live neighborhood events |
| tests/browser/occlusion-bubble.spec.mjs | Exercises bubble shadow rendering |
| tests/browser/ocean-comparison.spec.mjs | Checks coast traces reflections |
| tests/browser/parking.spec.mjs | Verifies parked vehicle residency |
| tests/browser/performance-trace.spec.mjs | Verifies live performance recording |
| tests/browser/palm-ridge.spec.mjs | Exercises Palm Ridge summit |
| tests/browser/playtest-player.spec.mjs | Verifies player playtest improvements |
| tests/browser/playtest-vehicles.spec.mjs | Verifies vehicle playtest fixes |
| tests/browser/police.spec.mjs | Plays through wanted consequences |
| tests/browser/portside.spec.mjs | Exercises Portside Works start |
| tests/browser/prison.spec.mjs | Traverses streamed prison yard |
| tests/browser/profiling.spec.mjs | Verifies browser benchmark exports |
| tests/browser/promenade.spec.mjs | Exercises harbor promenade visit |
| tests/browser/prop-impacts.spec.mjs | Verifies roadside prop lifecycle |
| tests/browser/props.spec.mjs | Verifies runtime registry initialization |
| tests/browser/public-base.spec.mjs | Checks hosted asset requests |
| tests/browser/public-parking.spec.mjs | Exercises both parking levels |
| tests/browser/quality-settings.mjs | Drives pause graphics controls |
| tests/browser/quarry.spec.mjs | Exercises quarry conveyor start |
| tests/browser/reservoir.spec.mjs | Exercises reservoir dam crest |
| tests/browser/rain-comparison.spec.mjs | Checks combined rain export |
| tests/browser/rain-reflections.spec.mjs | Checks reflection weather transitions |
| tests/browser/resident-reactions.spec.mjs | Tests pedestrian contact gameplay |
| tests/browser/residents.spec.mjs | Verifies animated resident lifecycle |
| tests/browser/retail.spec.mjs | Exercises live shop routines |
| tests/browser/sample-engine.spec.mjs | Checks integrated sample playback |
| tests/browser/scenery-batches.spec.mjs | Compares matched scenery rendering |
| tests/browser/signals.spec.mjs | Verifies playable signal behavior |
| tests/browser/skyline.spec.mjs | Exercises walkable downtown arcades |
| tests/browser/streaming-driving.spec.mjs | Checks driving streaming progress |
| tests/browser/street-reactions.spec.mjs | Exercises sidewalk street reactions |
| tests/browser/swimming.spec.mjs | Verifies playable swimming lifecycle |
| tests/browser/taxi.spec.mjs | Verifies mapped taxi rides |
| tests/browser/teleport.spec.mjs | Exercises map click teleport |
| tests/browser/touch.spec.mjs | Plays touch island interactions |
| tests/browser/tracks.spec.mjs | Verifies walking footprint emission |
| tests/browser/traffic-arrows.spec.mjs | Verifies traffic overlay lifecycle |
| tests/browser/traffic-reactions.spec.mjs | Exercises real blocked traffic |
| tests/browser/traffic-takeover.spec.mjs | Verifies playable vehicle takeover |
| tests/browser/traffic.spec.mjs | Verifies streamed playable traffic |
| tests/browser/vehicle-damage.spec.mjs | Verifies island crash damage |
| tests/browser/vehicle-entry.spec.mjs | Verifies in-game seat transitions |
| tests/browser/vehicle-jobs.spec.mjs | Plays two vehicle contracts |
| tests/browser/village.spec.mjs | Exercises village plaza loop |
| tests/browser/water.spec.mjs | Exercises both island coasts |
| tests/browser/weather.spec.mjs | Exercises real outdoor showers |
| tests/browser/wildlife.spec.mjs | Verifies animated shoreline wildlife |
| tests/browser/wind-farm.spec.mjs | Exercises wind farm start |

## Build and benchmark tooling

| Path | Four-word purpose |
|---|---|
| scripts/benchmark-city-dressing.mjs | Measures local dressing planning |
| scripts/benchmark-city-zoning.mjs | Measures bounded zoning planning |
| scripts/benchmark-cpu-hotpaths.mjs | Benchmarks recurring CPU paths |
| scripts/benchmark-ground-queries.mjs | Benchmarks wheel ground queries |
| scripts/check-assets.mjs | Checks asset redistribution evidence |
| scripts/external-rapier-wasm.mjs | Externalizes verified physics binary |
| scripts/run-node-tests.mjs | Runs sharded Node tests |

## Model authoring tooling

| Path | Four-word purpose |
|---|---|
| scripts/models/capture-review.mjs | Captures model review images |
| scripts/models/check-thumbnails.mjs | Validates derived thumbnail inventory |
| scripts/models/generate-thumbnails.mjs | Generates source thumbnail sheets |
| scripts/models/thumbnail-render.html | Renders offline catalog previews |
| scripts/models/export-original-models.mjs | Exports original binary models |
| scripts/models/export-zoning-buildings.mjs | Exports native zoning buildings |
| scripts/models/export-prefab-samples.mjs | Reproduces approved asset outputs |
| scripts/models/measure-catalog-models.mjs | Measures reviewed model geometry |
| scripts/models/original-models.mjs | Authors original model geometry |
| scripts/models/review.html | Previews generated exported models |

## Catalogs and asset evidence

| Path | Four-word purpose |
|---|---|
| asset-licenses/2026-12-09-model-intake.md | Records added model evidence |
| asset-licenses/2026-12-10-codex-models.md | Records original model provenance |
| asset-licenses/2026-12-10-freesound-audio.md | Records audio license evidence |
| asset-licenses/2026-12-15-engine-permission.md | Records supplied engine permission |
| asset-licenses/2026-12-15-wildlife-animation-trim.md | Records modified wildlife approvals |
| asset-licenses/2026-12-20-coastal-sky.md | Records owner panorama permission |
| asset-licenses/2026-12-27-editor-prefabs.md | Records prefab distribution approvals |
| asset-licenses/2026-12-31-civic-prefabs.md | Records civic export provenance |
| asset-licenses/2026-12-31-palm-ridge.md | Records ridge export provenance |
| asset-licenses/2026-12-31-reservoir-prefabs.md | Records reservoir export provenance |
| asset-licenses/README.md | Records asset licensing evidence |
| asset-licenses/previews/codex-models.jpg | Shows reviewed original exports |
| public/audio/ENGINE_PERMISSION.txt | Ships supplied permission statement |
| public/audio/manifest.json | Indexes reviewed audio metadata |
| public/models/ATTRIBUTION.txt | Credits all redistributed models |
| public/models/manifest.json | Inventories reviewed model metadata |
| public/models/vehicles/air/.gitkeep | Preserves aircraft asset directory |

## Supplied engine reference

| Path | Four-word purpose |
|---|---|
| rally-engine-integration/INTEGRATION.md | Documents supplied integration limitations |
| rally-engine-integration/README.md | Explains supplied reference demo |
| rally-engine-integration/integration/engine-audio.ts | Provides unintegrated sample engine |

Supplied engine reference is retained unchanged; F095 ships only the reviewed files via the audio manifest under D-128.
| tests/city-pois.test.mjs | Tests generated functional sites |
| tests/fixtures/f150-city.mjs | Builds deterministic service fixtures |
