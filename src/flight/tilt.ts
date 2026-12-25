import { getMotion, subscribeMotion } from "./motion";

/**
 * The Gyro setting, for phones: whether turning the phone looks around the
 * cockpit (look.ts). It follows Motion until the visitor chooses, and the
 * choice is remembered.
 */
export type Tilt = "on" | "off";
const TILT_KEY = "dv-tilt";

let choice: Tilt | null = null;
let loaded = false;
const listeners = new Set<() => void>();

export function getTilt(): Tilt {
  if (!loaded && typeof localStorage !== "undefined") {
    loaded = true;
    try {
      const saved = localStorage.getItem(TILT_KEY);
      if (saved === "on" || saved === "off") choice = saved;
    } catch {
      /* storage may be blocked: it follows Motion */
    }
  }
  return choice ?? getMotion();
}

export function setTilt(tilt: Tilt) {
  loaded = true;
  choice = tilt;
  try {
    localStorage.setItem(TILT_KEY, tilt);
  } catch {
    /* the choice still applies to this visit */
  }
  listeners.forEach((l) => l());
}

export function subscribeTilt(listener: () => void) {
  listeners.add(listener);
  const unsubscribeMotion = subscribeMotion(listener);
  return () => {
    listeners.delete(listener);
    unsubscribeMotion();
  };
}
