# Game design — v0.2

## Vision

- GTA V/VI-inspired free-roam crime sandbox, distant top-down camera, fully 3D geometry.
- Core: explore, drive, destroy, interactive city; no story required.
- Small optional missions, repeatable, money rewards (e.g. take vehicle, deliver destination).
- Story: final limited layer, never fun prerequisite.

## World and presentation

- Florida setting: colorful buildings, water, beaches, boats, alligators, tropical vegetation, landmarks.
- Streets/buildings stable + recognizable across sessions.
- Hybrid generation: designed roads/landmarks; deterministic fixed-seed houses/gardens/vegetation/decoration + placement rules.
- Procedural bushes/trees/details reduce stored world data.
- Primarily Polyfork models, verified licensing; distant camera = simpler geometry OK.
- Materials/textures/lighting improve later, no architecture replacement.
- Three.js graphics within measured performance budgets.

## Movement, vehicles and landscape

- Walk, swim, cars, motorcycles, boats, aircraft, taxi travel.
- Accessible arcade handling: car weight/inertia, dirt less grip, visible damage, no complex deformation.
- Watercraft coast + drift. Clear supported exits > animation.
- Strong impacts knock props; distant ordinary actors unload/reset on regeneration.
- Pedestrian phone/bench = candidate behaviors; first wildlife crab + crocodile, no distinct alligator yet.
- First island dense/recognizable: boulevard, local streets, two bridges, marina, small shops, homes; original targets ~800 m, ≥20 homes, several shops; width/count suggestions not fixed.
- Second island: extends east/northeast bridge, not opposite; ~original length, ~2× wide; rural + prison arrival, downtown far end; dense New York-inspired grid, Florida skyline/coast (D-134); build/populate before story/release (D-131).
- Lighting: four phases, 8 minutes; warm low sun dawn/dusk, readable cool night.
- Brief tropical showers, asphalt temporarily slippery; no flooding/puddle simulation first pass (puddles later D-139).

## Free roam, progress and creation

- Free roam never requires job/story.
- Optional jobs pay cash; workshop repairs/paints/stores one car.
- Local saves: durable progress + stored car; new unlocks need explicit save-schema decisions.
- Interiors: isolated world contexts.
- First map editor + bounded custom sandbox leave original map/save untouched (D-117).

## Platform

- Single-player Firefox + Chrome, automatic WebGL 2 fallback; no hosted server required.
- Safari + remaining touch controls open.
- 60 FPS target, stable 30 acceptable; Pixel 10a + modern hardware acceptance target, old integrated-GPU laptop best effort (D-118).
- See [requirements](REQUIREMENTS.md), [credits](../README.md#credits-and-project-docs).

## First wanted response (F054)

- First report points cruiser to incident, not hidden player.
- Responder forward FOV: faint obstacle-clipped ground cones, island camera.
- HUD distinguishes dispatch / incoming cruiser / sighting / search.
- Blue ring both maps: most recent sighting, else reported area.
- Searching stars pulse unless reduced motion.
- Wanted cleared: officer returns, cruiser departs road clear.
- Pursuit: close officer holds position until player farther; bounded arcade damage only player visible + ≥2 stars.
- Officer knockable by vehicle contact.
- Search sweeps vary direction/speed/pause. Arrest out of scope (respawn place planned F126).
