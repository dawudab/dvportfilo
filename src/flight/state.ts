/**
 * The one flight state. The controller writes it from the page scroll; the 3D
 * scene reads it every frame. Values that the page's controls show (star map,
 * highlighted landmark, scene ready) notify their subscribers when they change.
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
};

type Shared = {
  /** The star map hologram is open. */
  starMap: boolean;
  /** The project whose landmark is lit by a hovered or focused link. */
  highlight: string | null;
};

let shared: Shared = { starMap: false, highlight: null };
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

/** Asks the flight to fly to a stop, by key: used by planets and landmarks selected in the 3D view. */
export function requestFly(key: string) {
  window.dispatchEvent(new CustomEvent("dv:fly", { detail: key }));
}
