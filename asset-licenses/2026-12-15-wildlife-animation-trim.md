# Wildlife animation trim (D-126)

The owner provided smaller encodings of the existing Polyfork Crow and Shore Crab models. The source URLs, CC BY 4.0 license and creator remain unchanged. The shipping credits identify the animation edits and the manifest separately approves the new hashes. The earlier D-072 and D-033 reviews cover the originals.

The crow retains Idle, Walk and Fly and drops Run. The shore crab retains Walk Sideways, the clip used by F047, and drops Idle, Walk and Run. Keyframes were reduced from about 120 to 30 per second. A binary comparison verified unchanged geometry, skin data, scene nodes and materials, plus unchanged time ranges, target channels and interpolation modes for retained clips.

| Model | Original bytes | Original SHA-256 | Replacement bytes | Replacement SHA-256 |
|---|---:|---|---:|---|
| crow-base.glb | 2938764 | 6542490302a66da8798c3b2a7031db95d15981c51bcfc6676ec3dd4d419527cb | 1025504 | 806da865f82ba5a4c73ea8ebcd9f6354fb6e6eac1ba2ca572a2ce78386fa782f |
| shore-crab-6889f5.glb | 2190704 | 9bdb2acacff95c6f1ba06c6c3c6fbfff44b4f4a721d7c20b4b543a583c91ece0 | 608396 | 10541315343d63f377891daaf9e2ed74d161aefa6cc84388b4d54f6ecbf98bf6 |
