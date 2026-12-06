# Game design — v0.2

## Vision
A GTA V/VI-inspired free-roaming crime sandbox viewed from a distant top-down camera, with fully 3D geometry. The primary activity is exploring, driving, causing destruction and enjoying an interactive city without needing to follow a story. A small optional mission system provides repeatable activities and money rewards, such as taking a vehicle and delivering it to a destination. Story is a final, limited layer, not a prerequisite for fun.

## World and presentation
A recognizable Florida-inspired setting: colorful buildings, water, beaches, boats, alligators, tropical vegetation and diverse landmarks. The streets and buildings must be stable and recognizable across sessions. Hand-authored geometry or deterministic generation using a fixed seed are acceptable; generation method is not yet chosen. Bushes, trees and other nonessential details can be generated procedurally to reduce stored world data. Use primarily Polyfork models subject to verified licensing; distant camera allows simpler geometry. Improve materials, textures and lighting later without replacing the whole game architecture. Use suitable Three.js graphics capabilities within measured performance budgets.

## Movement and simulation
Support walking, swimming, cars, motorcycles, boats, helicopters, planes and taxi travel as a passenger. Initially implement basic controls, then traffic with its own behavior, then pedestrians walking, standing with phones, jogging and sitting on benches. Later add vehicle entry animations, NPC reactions and random events. Environmental interaction is an early feature. Alligators are a desired environmental feature; behavior remains undecided.

## Gameplay loop (proposed)
Explore -> find an optional activity or vehicle -> drive, interact or cause mayhem -> receive consequences or rewards -> return to free exploration. Repeatable delivery missions should be data-driven so new variations can be added without editing the mission engine. Money uses, police/wanted mechanics, combat details and save persistence remain open. No economy or missions in the initial sandbox.

## Platform
Desktop browser first. Mobile support is a future milestone; use input abstractions and scalable quality from the start. Single-player only; no multiplayer or required server. Public GitHub project with extensibility for contributors; exact license and asset distribution terms remain open. No promise of compatibility with specific hardware until measured.

## Initial playable island
A long main road with one parallel side road on each side and connecting streets; bridges at both ends, houses, supermarket, gas station and a mini-marina. Colorful tropical buildings, palm trees, water and beaches. Fixed warm low-angle morning/evening light; day/night later. Buildings initially exterior only. Walking uses fixed north-up camera and screen-aligned WASD; car camera turns smoothly with vehicle heading. Small bottom-left minimap mirrors the orientation policy. No other gameplay HUD initially, no audio, missions, weapons, police or money. Boats join cars early; swimming is deferred, so safe dock access is needed (proposed).

## Vehicle feel and interactions
Cars should feel weighty, with inertia, loss of rear grip and understeer at excessive cornering speed; dirt offers less grip than asphalt. Boats coast and drift, with water resistance and propulsion distinct from cars. Initially only vacant vehicles can be entered. Later NPC occupants can be removed. Damage shows visual wear/smoke and reduces acceleration until the vehicle cannot drive; complex body deformation is not required. Parked cars appear locally, followed later by locally simulated traffic.

## Living sandbox before missions
Knockable streetlights, fences and bins are early configurable physics props. Small trash and other ambient details appear near the player and are aggressively unloaded outside relevant range. Ordinary damaged props reset when regenerated. Pedestrian behaviors remain to be decided; preserve walking, phone idle, jogging and benches as candidate features. Finish a rich free-roam sandbox before adding repeatable theft/delivery missions, money and limited story. Interiors follow missions and may unload exterior world. Sound is added later once the owner obtains suitable files.
