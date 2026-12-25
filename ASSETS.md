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
  - Its three screens and the controls in the middle are removed. The console that stands there (display, keys, course slider, throttle and star-map dial) is the site's own, drawn in code.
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

### Creative & Games mushrooms: "Glowing Mushroom"

- Author: artikora, https://sketchfab.com/artikora978
- Source: https://sketchfab.com/3d-models/glowing-mushroom-3307733b41c2477e8ec5c854939fbbd6
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/mushroom/`.
- Changes: Split into its three mushrooms; enlarged, repeated, turned and tinted. Textures to KTX2, geometry meshopt-compressed.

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

### Partnerships dishes: "Satellite Comms"

- Author: Duane's Mind, https://sketchfab.com/duanesmind
- Source: https://sketchfab.com/3d-models/satellite-comms-4be56951da39429a963ee12140bbff57
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/satellite-dish/`.
- Changes: Three copies, turning slowly. Textures to KTX2, geometry meshopt-compressed.

Required attribution:

> This work is based on "Satellite Comms" (https://sketchfab.com/3d-models/satellite-comms-4be56951da39429a963ee12140bbff57) by Duane's Mind (https://sketchfab.com/duanesmind) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)

### DevBrief's tower: "40 meter Radiotower"

- Author: rsg3tank, https://sketchfab.com/rsg3tank
- Source: https://sketchfab.com/3d-models/40-meter-radiotower-ebf540e0aa444b068522464dbd22c832
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Kept out of git in `assets-src/radio-tower/`.
- Changes: Scaled to the landmark's 150 m. Textures to KTX2, geometry meshopt-compressed.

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

### Materials, rocks and plants: Poly Haven (CC0)

- License: CC0, https://polyhaven.com/license. No credit is required; it is given here anyway.
- Materials (2k JPG color and normal maps): `rock_face_03`, `coast_sand_01` (Tools & Products), `rocky_terrain_02`, `mossy_rock` (Creative & Games), `snow_02` (Partnerships).
- Models (1k glTF): `namaqualand_boulders_01` (Tools & Products), `fern_02`, `rock_moss_set_01` (Creative & Games).
- Kept out of git in `assets-src/<name with dashes>/`.

### Ice: ambientCG Ice003 (CC0)

- Source: https://ambientcg.com/view?id=Ice003, License: CC0, https://docs.ambientcg.com/license/
- Color and NormalGL maps (2K JPG), Partnerships' steep, icy rock. Kept out of git in `assets-src/ice003/`.

### Fonts

- Orbitron (titles) and Oxanium (text), from Google Fonts under the SIL Open Font License 1.1. `next/font` downloads them at build time, so they are served from this site; the social images are drawn with them at build time too.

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

- Starfield, nebula, dust, the black hole and the sun (`src/flight/space/`)
- Every planet: surfaces, relief, clouds, lightning, night glow, air and rings (`src/flight/space/Planet.tsx`, `src/flight/space/planetSurfaces.ts`), all drawn from one noise volume made on the GPU at start (`src/flight/shaders/volume.ts`)
- Every world's sky, clouds, stars, aurora, lightning and haze (`src/flight/worlds/sky.tsx`), and the shape and colors of its ground (`src/flight/worlds/ground.tsx`)
- Client Systems' bay, quay, far shore, lit city blocks, street lights and ringed tower (`src/flight/worlds/client-systems.tsx`)
- Tools & Products' canyon, copper knot and giant books; Creative & Games' giant mushrooms and ring of gold; all of Concept Lab (basalt columns, river of light, pillars, posts), which loads no files; Partnerships' mountains, cabin and signal rings (each in its own file in `src/flight/worlds/`, built from `props.tsx`)
- Cockpit instrument screens (`src/flight/cockpit/instruments.ts`) and canopy scratches (`src/flight/cockpit/glass.ts`)
- The cockpit's own light comes from code-built light panels (drei `Lightformer`); each world's light comes from its own drawn sky.

## Download budget (measured on the production build, with the dashboard cockpit)

Measured by `tests/budgets.spec.ts`. Budgets: 5 MB (phone) and 8 MB (computer) before the journey can start; 4 MB and 10 MB per world.

| | Phone | Computer |
| --- | --- | --- |
| Before the journey starts | 4.48 MB | 5.34 MB |
| Client Systems | 0.57 MB | 1.37 MB |
| Tools & Products | 0.51 MB | 1.71 MB |
| Creative & Games | 1.45 MB | 4.20 MB |
| Concept Lab | none | none |
| Partnerships | 0.83 MB | 1.86 MB |
| Space (asteroids) | 0.77 MB | 1.78 MB |

## Sound

All sound is synthesized in the browser with the Web Audio API (`src/flight/sound.ts`). There are no audio files to license.

## Social preview images

`src/og/scenes/*.jpg` are captures of this site's own 3D scene, one per page, taken with `scripts/capture-social.mjs`. They contain the cockpit model, the world files and the project captures, all credited above.
