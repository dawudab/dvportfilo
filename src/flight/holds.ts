import type { Stop } from "@/content/journey";
import type { CategoryId } from "@/content/types";
import list from "./assets.json";

/**
 * Waiting for worlds. A world whose files are still loading holds the ship
 * deep in its clouds, on the side it came from, so a half-built world never
 * shows. Kept apart from the loaders so the page's controller can hold the
 * ship (and its text) before the 3D has even started.
 */

export type WorldSpan = { category: CategoryId; from: number; to: number; down: number; up: number };

/**
 * Where each world's surface is needed: from the approach to its planet
 * (`from`) until the ship has left it (`to`). The ship is on the surface
 * between `down` and `up`, where the track switches scenes inside the clouds
 * (track.ts: entry, departure).
 */
export function worldSpans(stops: Stop[]) {
  const spans: WorldSpan[] = [];
  stops.forEach((stop, i) => {
    if (stop.scene !== "planet" || !stop.category) return;
    let end = i;
    while (stops[end + 1]?.category === stop.category) end++;
    spans.push({ category: stop.category, from: i - 0.6, to: end + 1.05, down: i + 0.5, up: end + 0.5 });
  });
  return spans;
}

/** How far from the switch, in flight positions, the ship waits: where the clouds are thickest. */
const CLOUD_WAIT = 0.02;

const ready = new Set<CategoryId>();
/** Set by the loaders as a world's files arrive and are freed. */
export function setWorldReady(world: CategoryId, isReady: boolean) {
  if (isReady) ready.add(world);
  else ready.delete(world);
}
/** A world with no files is always ready. */
export const worldReady = (world: CategoryId) => !(world in list.worlds) || ready.has(world);

let last = 0;
/** The flight position `f`, held in the clouds above any world not ready. */
export function holdInClouds(f: number, spans: WorldSpan[]) {
  for (const s of spans) {
    if (worldReady(s.category) || f <= s.down - CLOUD_WAIT || f >= s.up + CLOUD_WAIT) continue;
    f = last >= s.up + CLOUD_WAIT ? s.up + CLOUD_WAIT : s.down - CLOUD_WAIT;
  }
  last = f;
  return f;
}
