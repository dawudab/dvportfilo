# Assets

Every file the Flight Deck downloads that was not written for this project, plus where everything else comes from.

## Third-party

### Cockpit canopy: "Spacefighter Cockpit (Wasp Interdictor)"

- Author: Comrade1280, https://sketchfab.com/comrade1280
- Source: https://sketchfab.com/3d-models/spacefighter-cockpit-wasp-interdictor-db4aa67fe1164ec088083d7dac2d273f
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/cockpit-wasp/`.
- Changes:
  - The console, stick, pedals, placards and screens are removed; the dashboard below replaces them.
  - The front bar is lowered, and the old console nose is cut away where it showed past the dashboard.
  - The canopy glass is replaced with a near-clear material that has faint, procedurally drawn scratches.
  - The textures are compressed to WebP and the geometry is meshopt-compressed.

Required attribution:

> This work is based on "Spacefighter Cockpit (Wasp Interdictor)" (https://sketchfab.com/3d-models/spacefighter-cockpit-wasp-interdictor-db4aa67fe1164ec088083d7dac2d273f) by Comrade1280 (https://sketchfab.com/comrade1280) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)

### Cockpit dashboard: "Spaceship Cockpit + Seat"

- Author: sparshgupta, https://sketchfab.com/SPARSHGUPTA
- Source: https://sketchfab.com/3d-models/spaceship-cockpit-seat-8fe765ad88bf4da4a32e3656dfbe9133
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/dashboard-sparshgupta/`.
- Changes:
  - The seat, stool, joysticks, side wall and extra panels are removed.
  - Its three screens show the site's own live instruments and pages instead of their textures.
  - Backlit keys are added along the console's front lip, one for each control.
  - The "Jabba Orbital" logo is painted out of its panel texture.
  - Parts are recolored darker, simplified, and compressed like the canopy.

Required attribution:

