# Freesound audio intake — 2026-12-10

## Review record

The project owner supplied these 17 audio files and confirmed that every file came from Freesound and was manually checked as CC0 1.0. This owner-confirmed review basis is recorded under D-088. D-089 later records an owner-authorized trim of the rain recording. The repository records the source/license statement and hash-bound inventory; automated checks verify the catalog and bytes but do not independently establish a file's Freesound page or license status.

No Freesound sound IDs or source-page URLs were included with the supplied folder. A subset of files contains embedded titles, artist strings or dates, which are copied into the catalog as file metadata; these fields are not treated as verified source-page identities. The intake therefore does not invent individual source links or creator identities. File tags remain unchanged. CC0 does not require attribution; the retained tags are provenance clues, not a substitute for source-page URLs.

At intake, files were moved byte-for-byte from `new sound files/` into `public/audio/`; no trimming, conversion, normalization, or metadata editing was performed. Categories indicate intended use only. D-089 subsequently replaces the rain WAV with a sample-preserving 20% duration trim. This D-088 record documents catalog intake; D-090 separately approves selected runtime playback for F055. The owner-confirmed license review and file hashes remain the basis for shipped bytes.

License: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). At the D-089 stage, the trimmed 19.78 MiB rain WAV was the largest file; that collection was 47.56 MiB.

## Inventory

| ID | Audio path | Size (bytes) | Duration (s) | Format / codec | Sample rate | Channels | SHA-256 |
|---|---|---:|---:|---|---:|---:|---|
| `seagull-with-background` | `audio/ambience/coast/seagull_with_background.mp3` | 537912 | 33.562 | mp3 / mp3 | 44100 Hz | 2 | `f8a68f8a49afc18fabf63259b594699221f41d93c6f7ef73153e98b3ffeb9b1f` |
| `waves-background-noise` | `audio/ambience/coast/waves_background_noise.wav` | 9648044 | 33.500 | wav / pcm_s24le | 48000 Hz | 2 | `14e62a55585ed802248170ab60e7547d46f93a87ca2506d014cd24b16d85a9b9` |
| `night-background-noise` | `audio/ambience/night/night_background_noise.wav` | 6981070 | 39.570 | wav / pcm_s16le | 44100 Hz | 2 | `052733bafcbbb39c3278649bb12de21573c6032992fc0a91fe4cadce333ba232` |
| `traffic-background-noise` | `audio/ambience/urban/traffic_background_noise.wav` | 7098112 | 36.799 | wav / pcm_s16le | 48000 Hz | 2 | `ec3de0715351b07dc7dd0783154e4645bfb6ab721b4a14f7f6e7607764b498df` |
| `raining-background` | `audio/ambience/weather/raining_background.wav` | 20736102 | 72.000 | wav / pcm_s24le | 48000 Hz | 2 | `fd9c7517075663a1d21b9ca8cb6e141aba9f333dfbec1d0cc384eb47ffd7d935` |
| `gun-reload` | `audio/effects/combat/gun_reload.mp3` | 31671 | 4.454 | mp3 / mp3 | 44100 Hz | 2 | `a5552afaac9c09cbf86a1256f951f4e0ec36d92854d187bb1f8b8fcd7585abc1` |
| `gun-shot` | `audio/effects/combat/gun_shot.wav` | 1472976 | 1.918 | wav / pcm_f32le | 96000 Hz | 2 | `d9b3a5316181aafb92af2e8b57e8371fc4bc369d2141d05a946a0bc2f137b3d9` |
| `bullet-impact` | `audio/effects/impacts/bullet_impact.flac` | 75435 | 1.309 | flac / flac | 48000 Hz | 1 | `335042ba6364c2871f71e241e7080e0b77854f65db140dd7d1aedf3ab9e83e1d` |
| `bullet-impacts` | `audio/effects/impacts/bullet_impacts.wav` | 435582 | 2.468 | wav / pcm_s16le | 44100 Hz | 2 | `b71498c01afd74b4f58b0478cbe5951c9b399f198068fd8f92ab5b4f710d013e` |
| `collision` | `audio/effects/impacts/collision.wav` | 59334 | 0.666 | wav / pcm_s16le | 44100 Hz | 1 | `b3989ba4755b30aa3212be47572b29245542475a92f9d322d0034ed8d6cfe265` |
| `explosion` | `audio/effects/impacts/explosion.wav` | 482768 | 5.028 | wav / pcm_s16le | 48000 Hz | 1 | `cd3358d67acbc35fb0f18dabe77d0965f6751614864aa776b04932a25af18f15` |
| `explosion2` | `audio/effects/impacts/explosion2.wav` | 341368 | 3.869 | wav / pcm_s16le | 44100 Hz | 1 | `0194830340241f3c1d051ad689cc54a5e7f8de03c53ea29a4ffd76c2f357fd13` |
| `foot-steps-hard-ground-looped` | `audio/effects/movement/foot_steps_hard_ground_looped.wav` | 408582 | 4.629 | wav / pcm_s16le | 44100 Hz | 1 | `316da92ef90e29593e50d64f2e9e870a145c3c4fa4041f4377d71dc8de40964b` |
| `car-door-closing` | `audio/effects/vehicles/car_door_closing.wav` | 53958 | 0.374 | wav / pcm_s24le | 48000 Hz | 1 | `4afdea2cdcff1d17ab3dc537b0d5b6ed40ecef7a04321b12ce2aa9ecf973abf6` |
| `car-door-opening` | `audio/effects/vehicles/car_door_opening.wav` | 81212 | 0.920 | wav / pcm_s16le | 44100 Hz | 1 | `61b239b8a8b112d5d6991ef48bf8b08c199105e9c6844c7fc78390aa2811e1ca` |
| `engine-startup` | `audio/effects/vehicles/engine_startup.wav` | 725344 | 2.516 | wav / pcm_s24le | 48000 Hz | 2 | `30eaef41175be0448eac04695d89ee3454f9bbc981f6acbdc3975d03628201ea` |
| `siren-loop` | `audio/effects/vehicles/siren_loop.wav` | 701324 | 31.680 | wav / pcm_u8 | 22050 Hz | 1 | `c6b0be58912d763fb31b3bd2327971ee06b9dbdabe4ff1f741738ce8bd60a2e4` |

