# Game design — v0.2

## Vision

- Original GTA V/VI-inspired free-roam crime sandbox, distant top-down camera, fully 3D geometry.
- Core: explore, drive, destroy, interactive city; no story required.
- Small optional missions, repeatable, money rewards (e.g. take vehicle, deliver destination).
- Story: final limited layer, never fun prerequisite.

## World and presentation

- Florida setting: colorful buildings, water, beaches, boats, alligators, tropical vegetation, landmarks.
- Streets/buildings stable + recognizable across sessions.
- Hybrid generation: designed roads/landmarks; deterministic fixed-seed houses/gardens/vegetation/decoration + placement rules.
- Designed layout plus authored and seeded placement; catalog GLBs for fixed models, parameterized terrain, roads and variable lots.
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
- Brief tropical showers, temporarily slippery asphalt, visual puddles/runoff and optional wet High WebGPU SSR, no physical floods.

## Free roam, progress and creation

- Free roam never requires job/story.
- Optional jobs pay cash; workshop repairs/paints/stores one car.
- Local saves: durable progress + stored car; new unlocks need explicit save-schema decisions.
- Interiors: isolated world contexts.
- City Editor 2.0: real 3D creative city building without demand/budget, categorized tools, terrain/roads/zones/assets, optional cars/no editor walkers; play and return. Named cities and independent original-world copies; v1 retained and original game/save untouched (D-175–D-187). See [editor contract](MAP_EDITOR_V2.md).

## Platform

- Single-player Firefox + Chrome, automatic WebGL 2 fallback; no hosted server required.
- Desktop/laptop editing first; Pixel play target, mobile boat/flight controls and Safari/iOS open.
- 60 FPS target, stable 30 acceptable; Pixel 10a + modern hardware acceptance target, old integrated-GPU laptop best effort (D-118).
- See [requirements](REQUIREMENTS.md), [credits](../README.md#credits-and-project-docs).

## First wanted response (F054)

- First report points cruiser to incident, not hidden player. 1 star: player-driven knockdown, aircraft theft, witnessed nearby car theft or repeated wild firing; shooting an NPC raises 2 stars. Restricted coast guard trespass also 1 star. Minimum levels, not additive. See D-084/D-173.
- Responder forward FOV: faint obstacle-clipped ground cones, island camera.
- HUD distinguishes dispatch / incoming cruiser / sighting / search.
- Blue ring both maps: most recent sighting, else reported area. First report anchors dispatch; cruiser appears offscreen on a clear lane after ≥20 simulated seconds. Missed dispatch decays ≤28 s after eligibility without extension.
- Searching stars pulse unless reduced motion; lose contact and search last-seen until stars fade (30 s each); re-acquisition resets decay.
- Wanted cleared: officer returns, cruiser departs road clear.
- Pursuit: close officer holds position until player farther; bounded arcade damage only player visible + ≥2 stars.
- Officer knockable by vehicle contact.
- Search sweeps vary direction/speed/pause. Arrest out of scope (respawn place planned F126).