> This work is based on "Spaceship Cockpit + Seat" (https://sketchfab.com/3d-models/spaceship-cockpit-seat-8fe765ad88bf4da4a32e3656dfbe9133) by sparshgupta (https://sketchfab.com/SPARSHGUPTA) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)

### The combined cockpit

- Files: `public/models/cockpit-high.glb` (2048 px textures, 2.5 MB) and `public/models/cockpit-low.glb` (1024 px textures, 1.6 MB), built by `scripts/build-cockpit.mjs` from both downloads, placed by `src/flight/cockpit/definition.json`.
- Credit shown on the site: the Credits key on the dashboard, and the text version.

### The world files

Every file each world loads is listed once, in `src/flight/assets.json`.
`scripts/build-assets.mjs` builds them from `assets-src/` into
`public/worlds/<world>/<name>.<phone|computer>.<ext>`; the site loads and frees
them by the same list, and `tests/budgets.spec.ts` holds them to its budgets.
`public/basis/` is three.js's KTX2 decoder (MIT), copied by the same script.

### Tools & Products machinery: "SCIFI GENERATOR"

- Author: Cinnamine3D, https://sketchfab.com/LordCinn
- Source: https://sketchfab.com/3d-models/scifi-generator-bf2e1a087adb4628a376ffbed17c41ff
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/generator/`.
- Changes: Simplified (25% of its triangles on phones, 60% on computers); three copies on the canyon floor and a ledge. Textures to KTX2, geometry meshopt-compressed.

Required attribution:

> This work is based on "SCIFI GENERATOR" (https://sketchfab.com/3d-models/scifi-generator-bf2e1a087adb4628a376ffbed17c41ff) by Cinnamine3D (https://sketchfab.com/LordCinn) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)

### Creative & Games mushrooms: "Glowing Mushroom"

- Author: artikora, https://sketchfab.com/artikora978
- Source: https://sketchfab.com/3d-models/glowing-mushroom-3307733b41c2477e8ec5c854939fbbd6
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/mushroom/`.
- Changes: Split into its three mushrooms; enlarged to tree size, repeated, turned and tinted. Textures to KTX2, geometry meshopt-compressed.

Required attribution:

> This work is based on "Glowing Mushroom" (https://sketchfab.com/3d-models/glowing-mushroom-3307733b41c2477e8ec5c854939fbbd6) by artikora (https://sketchfab.com/artikora978) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)

### Client Systems towers: "Asian Themed Low Poly Night City Buildings"

- Author: 99.Miles, https://sketchfab.com/99.Miles
- Source: https://sketchfab.com/3d-models/asian-themed-low-poly-night-city-buildings-9f0343aff4814b758dc6e905aba5b5e0
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/city-towers/`.
- Changes: Split into separate towers; aircraft flares and clearcoat removed; repeated, turned and tinted. Textures to KTX2, geometry meshopt-compressed.

Required attribution:

> This work is based on "Asian Themed Low Poly Night City Buildings" (https://sketchfab.com/3d-models/asian-themed-low-poly-night-city-buildings-9f0343aff4814b758dc6e905aba5b5e0) by 99.Miles (https://sketchfab.com/99.Miles) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)

### Concept Lab rock: "Каменные столбы, мыс Столбчатый, о. Кунашир (stone pillars, Kunashir)"

- Author: Mikhail Volkov, https://sketchfab.com/mgv
- Source: https://sketchfab.com/3d-models/2857beb0153447b9b3b891880d4886cf
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/basalt-columns/`.
- Changes: Simplified (12% / 30%); lit instead of unlit; repeated as outcrops. Textures to KTX2, geometry meshopt-compressed.

Required attribution:

> This work is based on "Каменные столбы, мыс Столбчатый, о. Кунашир" (https://sketchfab.com/3d-models/2857beb0153447b9b3b891880d4886cf) by Mikhail Volkov (https://sketchfab.com/mgv) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)

### Concept Lab ground: "Природная мостовая на острове Кунашир (natural pavement, Kunashir)"

- Author: Mikhail Volkov, https://sketchfab.com/mgv
- Source: https://sketchfab.com/3d-models/60dc214a35f349feb5e7d5875ada50b9
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/basalt-ground/`.
- Changes: Simplified (12% / 30%); lit instead of unlit; repeated as outcrops; its texture also grains the plain. Textures to KTX2, geometry meshopt-compressed.

Required attribution:

> This work is based on "Природная мостовая на острове Кунашир" (https://sketchfab.com/3d-models/60dc214a35f349feb5e7d5875ada50b9) by Mikhail Volkov (https://sketchfab.com/mgv) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)

### Partnerships mountains: "Snow Mountain"

- Author: hkp941111, https://sketchfab.com/hkp941111
- Source: https://sketchfab.com/3d-models/snow-mountain-e84a8e5edb2040c591be36350e2536f5
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/snow-mountain/`.
- Changes: Enlarged, repeated around the far plain and tinted. Textures to KTX2, geometry meshopt-compressed.

Required attribution:

> This work is based on "Snow Mountain" (https://sketchfab.com/3d-models/snow-mountain-e84a8e5edb2040c591be36350e2536f5) by hkp941111 (https://sketchfab.com/hkp941111) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)

### Partnerships dishes: "Satellite Comms"

- Author: Duane's Mind, https://sketchfab.com/duanesmind
- Source: https://sketchfab.com/3d-models/satellite-comms-4be56951da39429a963ee12140bbff57
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/satellite-dish/`.
- Changes: Four copies, turning slowly. Textures to KTX2, geometry meshopt-compressed.

Required attribution:

> This work is based on "Satellite Comms" (https://sketchfab.com/3d-models/satellite-comms-4be56951da39429a963ee12140bbff57) by Duane's Mind (https://sketchfab.com/duanesmind) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)

### DevBrief's tower: "40 meter Radiotower"

- Author: rsg3tank, https://sketchfab.com/rsg3tank
- Source: https://sketchfab.com/3d-models/40-meter-radiotower-ebf540e0aa444b068522464dbd22c832
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/radio-tower/`.
- Changes: Scaled to the landmark's 170 m. Textures to KTX2, geometry meshopt-compressed.

Required attribution:

> This work is based on "40 meter Radiotower" (https://sketchfab.com/3d-models/40-meter-radiotower-ebf540e0aa444b068522464dbd22c832) by rsg3tank (https://sketchfab.com/rsg3tank) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)

### Asteroids: "Asteroids Pack (rocky version)"

- Author: SebastianSosnowski, https://sketchfab.com/SebastianSosnowski
- Source: https://sketchfab.com/3d-models/asteroids-pack-rocky-version-adde1ecf129e4509be8af61b84bafa85
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/asteroids/`.
- Changes: Split into its ten rocks; centered, sized, repeated and turning. Textures to KTX2, geometry meshopt-compressed.

Required attribution:

> This work is based on "Asteroids Pack" (https://sketchfab.com/3d-models/asteroids-pack-rocky-version-adde1ecf129e4509be8af61b84bafa85) by SebastianSosnowski (https://sketchfab.com/SebastianSosnowski) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)

### Planets, the sun and the Milky Way: Solar System Scope

- Source: https://www.solarsystemscope.com/textures/
- License: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/planet-maps/`.
- Files: `8k_earth_daymap.jpg`, `8k_earth_nightmap.jpg`, `8k_earth_clouds.jpg` (Client Systems), `8k_mars.jpg` (Tools & Products), `4k_ceres_fictional.jpg` (Creative & Games, tinted teal in the shader), `4k_haumea_fictional.jpg` (Concept Lab), `4k_eris_fictional.jpg` and `8k_saturn_ring_alpha.png` (Partnerships; the ring's alpha channel becomes its map), `8k_sun.jpg` and `8k_stars_milky_way.jpg` (space; the Milky Way brightened 2.2×).
- Changes: resized (2048 px on phones, 4096 on computers; the sun 1024/2048) and compressed to KTX2.

### Skies, materials and rocks: Poly Haven (CC0)

- License: CC0, https://polyhaven.com/license. No credit is required; it is given here anyway.
- Skies (`tonemapped.jpg`, shown cropped below the horizon; the 1k HDR, shrunk to 128 × 64, only lights): `qwantani_dusk_2_puresky` (Client Systems), `industrial_sunset_puresky` (Tools & Products, warmed), `citrus_orchard_road_puresky` (Creative & Games, dimmed toward teal), `overcast_soil_puresky` (Concept Lab, darkened), `qwantani_moonrise_puresky` (Partnerships).
- Materials (2k JPG color maps, and normal maps for all but `aerial_asphalt_01`; `concrete_layers_02` also uses its ARM map): `aerial_asphalt_01`, `concrete_layers_02` (Client Systems), `rock_face_03`, `coast_sand_01` (Tools & Products), `rocky_terrain_02`, `mossy_rock` (Creative & Games), `snow_02` (Partnerships).
- Models (1k glTF): `namaqualand_cliff_01`, `namaqualand_boulders_01` (Tools & Products), `fern_02`, `rock_moss_set_01` (Creative & Games).
- Kept out of git in `assets-src/<name with dashes>/` and `assets-src/sky-*/`.

### Ice: ambientCG Ice003 (CC0)

- Source: https://ambientcg.com/view?id=Ice003, License: CC0, https://docs.ambientcg.com/license/
- Color and NormalGL maps (2K JPG), Partnerships' ice. Kept out of git in `assets-src/ice003/`.

### Fonts

- Archivo (display) and Manrope (text), from Google Fonts under the SIL Open Font License 1.1. `next/font` downloads them at build time, so they are served from this site.

## Project material

- `public/projects/mpk-fitness-club/homepage-2026-12-22.jpg` is a screenshot of MPK Fitness Club's public homepage, taken 22 December 2026. Using it was approved for this site.
- Six more captures, each of the project's own public page, taken 22 December 2026 for the projects the site owner chose in the 3D brief:
  - `public/projects/dv-labs/homepage-2026-12-22.jpg` (https://dvlabs.app/)
  - `public/projects/praxis/homepage-2026-12-22.jpg` (https://praxis.dvlabs.app/)
  - `public/projects/rookwild/browser-build-2026-12-22.jpg` (the playable browser build, in play)
  - `public/projects/matterline/guided-demo-2026-12-22.jpg` (the guided demo)
  - `public/projects/afterhop/concept-page-2026-12-22.jpg` (the concept page)
  - `public/projects/devbrief/homepage-2026-12-22.jpg` (https://devbrief.app/)

## Made for this project, in code

Generated in the browser, alongside the files above (and in their place until those load):

- Starfield, dust, the black hole, the sun's corona and flares (`src/flight/space/`)
- Planets' generated surfaces, clouds, lightning and atmospheres (`src/flight/space/Planet.tsx`, `src/flight/shaders/noise.ts`)
- Each world's terrain shape, sea, haze, crystals, rings, cableway, pollen, floating islands, lightning, sky rings, far city blocks and street lights, and every landmark (`src/flight/worlds/`)
- Cockpit instrument screens (`src/flight/cockpit/instruments.ts`) and canopy scratches (`src/flight/cockpit/glass.ts`)
- The cockpit's own light comes from code-built light panels (drei `Lightformer`); each world's light comes from its small HDR.

## Download budget (measured on the production build, with the dashboard cockpit)

Measured by `tests/budgets.spec.ts`. Budgets: 5 MB (phone) and 8 MB (computer) before the journey can start; 4 MB and 10 MB per world.

| | Phone | Computer |
| --- | --- | --- |
| Before the journey starts | 4.43 MB | 5.30 MB |
| Client Systems | 2.39 MB | 6.26 MB |
| Tools & Products | 3.07 MB | 8.68 MB |
| Creative & Games | 2.78 MB | 7.73 MB |
| Concept Lab | 2.36 MB | 6.12 MB |
| Partnerships | 2.76 MB | 7.12 MB |
| Space (sun, Milky Way, asteroids) | 1.08 MB | 2.73 MB |

## Sound

All sound is synthesized in the browser with the Web Audio API (`src/flight/sound.ts`). There are no audio files to license.

## Social preview images

`src/og/scenes/*.jpg` are captures of this site's own 3D scene, one per page, taken with `scripts/capture-social.mjs`. They contain the cockpit model, the world files and the project captures, all credited above.
