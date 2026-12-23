/**
 * The one flight state. The controller writes it from the page scroll; the 3D
 * scene reads it every frame. Values that the page's controls show (the screen
 * page, where the pilot looks, the highlighted landmark) notify their subscribers when they change.
 */
export const flight = {
  /** The flight position, smoothed: stop n at n, between stops in between. */
  f: 0,
  /** Flight positions per second. */
  velocity: 0,
  /** Seconds since the launch began, or -1 when not launching. */
  launch: -1,
  /** Instruments and lights: 0 = powered down, 1 = all on. */
  power: 0.15,
  /** The black hole's pull at the end of the journey, 0..1, and the wake after it. */
  wake: 0,
  /** Motion setting: off shows one finished still per stop. */
  motion: true,
  /** The dashboard key under the pointer or keyboard focus, and the one held down: lit and pressed in by the cockpit. */
  keys: { lit: null as string | null, pressed: null as string | null },
};

/** What the dashboard's main screen shows: the flight's own page, a stop's details, one opened by a key, or (on portrait screens) the keys themselves. */
export type ScreenPage = "flight" | "details" | "contact" | "starMap" | "credits" | "menu";

type Shared = {
  /** The page on the main screen. */
  page: ScreenPage;
  /** Where the pilot is looking: out of the window, or down at the dashboard. */
  look: "window" | "dash";
  /** The project whose landmark is lit by a hovered or focused link. */
  highlight: string | null;
};

let shared: Shared = { page: "flight", look: "window", highlight: null };
const listeners = new Set<() => void>();

export function getShared() {
  return shared;
}

export function setShared(patch: Partial<Shared>) {
  shared = { ...shared, ...patch };
  listeners.forEach((l) => l());
}

export function subscribeShared(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The page the main screen rests on: a stop's details while the ship is at a stop that has them, otherwise the flight. */
let resting: ScreenPage = "flight";

/** Set by the flight as the ship arrives at and leaves stops. A page opened by a key stays open. */
export function setRestingPage(page: "flight" | "details") {
  if (page === resting) return;
  const was = resting;
  resting = page;
  if (shared.page === was) setShared({ page, look: "window" });
}

/** Back to the page the screen rests on, looking out of the window. */
export function closePage() {
  setShared({ page: resting, look: "window" });
}

/** Asks the flight to fly to a stop, by key: used by planets and landmarks selected in the 3D view. */
export function requestFly(key: string) {
  window.dispatchEvent(new CustomEvent("dv:fly", { detail: key }));
}
