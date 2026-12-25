/**
 * The journey: the ordered stops of the flight. Built from the registry, so the
 * scroll length, star map, URLs, page titles and text version never keep their
 * own lists.
 */
import { activeCategories, categoryPath, getCategory, getProject, projectPath, projectsIn } from "./projects";
import { founder } from "./site";
import type { CategoryId } from "./types";

export type StopScene = "home" | "planet" | "project" | "sun" | "blackhole";

export interface Stop {
  /** Unique key; also the anchor old /tour/#key links point at. */
  key: string;
  label: string;
  /** The URL that opens the flight at this stop. */
  href: string;
  scene: StopScene;
  /** The planet this stop belongs to, for planet and project stops. */
  category?: CategoryId;
  /** The project slug, for project stops. */
  project?: string;
  /** A short line for the dashboard: the proof label and stage, or the planet's number. */
  detail?: string;
  /** Its color on the ship's displays: its planet's, or its own in space. */
  color: string;
}

export const HOME_KEY = "launch";
export const SUN_KEY = "derrick";
export const BLACK_HOLE_KEY = "black-hole";
/** The element id of a stop's details. */
export const detailsId = (stop: string) => `details-${stop}`;

export function journey(): Stop[] {
  const stops: Stop[] = [{ key: HOME_KEY, label: "Home", href: "/", scene: "home", color: "#9ce8dd" }];
  for (const c of activeCategories()) {
    stops.push({ key: c.id, label: c.name, href: categoryPath(c.id), scene: "planet", category: c.id, detail: `Planet ${c.order}`, color: c.color });
    for (const p of projectsIn(c.id)) {
      const detail = `${p.proofType} · ${p.stage}`;
      stops.push({ key: p.slug, label: p.title, href: projectPath(p), scene: "project", category: c.id, project: p.slug, detail, color: c.color });
    }
  }
  stops.push({ key: SUN_KEY, label: "About Derrick", href: "/about/", scene: "sun", color: "#ffd07a" });
  // The black hole has no page of its own: it is the far end of the sun's.
  stops.push({ key: BLACK_HOLE_KEY, label: "Black hole", href: `/about/#${BLACK_HOLE_KEY}`, scene: "blackhole", color: "#ffb48a" });
  return stops;
}

/** The stop a URL opens at: its hash first (old /tour/#key links), then its path. Home if neither matches. */
export function stopForLocation(pathname: string, hash: string, stops: Stop[]): Stop {
  const key = decodeURIComponent(hash.replace(/^#/, ""));
  const byKey = key ? stops.find((s) => s.key === key) : undefined;
  if (byKey) return byKey;
  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  return stops.find((s) => s.href === path) ?? stops[0];
}

/** The page title for a stop, without the site name. Pages and the flight both use it. */
export function stopTitle(stop: Stop): string | null {
  if (stop.scene === "project" && stop.category && stop.project) {
    const p = getProject(stop.category, stop.project);
    if (p) return `${p.title} · ${p.proofType}`;
  }
  if (stop.scene === "planet" && stop.category) return getCategory(stop.category).name;
  if (stop.scene === "sun" || stop.scene === "blackhole") return `About ${founder.name}`;
  return null;
}

/** The full document title, as the layout's metadata template writes it. */
export function documentTitle(stop: Stop, siteName: string): string {
  const title = stopTitle(stop);
  return title ? `${title} · ${siteName}` : `${founder.name} · ${siteName}`;
}
