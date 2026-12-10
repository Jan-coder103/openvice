# Original Codex model collection

Eleven models created by Codex for OpenVice on 2026-12-10 using original Three.js geometry. The owner changed the requested model license from MIT to **CC BY 4.0** during creation. Generator and viewer code remain covered by the repository MIT license. No Polyfork mesh, texture, trademark or manufacturer badge is embedded in these new models. The supercar uses general mid-engine sports-car proportions rather than reproducing a branded vehicle.

The 96 existing Polyfork models remain unchanged. The new catalog total is 107. The intake was catalog-only: it included no placement, physics, vehicle handling, animation or gameplay integration. F043 subsequently integrates the sport bike under D-086 without changing its GLB bytes or license; the other ten models remain catalog-only. Vehicles have static, merged meshes, with no separate steering, wheel or suspension rig.

Credit: **[model name] created by Codex for OpenVice, CC BY 4.0**. License: https://creativecommons.org/licenses/by/4.0/ . Individual credits and hash-bound D-085 approvals are in the manifest and shipping attribution. Embedded extras identify Codex, CC-BY-4.0, meters, +Y up and -Z front (for vehicles/buildings).

## Model dimensions

Dimensions are X width × Y height × Z depth, in meters; buildings include exterior steps and canopy/flag extensions. Origins are centered horizontally with ground at Y=0, except the floating jet ski whose hull bottom is Y=0.08.

| Stable ID | Dimensions (m) |
|---|---|
| codex-sport-motorbike | 0.97 × 1.38 × 2.10 |
| codex-compact-sedan | 2.12 × 1.48 × 4.34 |
| codex-sports-coupe | 2.25 × 1.29 × 4.59 |
| codex-supercar | 2.38 × 1.16 × 4.74 |
| codex-motor-scooter | 0.97 × 1.38 × 1.94 |
| codex-jet-ski | 1.18 × 0.97 × 2.96 |
| codex-police-station | 16.40 × 8.00 × 14.40 |
| codex-big-mall | 40.40 × 10.15 × 28.40 |
| codex-supermarket | 22.40 × 5.94 × 17.40 |
| codex-stilt-beach-house | 11.17 × 7.50 × 14.59 |
| codex-mangrove-tree | 3.96 × 4.64 × 3.99 |

## Reproduction and review

Run `node scripts/models/export-original-models.mjs` after `npm ci` to regenerate the GLBs. Changing bytes requires updating manifest sizes, hashes and approvals. Geometry is merged by color for a small number of draw calls; all materials use roughness 0.85 and metalness 0, matching the existing palette-based models.

Run `npm run dev`, then open `/scripts/models/review.html?id=sport-motorbike&export` (substitute another model name). Orbit with the mouse. Omit `export` to inspect generated geometry; `revision=1`, `2`, or `3` shows the design stages. `back` selects the reverse starting camera. `reference=/models/...glb` loads an existing comparison asset. `node scripts/models/capture-review.mjs` captures the final exports and references with locally installed Chrome while the dev server runs.

Visual review compared the minivan (about 5 m long), ranch house (12 × 8 m footprint), fishing boat and palm with the new collection. Three design passes added mirrors and equipment details, refined the sport bike's fairing/tank/tail, differentiated building signs and added supercar intakes. Final exports were reloaded through GLTFLoader in the review viewer.

![Reviewed final GLB exports](previews/codex-models.jpg)
