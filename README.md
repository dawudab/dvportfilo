# DV Labs Flight Deck

Portfolio of Derrick Parker Jr., founder of DV Labs: a real-time 3D flight from
a cockpit, through a small solar system where each planet is a kind of work and
each landmark on its surface is a project. Scrolling flies the ship. Every page
is also complete as plain text, without 3D or JavaScript.

Live: https://dvlabsport.netlify.app (Netlify builds `main` on every push).

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # static site in ./out
npm run lint
npx tsc --noEmit
npm test             # end-to-end checks against ./out (build first; uses installed Google Chrome)
```

Graphics in automated browsers run in software, so their frame rates mean
nothing. Measure in a normal Chrome window on real hardware.

## Edit content

Everything visitors read comes from `src/content/`:

- `projects.ts` is the one project registry. Planets, landmarks, URLs, page
  titles, the star map, the text version and the dashboard are all built from
  it. A project appears only with `ownerApproval: true`. Keep each project's
  real `stage`, set `checkedOn` when you re-check its links, and never add
  metrics, testimonials or results without proof and permission. A `Role`
  entry (DevBrief) is work Derrick does on someone else's product: its `role`
  is shown, and its link is not presented as proof of the role.
- `site.ts` holds the founder bio, contact details, Vega and the credits.
- `journey.ts` orders the stops: home, each planet and its projects, the sun
  (About Derrick) and the black hole that returns to the start.

Each project's screen shows a dated capture of its public page, in
`public/projects/<slug>/`. Record new images in `ASSETS.md`.

## How it fits together

- **One flight position.** Native page scroll sets it; `src/flight/controller.ts`
  smooths it and drives the text, URL, launch and fly-to tweens. The 3D scene
  (`src/flight/FlightCanvas.tsx`) reads it every frame.
- **Track and worlds.** `track.ts` turns stops into camera poses and legs. Each
  planet's surface is one file in `src/flight/worlds/`, sharing the drawn sky,
  haze and light in `sky.tsx`, the ground in `ground.tsx`, shapes drawn in code
  in `props.tsx`, model repeating in `models.tsx` and the landmark behaviour in
  `Landmark.tsx`. A new category
  needs its registry entries, one world file, its images and its files in
  `assets.json`.
- **Space.** Planets, the sun and the nebula are drawn in code, with no image
  files: every one reads one tiling noise volume made on the GPU at start
  (`src/flight/shaders/volume.ts`). A world's `planet` picks one of the five
  surfaces in `src/flight/space/planetSurfaces.ts`, its air color and its
  nebula tint. The clouds the ship passes through take the world's `veil` color.
- **World files.** `src/flight/assets.json` is the one list of what each world
  (and space: the asteroids) loads, with the size budgets.
  `node scripts/build-assets.mjs [world …]` builds every file in a phone and a
  computer copy from `assets-src/` (KTX2 textures, simplified meshopt
  models); it needs KTX-Software 4's `ktx` on `PATH`.
  `src/flight/worlds/assets.ts` loads a world while the ship is at the stop
  before it and, on phones, frees worlds the ship has left; until a world is
  in, the controller holds the ship in its clouds (`holds.ts`). `npm test`
  checks the budgets on the built site. Record new files in `ASSETS.md` and,
  for CC BY ones, in the site's credits.
- **Cockpit.** `src/flight/cockpit/`: the model, the console drawn in code
  (`Console.tsx`: main display, speed screen, throttle, course slider, star-map
  dial and keys) and the star-map hologram. `definition.json` is its one
  description: the eye, the lean toward the console, its plates, parts and
  keys. `layout.ts` works out every position from it, for the hardware and the
  page alike. All text is real HTML in `src/ui/`, placed on the console in true
  perspective by `surfaces.ts`: each stop's card and the pages (a stop's
  details, Contact, Star map, Credits) on the main display, and a label on
  each key.
- **Flying.** The course slider (`Course.tsx`) and star-map dial
  (`StarDial.tsx`) send the ship to a stop; the throttle (`Throttle.tsx`) sets
  its pace from `SPEEDS` in `src/flight/timing.ts` and is remembered. The
  dial and the hologram share one route, `starMap.ts`.
- **Dashboard controls.** `src/ui/controls.ts` lists them. A new control needs
  one entry there; its key, the HTML, tab order and text version follow.
  `src/flight/state.ts` holds the one open `page`.
- **Phones.** The same ship, with a console of its own (`console.phone` in
  `definition.json`): the display, course slider and three keys ahead, the
  speed and throttle to the left, the star-map dial to the right.
  `src/ui/layout.ts` chooses the layout by size, upright or sideways, and
  `cockpit/seat.ts` seats the pilot so each part fits the screen. `look.ts`
  turns the view: by turning the phone (iPhones ask first, on a tap), by a
  sideways swipe, or by the buttons at the window's edges (`LookButtons.tsx`).
  The Gyro key turns tilting on and off. Pages open on the display with Close;
  Back closes a page first.
- **Settings.** Motion follows the system's reduced-motion setting until the
  visitor changes it. Gyro (`tilt.ts`) follows Motion until the visitor chooses.
  Sound (`src/flight/sound.ts`) is off until turned on, is made in the browser
  (no audio files), and goes silent when the tab is hidden. `settings.ts` lists
  all three for the console's switches. Every choice is remembered. Quality (`quality.ts`) moves down or up
  a level with the frame rate, dropping effects before sharpness; phones start
  one level down and load the phone copy of every file.
- **Social images.** Each page's preview is its real cockpit view with its
  name set over it (`src/og/card.tsx`). After changing a world, rebuild, serve
  `out/`, and run `node scripts/capture-social.mjs <url>` to capture the views
  again; it waits for each world's files before capturing.
- **Cockpit model.** `scripts/build-cockpit.mjs` (or `build-assets.mjs cockpit`)
  builds the two `.glb` files in `public/models/` from `assets-src/`. Its CC BY
  4.0 credit is in `ASSETS.md` and under Credits on the site.

## Deploy

`netlify.toml` builds with `npm run build` and publishes `out/`. Work happens on
a branch; pushing to `main` updates the live site.
