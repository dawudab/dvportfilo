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
  },
  {
    id: "tools-products",
    name: "Tools & Products",
    purpose: "DV software and reusable workflows you can try.",
    order: 2,
  },
  {
    id: "creative-games",
    name: "Creative & Games",
    purpose: "Interactive demos and games.",
    order: 3,
  },
  {
    id: "concept-lab",
    name: "Concept Lab",
    purpose: "Ideas and white-label explorations, open for discussion.",
    order: 4,
  },
];

const allProjects: Project[] = [
  {
    id: "mpk-fitness-club",
    slug: "mpk-fitness-club",
    category: "client-systems",
    title: "MPK Fitness Club",
    audience:
      "MPK Fitness Club, a private gym in Monterey Park, California, and the people trying to join, book a session or get an answer.",
    // Quoted from the public DV Labs case study.
    problem:
      "Member inquiries, trainer discovery, scheduling, day-pass access, and customer information each lived as a separate step. Interested people had to jump between channels to get a simple answer or book time.",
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
