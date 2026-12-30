# F132 editor asset inventory

- R002, R020, R065, R079, R084; D-175/D-176/D-177/D-198.
- 109 existing approved model IDs, 100 owner-approved original procedural GLBs, 12 original F143 zoning models; 221 direct catalog entries.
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

## F141 runtime disposition (D-179)

- **72 exterior catalog IDs, 126 authored placements**: airport, civic, coast guard, construction, two downtown shops, waterfront, farm, hospital, lighthouse, motel, Portside, prison, quarry, seven skyline shells, village and wind substation. Exact source-face replacement at metre positions in `src/world/catalog-placement-data.json`. Decode only intersecting reviewed GLBs as CPU triangles, feed existing clipped tile streams with reconstructed material/finish and upper cutaway labels; retain original solid footprints/physics and night/rain-cover paths. Warehouse roof/finish metadata retained explicitly. Original fixed-art emitter bodies removed; only retained variable site art emitted. No second fallback copy.
- **14 fixture IDs**: seven suite furniture groups, supermarket shelf, workshop (roof cutaway preserved), dealership showroom (opacity slots retained), charter counter, roadside stand, food truck counter, café patio. Authored boxes retain collision/placement ownership; render only GLB groups, not duplicate visual boxes. Per-group pivot from source bounds.
- **8 renderer IDs**: wind turbine tower (four static GLB subparts; shaft height and hub offsets remain per-site, rotor/beacons dynamic), four market prefabs (fruit/fish stalls, counters, board, deterministic palette; variable bunting remains procedural), three beach umbrella colors (radius affects canopy only). Approved bytes unchanged.
- **6 explicit non-direct dispositions:** `procedural-house`, `procedural-shop`, `procedural-fuel-station`, `procedural-supermarket`, `procedural-marina-office` — authored dimensions, facade styles, canopy/door/roof/window layout and finishes vary; samples must not be blindly stretched. Keep parametric source+collision until a separately approved exact-variant migration. `procedural-warehouse-bollard` is already part of the warehouse shell GLB (no second visible copy); separately placeable in the city editor. The first matching prison block, two matching civic planters and first Portside barrel use GLB; dissimilar dimensions or material/arrangement variants of these, other containers/crates/pallets/dumpsters remain parameterized. Terrain, roads, fences, rail/shore/site layout, dynamic mechanical components, collision and behavior remain code per D-178.
- Static GLB bytes now canonical for 81 reviewed IDs (72 exterior, 8 renderer, embedded bollard); exporter verifies/copies those bytes and still reproducibly emits the 19 remaining placement/parametric recipes. Fixture box recipes are placement/collision input, not a second render path. Catalog rejects missing canonical models rather than advertising unavailable source recipes. No new dependencies/credits/assets.
- Verification: 55 affected streaming cells exactly match prior collider and vehicle-barrier hashes; 137,202 → 137,214 visual triangles, minor GLB Float32 seam rounding. Owner real-device day/night/rain and frame-tail acceptance open; do not mark F141 complete before it. Owner separately assigned F133–F140 before this acceptance; it remains open.

## Regeneration and release review

- `node --experimental-strip-types scripts/models/measure-catalog-models.mjs --check`
- `node --experimental-strip-types scripts/models/export-prefab-samples.mjs /tmp/openvice-f132-review`
- Append `--check` to verify metadata and byte-identical GLBs. Pinned Three.js r188. Round-trip positions, colors and normals; source-specific terrain finish shader and actors remain outside GLB.
- D-177 owner approval covers all 100 exact GLBs. [Approval evidence and hashes](../asset-licenses/2026-12-27-editor-prefabs.md). Shipping manifest and attribution include all 209 files.
- Build validates each new GLB against its byte count, SHA-256, evidence row and exact shipping credit.
- F134/F137 preview and placement implemented; native editor acceptance open. F141 canonical main-world GLB paths implemented; owner visual/native acceptance open.

## F143 density art (D-198)

- Residential: Coral Apartments, Palm Terraces, Bayfront Residences and Oceanview Tower; existing detached homes low. Commercial: Palm Plaza and Sunline Galleria; existing small shops low. Industrial: Service Workshop, Assembly Plant, Logistics Terminal. Office: Palm Court, Professional Center, Mariner Exchange. All are native-size original GLBs, explicit zoning tier, +Z frontage, measured dimensions and footprint. No scale-stretched buildings or external assets.
- Twelve additional models, 899140 binary bytes; one vertex-coloured primitive each. Review and exact SHA-256/credit list in [F143 asset evidence](../asset-licenses/2026-12-30-zoning-buildings.md). Export check: `node scripts/models/export-zoning-buildings.mjs`; remeasure using existing catalog measurement. Native owner visual acceptance remains open.
