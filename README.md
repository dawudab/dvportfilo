# DV Labs Flight Deck

Portfolio of Derrick Parker Jr., founder of DV Labs. A pixel-art cockpit you can
fly through, with a plain project index that never requires the flight.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # static site in ./out
npm test             # end-to-end checks (needs a build; uses installed Google Chrome)
```

## Edit content

Everything visitors read comes from two files:

- `src/content/projects.ts` is the one project registry. The index, planet pages,
  project pages, star map, progress gauge and tour are all built from it. A project
  appears only when `ownerApproval: true`. Set `checkedOn` whenever you re-check
  its links. Never add metrics, testimonials or results without proof and permission.
- `src/content/site.ts` holds the founder intro, bio, contact and Vega. Missing
  copy shows as a visible `[NEEDS CONTENT: …]` marker; replace it with approved copy,
  never with filler.

Images live in `public/projects/<slug>/`.

## How it fits together

- Routes are the source of truth: `/`, `/projects/`, `/<category>/`,
  `/<category>/<slug>/`, `/about/`, `/tour/` (stops are `#anchors`).
- `src/scene/` draws the cockpit on one fixed canvas behind the page. It loads after
  the content and nothing depends on it. `flight.ts` holds where things sit for each
  scene; `controller.ts` maps the route or tour scroll to a scene and animates it.
- Motion follows the visitor's system setting until they use the Motion switch,
  which is remembered.

## Deploy

`netlify.toml` builds with `npm run build` and publishes `out/`. Not deployed yet.
