import type { Category, CategoryId, Project } from "./types";

/**
 * THE project registry. One source for the plain index and the flight.
 *
 * Rules (from the brief):
 * - Only entries with `ownerApproval: true` are built into the site.
 * - `checkedOn` records when the URLs were opened. A working URL is not proof
 *   that a build or result shipped.
 * - No invented metrics, testimonials, clients or results. Copy here is taken
 *   from public DV Labs pages unless marked [NEEDS CONTENT].
 *
 * To add a project: append an entry, set ownerApproval to true once Derrick
 * approves it, and its planet, index card and page appear automatically.
 */

export const categories: Category[] = [
  {
    id: "client-systems",
    name: "Client Systems",
    purpose: "Software DV Labs has built for real businesses.",
    order: 1,
    color: "#8fc4ff",
  },
  {
    id: "tools-products",
    name: "Tools & Products",
    purpose: "DV software and reusable workflows you can try.",
    order: 2,
    color: "#ffb07c",
  },
  {
    id: "creative-games",
    name: "Creative & Games",
    purpose: "Interactive demos and games.",
    order: 3,
    color: "#a5e08f",
  },
  {
    id: "concept-lab",
    name: "Concept Lab",
    purpose: "Ideas and white-label explorations, open for discussion.",
    order: 4,
    color: "#8fdcea",
  },
  {
    id: "partnerships",
    name: "Partnerships",
    purpose: "Where Derrick works with other teams.",
    order: 5,
    color: "#bfc3ff",
  },
];