The table preserves the original review. The footstep loop, siren loop and collision sample were later replaced by procedural audio and are no longer distributed (D-121).

## Owner-approved trim (D-089)

The owner requested that `raining_background.wav` retain the first 20% of its original duration: 72.000 seconds from the 360.000-second source. The trim keeps the original PCM signed 24-bit, stereo, 48 kHz audio format. The decoded output was compared byte-for-byte against the first 3,456,000 source sample frames per channel; all 20,736,000 PCM bytes matched.

| Version | Size (bytes) | Duration (s) | SHA-256 |
|---|---:|---:|---|
| Original source (D-088) | 103680080 | 360.000 | `fd0ca30c07ff3ecbafac27c69eb34a9e84e95e4315452daf56fb9d00e5053d44` |
| Owner-approved trim (D-089) | 20736102 | 72.000 | `fd9c7517075663a1d21b9ca8cb6e141aba9f333dfbec1d0cc384eb47ffd7d935` |

The table preserves the D-089 approval and the original source for provenance. The file is about 80% smaller; no playback integration is part of this edit.

## Revalidation

The reviewed audio index is `public/audio/manifest.json`. `npm run check:assets` and the Vite build verify that every indexed file still matches its current byte count and SHA-256, that its recorded approval hash matches, and that no unregistered public file is shipped. D-088, D-089 and D-125 point to this record. If the owner later supplies individual Freesound page URLs, add them to the relevant manifest records and update this evidence; do not infer them from filenames or embedded tags.

## Owner-supplied ambience encodings (D-125)

The owner provided MP3 encodings of the four reviewed CC0 recordings. All four decode as stereo MP3 at 44.1 kHz. Decoding the WAVs and MP3s to a common 8 kHz stereo comparison rate gave matching sample counts and per-channel waveform correlations of 0.973 or better. The rain still contains only the approved 72-second excerpt. The original WAV hashes above remain as provenance, but those four WAV files are no longer distributed.

| MP3 path | Size (bytes) | Duration (s, container) | SHA-256 |
|---|---:|---:|---|
| `audio/ambience/coast/waves_background_noise.mp3` | 402853 | 33.541 | `5c99c9cfa223d97931a4661fffe92f12c406dee2888684c2a879c66abb09049b` |
| `audio/ambience/night/night_background_noise.mp3` | 475628 | 39.602 | `587c3ed3ac5e66f0bf3de602cbaff27ad215531812d34aeede5214c11e18cf6b` |
| `audio/ambience/urban/traffic_background_noise.mp3` | 442350 | 36.833 | `08d3068593a8fab575fabfe66b99236c45bfe57d14ac0435428eb4fba03ed64f` |
| `audio/ambience/weather/raining_background.mp3` | 864907 | 72.046 | `1643d1a94214b0fe4d3a11937c272512398f8772d371efbd508db8ba902a28db` |
