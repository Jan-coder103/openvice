# Model intake review — 2026-12-09

## Decision

D-072 records the owner's request to sort the contents of `new 3d models/` into the existing public model catalog. Of 41 supplied GLBs, 38 unique models were registered and moved byte-for-byte. Two files exactly match models already in `public/models/` (`mahute-shrub-8df9e6.glb` and `tropical-fern-bush-c70147.glb`); the two `lifting-barrier-arm-64a343` files are identical to each other, so the canonical filename was moved and its `(1)` copy was left. These three duplicate files remain in the owner's folder.

The provider's [current licensing page](https://polyfork.dev/licensing), checked on 2026-12-09, states that free low-poly mesh files including GLB are available under CC BY 4.0 with attribution. CC BY 4.0 is selected for this intake. The standard attribution line and license URL are in `public/models/ATTRIBUTION.txt`; file-specific sources, sizes, hashes, categories and approval hashes are in `public/models/manifest.json`.

Twenty-two new unique files contain embedded Polyfork source, copyright and CC BY 4.0 metadata. Sixteen do not. For those sixteen, the file slug resolves to the corresponding provider model page and the GLB's local triangle count matches that page's published specification:

| File | Provider page | Local triangles | Published triangles |
|---|---|---:|---:|
| `arched-black-cat-407cf6.glb` | [Black Cat](https://polyfork.dev/asset/arched-black-cat-407cf6) | 3,040 | 3,040 |
| `cargo-forklift-91f591.glb` | [Cargo Forklift](https://polyfork.dev/asset/cargo-forklift-91f591) | 2,546 | 2,546 |
| `cat-option-b-base.glb` | [Cat option B](https://polyfork.dev/asset/cat-option-b-base) | 3,176 | 3,176 |
| `chicken-base.glb` | [Chicken](https://polyfork.dev/asset/chicken-base) | 2,836 | 2,836 |
| `cow-base.glb` | [Cow](https://polyfork.dev/asset/cow-base) | 2,538 | 2,538 |
| `crocodile-base.glb` | [Crocodile](https://polyfork.dev/asset/crocodile-base) | 3,670 | 3,670 |
| `crow-base.glb` | [Crow](https://polyfork.dev/asset/crow-base) | 2,996 | 2,996 |
| `forklift-mechanic-base.glb` | [Forklift Mechanic](https://polyfork.dev/asset/forklift-mechanic-base) | 4,984 | 4,984 |
| `forklift-operator-base.glb` | [Forklift Operator](https://polyfork.dev/asset/forklift-operator-base) | 4,988 | 4,988 |
| `laurel-tree-b7d103.glb` | [Laurel Tree](https://polyfork.dev/asset/laurel-tree-b7d103) | 2,732 | 2,732 |
| `plane-tree-01be2e.glb` | [Plane Tree](https://polyfork.dev/asset/plane-tree-01be2e) | 1,037 | 1,037 |
| `rabbit-base.glb` | [Rabbit](https://polyfork.dev/asset/rabbit-base) | 2,074 | 2,074 |
| `rat-base.glb` | [Rat](https://polyfork.dev/asset/rat-base) | 2,304 | 2,304 |
| `stingray-base.glb` | [Stingray](https://polyfork.dev/asset/stingray-base) | 1,995 | 1,995 |
| `striped-river-lighthouse-90d74d.glb` | [Striped River Lighthouse](https://polyfork.dev/asset/striped-river-lighthouse-90d74d) | 1,871 | 1,871 |
| `sycamore-fig-tree-f57765.glb` | [Sycamore Fig Tree](https://polyfork.dev/asset/sycamore-fig-tree-f57765) | 1,483 | 1,483 |

The no-embedded-notice cases use the `owner-provided-polyfork-origin-and-provider-policy` evidence label, with the exact source-page and geometry matches documented above. This intake makes no change to the original eight D-033 exceptions or their distinct evidence. No model was edited, and no new gameplay placement or asset consumer was added.