const allProjects: Project[] = [
  {
    id: "mpk-fitness-club",
    slug: "mpk-fitness-club",
    category: "client-systems",
    title: "MPK Fitness Club",
    stage: "Live",
    audience:
      "MPK Fitness Club, a private gym in Monterey Park, California, and the people trying to join, book a session or get an answer.",
    // Quoted from the public DV Labs case study.
    problem:
      "Member inquiries, trainer discovery, scheduling, day-pass access, and customer information each lived as a separate step. Interested people had to jump between channels to get a simple answer or book time.",
    summary: "A connected member portal inside the club’s own website.",
    whatBuilt:
      "A mobile-optimized member portal embedded directly into the existing MPK Fitness Club website, so the club kept its site while gaining a connected member experience behind one entry point.",
    capabilities: [
      "QR membership access",
      "Text Me and Request Info inquiry pathways",
      "Find My Trainer and a trainer-matching quiz",
      "Book a Session scheduling pathway",
      "$8 Day Pass workflow",
      "Customer profiles, login and Google sign-in",
      "Moderator dashboard for staff",
      "English and Spanish",
      "Headphone-guided tour",
    ],
    artifact: {
      kind: "image",
      src: "/projects/mpk-fitness-club/homepage-2026-12-22.jpg",
      alt: "The MPK Fitness Club homepage. A heading asks “What brings you in today?” above a grid of options including Gym membership, Personal training, Boxing & MMA and Free session, with a “Take a guided tour” button.",
      width: 1280,
      height: 800,
      caption: "Public homepage of mpkfitness.club, captured 22 December 2026.",
    },
    proofType: "Client case study",
    proofURL: "https://dvlabs.app/case-studies/mpk-fitness-club",
    launchURL: "https://mpkfitness.club/",
    cta: {
      label: "Read case study",
      href: "https://dvlabs.app/case-studies/mpk-fitness-club",
      external: true,
    },
    status: "published",
    checkedOn: "2026-12-22",
    ownerApproval: true,
  },

  // The six below were chosen by the site owner in the 3D brief (22 Dec 2026).
  // Descriptions are the brief's, checked against each public page that day.
  {
    id: "dv-labs",
    slug: "dv-labs",
    category: "tools-products",
    title: "DV Labs",
    stage: "Live",
    summary: "Derrick’s software and automation studio in Atlanta.",
    whatBuilt:
      "Derrick’s software and automation studio in Atlanta. It builds booking systems, customer portals, storefronts, and custom apps for businesses.",
    artifact: {
      kind: "image",
      src: "/projects/dv-labs/homepage-2026-12-22.jpg",
      alt: "The DV Labs homepage. The heading reads “Software built around the work.” beside a ray-traced copper knot, with buttons to try a working demo or talk through a project.",
      width: 1280,
      height: 800,
      caption: "Public homepage of dvlabs.app, captured 22 December 2026.",
    },
    proofType: "Product",
    proofURL: "https://dvlabs.app/",
    cta: { label: "Visit DV Labs", href: "https://dvlabs.app/", external: true },
    status: "published",
    checkedOn: "2026-12-22",
    ownerApproval: true,
  },
  {
    id: "praxis",
    slug: "praxis",
    category: "tools-products",
    title: "Praxis",
    stage: "Beta",
    summary: "Read, discuss, review and publish books in one place.",
    whatBuilt: "DV Publishing Suite for reading, discussing, reviewing, and publishing books and manuscripts.",
    artifact: {
      kind: "image",
      src: "/projects/praxis/homepage-2026-12-22.jpg",
      alt: "The Praxis homepage by DV Publishing. The heading reads “Give every book a better journey, from first page to finished release.” with buttons to explore the apps or try a book companion.",
      width: 1280,
      height: 800,
      caption: "Public homepage of praxis.dvlabs.app, captured 22 December 2026.",
    },
    proofType: "Product",
    proofURL: "https://praxis.dvlabs.app/",
    cta: { label: "Open Praxis", href: "https://praxis.dvlabs.app/", external: true },
    status: "published",
    checkedOn: "2026-12-22",
    ownerApproval: true,
  },
  {
    id: "rookwild",
    slug: "rookwild",
    category: "creative-games",
    title: "Rookwild",
    stage: "Playable browser build",
    summary: "A living-world adventure you can play in the browser.",
    whatBuilt: "A living-world adventure. Try its current movement, crafting, and combat loop.",
    artifact: {
      kind: "image",
      src: "/projects/rookwild/browser-build-2026-12-22.jpg",
      alt: "Rookwild in a browser: a top-down pixel-art town square at Bramble Crossing, with timber cottages, a forge and a mill, townspeople gathered in the square, and a tool bar along the bottom.",
      width: 1280,
      height: 800,
      caption: "Rookwild’s playable browser build at rookwild.dvlabs.app, captured 22 December 2026.",
    },
    proofType: "Tryable demo",
    proofURL: "https://rookwild.dvlabs.app/rookwild/index.html",
    cta: { label: "Play in the browser", href: "https://rookwild.dvlabs.app/rookwild/index.html", external: true },
    status: "published",
    checkedOn: "2026-12-22",
    ownerApproval: true,
  },
  {
    id: "matterline",
    slug: "matterline",
    category: "concept-lab",
    title: "Matterline",
    stage: "Guided demo",
    summary: "A client portal and attorney workspace that share one record.",
    whatBuilt: "A client portal and attorney review workspace connected by one matter-linked record.",
    artifact: {
      kind: "image",
      src: "/projects/matterline/guided-demo-2026-12-22.jpg",
      alt: "The Matterline guided demo, step 1 of 6. A sample client portal for an employment agreement review shows a greeting, verified updates from the legal team, matter progress and an upcoming consultation.",
      width: 1280,
      height: 800,
      caption: "Matterline guided demo at dvlabs.app, with a fictional sample matter, captured 22 December 2026.",
    },
    proofType: "Tryable demo",
    proofURL: "https://dvlabs.app/demos?tour=1#matterline-experience",
    cta: { label: "Try the guided demo", href: "https://dvlabs.app/demos?tour=1#matterline-experience", external: true },
    status: "published",
    checkedOn: "2026-12-22",
    ownerApproval: true,
  },
  {
    id: "afterhop",
    slug: "afterhop",
    category: "concept-lab",
    title: "Afterhop",
    stage: "Prototype",
    summary: "A prototype for passing event crew updates between nearby phones.",
    whatBuilt:
      "Explores passing short, non-urgent event crew updates between nearby phones. Delivery is not guaranteed and testing on real devices is still pending.",
    artifact: {
      kind: "image",
      src: "/projects/afterhop/concept-page-2026-12-22.jpg",
      alt: "The Afterhop concept page. The heading reads “Short event handoffs, carried to a later encounter.” beside an illustrative route from a sender phone, through a possible relay, to a recipient.",
      width: 1280,
      height: 800,
      caption: "Afterhop concept page at dvlabs.app, captured 22 December 2026.",
    },
    proofType: "Concept",
    proofURL: "https://dvlabs.app/demos/afterhop",
    cta: { label: "See the concept", href: "https://dvlabs.app/demos/afterhop", external: true },
    status: "published",
    checkedOn: "2026-12-22",
    ownerApproval: true,
  },
  {
    id: "devbrief",
    slug: "devbrief",
    category: "partnerships",
    title: "DevBrief",
    stage: "30-day pilot",
    // A role, not something Derrick built. DevBrief's site doesn't name him, so its link is not shown as proof of the role.
    role: "Lead Marketer, Research & Development",
    summary: "Turns code changes into client-ready updates.",
    whatBuilt: "Turns GitHub code changes into plain-English, client-ready updates.",
    artifact: {
      kind: "image",
      src: "/projects/devbrief/homepage-2026-12-22.jpg",
      alt: "The DevBrief homepage. The heading reads “Turn code changes into client-ready updates.” above an interactive pixel-art story set in a coffee shop.",
      width: 1280,
      height: 800,
      caption: "Public homepage of devbrief.app, captured 22 December 2026.",
    },
    proofType: "Role",
    proofURL: "https://devbrief.app/",
    cta: { label: "Visit DevBrief", href: "https://devbrief.app/", external: true },
    status: "published",
    checkedOn: "2026-12-22",
    ownerApproval: true,
  },
];

/** Projects that may appear on the site. */
export const projects: Project[] = allProjects.filter((p) => p.ownerApproval);

export function getCategory(id: CategoryId): Category {
  const c = categories.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown category ${id}`);
  return c;
}

export function projectsIn(id: CategoryId): Project[] {
  return projects.filter((p) => p.category === id);
}

/** Planets that have at least one approved project, in flight order. */
export function activeCategories(): Category[] {
  return categories
    .filter((c) => projectsIn(c.id).length > 0)
    .sort((a, b) => a.order - b.order);
}

export function getProject(category: string, slug: string): Project | undefined {
  return projects.find((p) => p.category === category && p.slug === slug);
}

export function projectPath(p: Project): string {
  return `/${p.category}/${p.slug}/`;
}

export function categoryPath(id: CategoryId): string {
  return `/${id}/`;
}

/** Format an ISO date for display, without time-zone drift. */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  return `${d} ${months[m - 1]} ${y}`;
}
