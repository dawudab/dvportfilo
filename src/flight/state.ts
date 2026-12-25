import { getLayout } from "@/ui/layout";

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
  /** The stop the ship is flying to by itself, chosen on a link or the course slider; null while the visitor flies. */
  course: null as number | null,
  /** The stop the course slider is held over, before it is let go. */
  hand: null as number | null,
  /** The dashboard key under the pointer or keyboard focus, and the one held down: lit and pressed in by the cockpit. */
  keys: { lit: null as string | null, pressed: null as string | null },
};

/** What the main display shows: the flight's own page, or a page opened over it. */
export type ScreenPage = "flight" | "details" | "contact" | "starMap" | "credits";

/** The console's plates: in front of the pilot, and one to each side. */
export type PlateName = "left" | "center" | "right";

type Shared = {
  /** The open page, or "flight" when none is. */
  page: ScreenPage;
  /** The project whose landmark is lit by a hovered or focused link. */
  highlight: string | null;
  /** The part of the console in view, however the pilot turned to it (look.ts). On desktop all of it is, so always the center. */
  facing: PlateName;
};

let shared: Shared = { page: "flight", highlight: null, facing: "center" };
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

/**
 * Opens a page. On phones it gets its own history entry: the Back button
 * closes it before it goes anywhere else.
 */
export function openPage(page: Exclude<ScreenPage, "flight">) {
  if (getLayout() !== "desktop" && shared.page === "flight") history.pushState({ page: true }, "");
  setShared({ page });
}

/** Closes the open page, taking back its history entry if it has one. */
export function closePage() {
  if (shared.page === "flight") return;
  if (history.state?.page) history.back();
  else setShared({ page: "flight" });
}

/**
 * Closes the open page without touching history: on the Back button, or when
 * a link on the page flies the ship away (its entry then stays behind as the
 * stop it was opened at). Returns whether a page was open.
 */
export function dropPage() {
  if (shared.page === "flight") return false;
  setShared({ page: "flight" });
  return true;
}

const followers = new Set<(f: number) => void>();

/** Calls `follower` with the flight position whenever it changes, for the parts of the page that move with the ship. */
export function followFlight(follower: (f: number) => void) {
  followers.add(follower);
  follower(flight.f);
  return () => void followers.delete(follower);
}

/** Tells the followers that the ship has moved: called by the controller. */
export function flightMoved() {
  followers.forEach((follower) => follower(flight.f));
}

/** Asks the flight to fly to a stop, by key: used by planets and landmarks selected in the 3D view, and the course slider. */
export function requestFly(key: string) {
  window.dispatchEvent(new CustomEvent("dv:fly", { detail: key }));
}
