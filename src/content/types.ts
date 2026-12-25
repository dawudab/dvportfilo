/**
 * Types for the single project registry.
 * Both the plain project index and the flight read from `projects.ts`.
 */

export type CategoryId =
  | "client-systems"
  | "tools-products"
  | "creative-games"
  | "concept-lab"
  | "partnerships";

/** The allowed proof labels. Keep them distinct; never mix. */
export type ProofType =
  | "Client case study"
  | "Tryable demo"
  | "Product"
  | "Concept"
  /** Something Derrick holds a role in, not something he built. */
  | "Role";

export interface Artifact {
  kind: "image" | "video" | "demo";
  /** Path under /public, or an absolute URL for embeds. */
  src: string;
  alt: string;
  width: number;
  height: number;
  /** Plain-language note on what the artifact shows and where it came from. */
  caption: string;
}

export interface CallToAction {
  label: string;
  href: string;
  external: boolean;
}

export interface Project {
  id: string;
  /** URL segment: /{category}/{slug}/ */
  slug: string;
  category: CategoryId;
  title: string;
  /** Its real stage, shown beside the proof label: live, beta, playable build, pilot, prototype or concept. */
  stage: string;
  /** For a Role entry: Derrick's role. */
  role?: string;
  /** Who it helps, when a public source says so. */
  audience?: string;
  /** The problem it solves, when a public source says so. */
  problem?: string;
  /** The one line shown at its stop, short enough for a phone. */
  summary: string;
  /** What was built, or for a Role entry, what the product does: the first thing in its details. */
  whatBuilt: string;
  /** Optional list of documented capabilities, quoted from public proof. */
  capabilities?: string[];
  artifact: Artifact;
  proofType: ProofType;
  /** Public page that backs the claims on this card. */
  proofURL: string;
  /** Public product or client URL, if any. Optional. */
  launchURL?: string;
  /** Exactly one call to action per project. */
  cta: CallToAction;
  /** Internal state of the entry. Not displayed as a claim. */
  status: "published" | "draft";
  /** ISO date (YYYY-MM-DD) when proofURL and launchURL were last opened and checked. */
  checkedOn: string;
  /** Only `true` entries are built into the site. */
  ownerApproval: boolean;
}

export interface Category {
  id: CategoryId;
  /** Planet name, as shown in the cockpit and index. */
  name: string;
  /** One-line purpose shown on the cockpit display. */
  purpose: string;
  /** Order in the flight. */
  order: number;
  /** Its color on the ship's displays: the star map, and the cards of the stops there. */
  color: string;
}
