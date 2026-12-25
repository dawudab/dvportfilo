import { SPEEDS } from "./timing";

/**
 * The throttle: how fast the ship flies, as an index into SPEEDS. It starts at
 * Cruise, and the visitor's choice is remembered.
 */
const SPEED_KEY = "dv-speed";
export const CRUISE = 1;

let setting = CRUISE;
let loaded = false;
const listeners = new Set<() => void>();

export function getSpeed() {
  if (!loaded && typeof localStorage !== "undefined") {
    loaded = true;
    try {
      const saved = localStorage.getItem(SPEED_KEY);
      if (saved !== null && SPEEDS[Number(saved)]) setting = Number(saved);
    } catch {
      /* storage may be blocked: the ship cruises */
    }
  }
  return setting;
}

export function setSpeed(speed: number) {
  setting = speed;
  try {
    localStorage.setItem(SPEED_KEY, String(speed));
  } catch {
    /* the choice still applies to this visit */
  }
  listeners.forEach((l) => l());
}

export function subscribeSpeed(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
