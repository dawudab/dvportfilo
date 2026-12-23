/**
 * Site-wide copy: founder, contact, Vega.
 * Never replace missing content with plausible-sounding copy.
 */

export const site = {
  name: "DV Labs Flight Deck",
  studio: "DV Labs",
  description:
    "The portfolio of Derrick Parker Jr., founder of DV Labs. Software, creative tools and interactive experiences, with a real project one click away.",
};

export const founder = {
  name: "Derrick Parker Jr.",
  role: "Founder of DV Labs",
  /** Approved intro line (owner approved 22 Dec 2026). */
  intro: {
    headline: "I’m Derrick Parker Jr., founder of DV Labs.",
    body: "I build software, creative tools, and interactive experiences. Start with a real project, or fly through the work.",
  },
  // Interim bio from the 3D brief (22 Dec 2026). Replace with Derrick's official bio when he sends it.
  bio: [
    "Derrick Parker Jr. is the founder of DV Labs, a software and automation studio in Atlanta. He builds software, creative tools and interactive experiences, from customer portals and storefronts to games and working demos you can try for yourself.",
    "DV Labs calls its approach human-guided intelligence. Software helps draft, sort and check the work. People set the goal, review the important decisions and decide what goes live.",
    "Derrick is also Lead Marketer, Research & Development at DevBrief, which turns code changes into updates anyone can follow.",
  ],
};

export const contact = {
  email: "talentxhype@gmail.com",
  phoneDisplay: "(404) 823-9960",
  phoneHref: "tel:+14048239960",
};

export const vega = {
  name: "Vega",
  /** May change later; keep the label in one place. */
  role: "DV Labs’ AI receptionist",
};

/**
 * How the work gets built. Quoted from the public "DV Systems Method"
 * on dvlabs.app (checked 22 Dec 2026).
 */
export const method = {
  title: "The DV Systems Method",
  summary:
    "A repeatable way of working — so the outcome depends on process, not improvisation.",
  steps: [
    { name: "Discover", text: "Understand the operation and what it is actually costing you." },
    { name: "Map", text: "Document the workflow exactly as it runs today." },
    { name: "Identify", text: "Find friction, duplication and bottlenecks worth removing." },
    { name: "Architect", text: "Design the improved operating system around real work." },
    { name: "Deploy", text: "Build, configure and roll it out to customers and staff." },
    { name: "Verify", text: "Test, remediate and document limitations honestly." },
    { name: "Evolve", text: "Keep improving the system after launch." },
  ],
  sourceURL: "https://dvlabs.app/",
};

/** Third-party work the site uses and must credit (see ASSETS.md). */
export const credits = [
  {
    part: "Canopy",
    work: "Spacefighter Cockpit (Wasp Interdictor)",
    workUrl: "https://sketchfab.com/3d-models/spacefighter-cockpit-wasp-interdictor-db4aa67fe1164ec088083d7dac2d273f",
    author: "Comrade1280",
    authorUrl: "https://sketchfab.com/comrade1280",
    license: "CC BY 4.0",
    licenseUrl: "http://creativecommons.org/licenses/by/4.0/",
    changes: "Console, stick and screens removed; front bar lowered; textures compressed.",
  },
  {
    part: "Dashboard",
    work: "Spaceship Cockpit + Seat",
    workUrl: "https://sketchfab.com/3d-models/spaceship-cockpit-seat-8fe765ad88bf4da4a32e3656dfbe9133",
    author: "sparshgupta",
    authorUrl: "https://sketchfab.com/SPARSHGUPTA",
    license: "CC BY 4.0",
    licenseUrl: "http://creativecommons.org/licenses/by/4.0/",
    changes: "Seat, joysticks and side wall removed; screens replaced with live instruments; keys added; recolored, simplified and compressed.",
  },
  {
    part: "Client Systems towers",
    work: "Asian Themed Low Poly Night City Buildings",
    workUrl: "https://sketchfab.com/3d-models/asian-themed-low-poly-night-city-buildings-9f0343aff4814b758dc6e905aba5b5e0",
    author: "99.Miles",
    authorUrl: "https://sketchfab.com/99.Miles",
    license: "CC BY 4.0",
    licenseUrl: "http://creativecommons.org/licenses/by/4.0/",
    changes: "Split into separate towers, repeated, turned and tinted; flares removed; compressed.",
  },
  {
    part: "Earth",
    work: "Planet textures",
    workUrl: "https://www.solarsystemscope.com/textures/",
    author: "Solar System Scope",
    authorUrl: "https://www.solarsystemscope.com/",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    changes: "Day, night and cloud maps resized and compressed.",
  },
];
