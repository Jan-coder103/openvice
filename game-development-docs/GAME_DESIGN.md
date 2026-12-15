# Game design — v0.2

## Vision
A GTA V/VI-inspired free-roaming crime sandbox viewed from a distant top-down camera, with fully 3D geometry. The primary activity is exploring, driving, causing destruction and enjoying an interactive city without needing to follow a story. A small optional mission system provides repeatable activities and money rewards, such as taking a vehicle and delivering it to a destination. Story is a final, limited layer, not a prerequisite for fun.

## World and presentation
A recognizable Florida-inspired setting: colorful buildings, water, beaches, boats, alligators, tropical vegetation and diverse landmarks. The streets and buildings must be stable and recognizable across sessions. Use hybrid generation: deliberately design roads and major landmarks, and deterministically generate residential houses, gardens, vegetation and smaller decoration with a fixed seed and placement rules. Bushes, trees and other nonessential details can be generated procedurally to reduce stored world data. Use primarily Polyfork models subject to verified licensing; distant camera allows simpler geometry. Improve materials, textures and lighting later without replacing the whole game architecture. Use suitable Three.js graphics capabilities within measured performance budgets.

## Movement, vehicles and landscape

Support walking, swimming, cars, motorcycles, boats, aircraft and taxi travel. Aim for accessible arcade handling: car weight and inertia, less grip on dirt, and visible damage without complex deformation. Watercraft coast and drift. Clear supported exits matter more than animation. Strong impacts can knock over props; unload distant ordinary actors and reset them when regenerated. Pedestrian phone and bench activity are still candidate behaviors; the first wildlife pass uses a crab and crocodile, not a distinct alligator.

Keep the first island dense and recognizable: a boulevard, local streets, two bridges, marina, small shops and homes. The original targets were roughly 800 m long, at least 20 homes and several shops; width and count suggestions were not fixed requirements. The planned second island extends the existing east/northeast bridge, not the opposite bridge. It is roughly as long as the original and about twice as wide. The arrival leads into a rural stretch with a prison; downtown sits at the far end, farthest from the original island. Its dense New York-inspired street grid frames a Florida skyline and coast (D-134). Build and populate this expansion before story and release (D-131). The four-phase lighting cycle lasts eight minutes, with a warm low sun at dawn/dusk and a readable cool night. Brief tropical showers leave asphalt temporarily slippery; no flooding or puddle simulation in the first pass.

## Free roam, progress and creation

Free roam never requires accepting a job or starting the future limited story. Optional jobs award cash; the workshop repairs, paints and stores one car. Local saves keep durable progress and the stored car; new unlocks need explicit save-schema decisions. Interiors use isolated world contexts. The first map editor and its bounded custom sandbox keep the original map and save untouched (D-117).

## Platform

Single-player Firefox and Chrome with automatic WebGL 2 fallback; a hosted server is not required. Safari and the remaining touch controls are open. Target 60 FPS with stable 30 FPS acceptable. The owner's Pixel 10a and modern hardware are the acceptance target; the old integrated-GPU laptop is best effort (D-118). See [requirements](REQUIREMENTS.md) and [credits](../README.md#credits-and-project-docs).

## First wanted response (F054)

The first report points the cruiser to the incident, not to the hidden player. Each responder’s forward field of view is presented from the island camera as faint, obstacle-clipped ground cones. The HUD distinguishes dispatch, an incoming cruiser, a sighting and a search. The blue ring on both maps marks the most recent sighting, or the reported area if no sighting has happened. Searching stars pulse unless reduced motion is enabled. After the wanted level clears, the officer returns and the cruiser departs when the road is clear. During pursuit a close officer holds position until the player moves farther away, and deals bounded arcade damage only while the player is visible and has at least two stars. An officer can be knocked down by vehicle contact. Search sweeps vary direction, speed and pause duration. Arrest is out of scope.
