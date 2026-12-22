/**
 * The journey: the ordered stops of the flight. Built from the registry, so the
 * tour, star map, progress gauge and scene never keep their own lists.
 */
import { activeCategories, categoryPath, projectPath, projectsIn } from "./projects";
import type { CategoryId } from "./types";

export type StopScene = "home" | "planet" | "project" | "sun" | "blackhole";

export interface Stop {
  /** Unique key; also the anchor id on /tour/. */
  key: string;
  label: string;
  /** Short label for the progress gauge. */
  short: string;
  /** Canonical page for this stop. */
  href: string;
  scene: StopScene;
  /** Depth in the star map (0 = top level). */
  depth: 0 | 1;
  /** The planet this stop belongs to, for planet and project stops. */
  category?: CategoryId;
  /** The project slug, for project stops. */
  project?: string;
}

export const HOME_KEY = "launch";
export const SUN_KEY = "derrick";
export const BLACK_HOLE_KEY = "black-hole";

export function journey(): Stop[] {
  const stops: Stop[] = [
    { key: HOME_KEY, label: "Mission Control", short: "Home", href: "/", scene: "home", depth: 0 },
  ];
  for (const c of activeCategories()) {
    stops.push({ key: c.id, label: c.name, short: c.name, href: categoryPath(c.id), scene: "planet", depth: 0, category: c.id });
    for (const p of projectsIn(c.id)) {
      stops.push({ key: p.slug, label: p.title, short: p.title, href: projectPath(p), scene: "project", depth: 1, category: c.id, project: p.slug });
    }
  }
  stops.push({ key: SUN_KEY, label: "The sun · About Derrick", short: "Derrick", href: "/about/", scene: "sun", depth: 0 });
  stops.push({
    key: BLACK_HOLE_KEY,
    label: "Black hole · Return home",
    short: "Return",
    href: "/tour/#black-hole",
    scene: "blackhole",
    depth: 0,
  });
  return stops;
}

/** Which stop a pathname represents, or null for off-route pages (e.g. the index). */
export function stopForPath(pathname: string, stops: Stop[]): Stop | null {
  const p = pathname.endsWith("/") ? pathname : `${pathname}/`;
  return stops.find((s) => s.href === p) ?? null;
}
