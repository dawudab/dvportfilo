import type { StopScene } from "@/content/journey";

/**
 * Camera timing, defined once. Scroll distances are in screen heights: each
 * stop holds still for its dwell, then the leg to the next stop plays out.
 * A longer dwell is what eases the ship into a stop.
 */
export const DWELL: Record<StopScene, number> = {
  home: 0.8,
  planet: 0.8,
  project: 1,
  sun: 1,
  blackhole: 0.6,
};

/** The leg from one kind of stop to the next. */
export function legLength(from: StopScene, to: StopScene): number {
  if (from === "home") return 3.2;
  if (from === "planet") return 4; // entry: down through the clouds to the first landmark
  if (from === "project" && to === "project") return 2.4;
  if (from === "project") return 3.6; // departure, then the crossing
  if (from === "sun") return 2.6;
  return 0;
}

/** Past the black hole stop: the fall that ends the journey. */
export const FALL = 1.2;

export const LAUNCH = {
  /** Seconds from "Begin" to drifting under way. */
  duration: 6.5,
  /** The ship starts moving once its instruments are awake. */
  departAt: 2.2,
  /** How far along the first leg the launch leaves the ship. */
  endsAt: 0.3,
  /** A scroll or key press this soon after starting is the same gesture that started it, not a skip. */
  skipGrace: 0.8,
};

/**
 * The throttle's settings, slowest first. `pace` scales how fast the ship
 * flies to a chosen stop and how closely it follows the scroll.
 */
export const SPEEDS = [
  { label: "Slow", pace: 0.55 },
  { label: "Cruise", pace: 1 },
  { label: "Fast", pace: 1.8 },
] as const;

/** Flying to a chosen destination: seconds, from the number of stops crossed. */
export function flyDuration(stopsCrossed: number) {
  return Math.min(4.5, Math.max(1.2, 0.9 + stopsCrossed * 0.7));
}

/** Seconds to fall into the black hole, and to wake at the start. */
export const WAKE = { fall: 2.2, rise: 1.6 };

/** Motion off: the cross-fade between still views, in seconds. */
export const STILL_FADE = 0.35;
