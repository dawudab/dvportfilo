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

None of these download anything. They are generated in the browser:

- Starfield, sun, dust (`src/flight/space/`)
- Planets, clouds and atmospheres (`src/flight/space/Planet.tsx`, `src/flight/shaders/noise.ts`)
- The Client Systems world (`src/flight/worlds/client-systems.tsx`): sky, sea, coast, hills, city, street lights and the training hall
- Cockpit instrument screens (`src/flight/cockpit/instruments.ts`) and canopy scratches (`src/flight/cockpit/glass.ts`)
- Lighting comes from code-built light panels (drei `Lightformer`), so no HDR file is downloaded.

## Download budget (measured on the production build, with the dashboard cockpit)

| Page | Desktop (high) | Phone (low) | Budget |
| --- | --- | --- | --- |
| Title `/` | 2.60 MB | 1.76 MB | 4 MB before the journey |
| MPK stop, Client Systems world | 2.72 MB | 1.88 MB | 4 MB per world |

## Sound

All sound is synthesized in the browser with the Web Audio API (`src/flight/sound.ts`). There are no audio files to license.

## Social preview images

`src/og/scenes/*.jpg` are captures of this site's own 3D scene, one per page, taken with `scripts/capture-social.mjs`. They contain the cockpit model (credited above) and the project captures listed above.
