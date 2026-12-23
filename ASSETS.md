# Assets

Every file the Flight Deck downloads that was not written for this project, plus where everything else comes from.

## Third-party

### Cockpit: "Spacefighter Cockpit (Wasp Interdictor)"

- Author: Comrade1280, https://sketchfab.com/comrade1280
- Source: https://sketchfab.com/3d-models/spacefighter-cockpit-wasp-interdictor-db4aa67fe1164ec088083d7dac2d273f
- License: CC BY 4.0, http://creativecommons.org/licenses/by/4.0/
- Files: `public/models/cockpit-high.glb` (2048 px textures, 1.5 MB) and `public/models/cockpit-low.glb` (1024 px textures, 0.8 MB)
- Built by `scripts/build-cockpit.mjs` from the original download, which is kept out of git in `assets-src/cockpit-wasp/`.
- Changes:
  - The model's screen texture is removed. It held made-up readouts and a credit to another artist, Andy Fielding. The site draws its own instruments on those screens.
  - The canopy glass is replaced with a near-clear material that has faint, procedurally drawn scratches.
  - The lamps are recolored mint.
  - The textures are compressed to WebP and the geometry is meshopt-compressed.
- Credit shown on the site: the Credits control in the cockpit, and the text version (Phase B).

Required attribution:

> This work is based on "Spacefighter Cockpit (Wasp Interdictor)" (https://sketchfab.com/3d-models/spacefighter-cockpit-wasp-interdictor-db4aa67fe1164ec088083d7dac2d273f) by Comrade1280 (https://sketchfab.com/comrade1280) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)

### Fonts

- Archivo (display) and Manrope (text), from Google Fonts under the SIL Open Font License 1.1. `next/font` downloads them at build time, so they are served from this site.
- Silkscreen is left over from the pixel-art version and will be removed with the old system in Phase B.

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

## Download budget (measured on the production build, Phase A)

| Page | Desktop (high) | Phone (low) | Budget |
| --- | --- | --- | --- |
| Title `/` | 2.04 MB | 1.33 MB | 4 MB before the journey |
| MPK stop, Client Systems world | 2.16 MB | 1.45 MB | 4 MB per world |

## Sound

All sound is synthesized in the browser with the Web Audio API (`src/flight/sound.ts`). There are no audio files to license.

## Social preview images

`src/og/scenes/*.jpg` are captures of this site's own 3D scene, one per page, taken with `scripts/capture-social.mjs`. They contain the cockpit model (credited above) and the project captures listed above.
