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
  planet's surface is one file in `src/flight/worlds/`, sharing the sky and fog
  in `atmosphere.tsx` and the landmark behaviour in `Landmark.tsx`. A new
  category needs its registry entries, one world file and its images.
- **Cockpit.** `src/flight/cockpit/`: the model, the live dashboard screens
  (destination, proof label and stage, speed, heading, system map), the glass
  and the star-map hologram. `definition.json` is its one description: the
  eye, the lean toward the dashboard, the keys and the surfaces that carry
  text. All text is real HTML in `src/ui/`, placed on those surfaces in true
  perspective by `surfaces.ts`: each stop's text on the window glass, a label
  on each dashboard key, and the main screen's pages (a stop's details,
  Contact, Star map, Credits).
- **Dashboard controls.** `src/ui/controls.ts` lists them. A new control needs
  one entry there and one named position under `keys.at` in
  `definition.json`; the build adds its key, and the HTML, tab order and text
  version follow. `src/flight/state.ts` holds the one screen `page` and where
  the pilot looks (`look`). On phones a Dash key looks down, and the other
  keys sit on the main screen as a grid.
- **Settings.** Motion follows the system's reduced-motion setting until the
  visitor changes it. Sound (`src/flight/sound.ts`) is off until turned on,
  is made in the browser (no audio files), and goes silent when the tab is
  hidden. Both choices are remembered. Quality drops a level if frames drop;
  touch devices start at the lowest level.
- **Social images.** Each page's preview is its real cockpit view with its
  name set over it (`src/og/card.tsx`). After changing a world, rebuild, serve
  `out/`, and run `node scripts/capture-social.mjs` to capture the views again.
- **Cockpit model.** `scripts/build-cockpit.mjs` builds the two `.glb` files in
  `public/models/` from `assets-src/`. Its CC BY 4.0 credit is in `ASSETS.md`
  and under Credits on the site.

## Deploy

`netlify.toml` builds with `npm run build` and publishes `out/`. Work happens on
a branch; pushing to `main` updates the live site.
