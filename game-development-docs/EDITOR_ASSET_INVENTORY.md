# F132 editor asset inventory

- R002, R020, R065, R079; D-175/D-176/D-177.
- 109 existing approved model IDs, 100 owner-approved original procedural GLBs, 209 direct catalog entries.
- Hash-bound measurements, native metre geometry, local pivot and footprint, source-preview references, named material slots and source animation clips.
- Explicit ground/waterline support, surface and material filters, slope limits, roles, collision source, frontage access and applicable zoning/density. Generated facade dimensions/style count retained.
- Source mesh collision for structural GLBs, authored boxes for fixture sets, engine profiles for supported spawns. Decorative items and actor markers use explicit collision policy. Mesh profiles require static collision. Default grade/material values are editor policy.
- Single-source LOD for these catalog entries; runtime resident LOD and tile cutaway systems retain ownership. Finish and cutaway slot tags available to renderer consumer.

| Procedural source family | Catalog coverage and retained generators |
|---|---|
| `building-art` | House, shop, fuel station, supermarket, marina office; variable footprint/style retained. |
| `portside` | Warehouse shell, bollard, sign, factory, tank farm, container, boxcar, tank wagon, crate, pallet, barrel, cable drum, dumpster, cone. Compound yard layout, fences, rail runs and markings remain source-authored. |
| `downtown-shops`, `skyline`, `civic-square` | Diner, record shop, seven skyline buildings, fountain, pergola, planter, bollard. Terrain/forecourts, planted layouts and procedural finishes stay generated. |
| `airport`, `coast-guard`, `prison` | Hangars, towers, terminal, office, rescue ship, floodlight, windsock, prison block and gatehouse. Runway, gangway, pier, perimeter fencing and courts remain dependent on site dimensions. |
| `construction`, `farm`, `quarry`, `wind-farm` | Crane, frame, cabin, storage shed, barn, coop, trough, bale, quarry crusher/office/loader/sign, switch shed, transformer, wind sign, turbine tower. Rotors, conveyor, terrain, ledges and supports retain runtime or site ownership. |
| `village`, `lighthouse`, `hospital`, `motel` | Chapel, water tower, notice board, bench, flag, pavilion, lamp, sign, lighthouse, hospital main/entrance/annex/sign, motel main/reception/garage/pool/sign. Local vegetation, approaches and services remain source-authored. |
| `market-art`, `retail-fixtures`, `beach-fixtures`, `food-display` | Fruit stall, fish stall, market counter and notice board, roadside stand, truck counter, café patio, beach umbrella variants. Food items use their existing registry IDs. Market schedule and cast, beach pocket layout and surface markings stay generated. |
| `fuel-station`, `dealership`, `workshop`, `charter-pier`, `lifeguard`, `bus-stops` | Fuel shell, showroom, workshop, charter counter. Lifeguard tower and bus shelter use reviewed registry IDs. Service state, walkways and berth geometry stay runtime or site-authored. |
| `island-interiors`, `room-boxes`, `procedural-interiors` | Display shelf and seven suite furniture groups. Room bounds, shell, doors, attached trims and layouts remain generated; furnishings in specialized room sets retain original layout ownership. |
| `island`, `east-island`, `district`, `downtown`, `promenade`, `downtown-waterfront`, `public-parking` | Waterfront shelter/light cataloged. Shoreline, terrain, roads, bridge and deck support, parking ramps, sidewalk cuts, perimeter rails and paving depend on the site or authored geometry profile. |
| `scenery`, `vegetation`, `ambient`, `props`, `street-lights`, `foundation-verges` | Existing GLB placements resolve through model IDs. Repeated fences, planted regions, fitted trunks and cosmetic patches retain placement/generation data. |
| Rendering effects and runtime actors | Dynamic rotor/lighting/smoke effects, rigs, actor events, ground, water, sky, shadows and weather stay with owning systems. |

## Regeneration and release review

- `node --experimental-strip-types scripts/models/measure-catalog-models.mjs --check`
- `node --experimental-strip-types scripts/models/export-prefab-samples.mjs /tmp/openvice-f132-review`
- Append `--check` to verify metadata and byte-identical GLBs. Pinned Three.js r188. Round-trip positions, colors and normals; source-specific terrain finish shader and actors remain outside GLB.
- D-177 owner approval covers all 100 exact GLBs. [Approval evidence and hashes](../asset-licenses/2026-12-27-editor-prefabs.md). Shipping manifest and attribution include all 209 files.
- Build validates each new GLB against its byte count, SHA-256, evidence row and exact shipping credit.
- GLB previews, placement consumer and finish/LOD/collision appearance in actual city editor depend on F134/F137. Main-world paths remain on source art.
