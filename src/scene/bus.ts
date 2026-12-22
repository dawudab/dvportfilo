/**
 * Tiny shared state between the page and the scene. Content and navigation
 * never wait on it: if the scene never loads, every call here is a no-op.
 */

// ---------- motion preference ----------

export type Motion = "on" | "off";
const MOTION_KEY = "dv-motion";

export function getMotion(): Motion {
  if (typeof document === "undefined") return "on";
  return document.documentElement.dataset.motion === "off" ? "off" : "on";
}

export function setMotion(m: Motion) {
  document.documentElement.dataset.motion = m;
  try {
    localStorage.setItem(MOTION_KEY, m);
  } catch {
    /* storage may be blocked; the choice still applies to this visit */
  }
  window.dispatchEvent(new Event("dv:motion"));
}

export function subscribeMotion(cb: () => void) {
  window.addEventListener("dv:motion", cb);
  return () => window.removeEventListener("dv:motion", cb);
}

/** Runs before first paint (inlined in the layout). Keep it dependency-free. */
export const motionBootScript = `try{var m=localStorage.getItem("${MOTION_KEY}");if(m!=="on"&&m!=="off"){m=matchMedia("(prefers-reduced-motion: reduce)").matches?"off":"on"}document.documentElement.dataset.motion=m}catch(e){document.documentElement.dataset.motion="on"}`;

// ---------- current location (for instruments on /tour/) ----------

export function announceStop(key: string) {
  window.dispatchEvent(new CustomEvent("dv:stop", { detail: key }));
}

export function subscribeStop(cb: (key: string) => void) {
  const h = (e: Event) => cb((e as CustomEvent<string>).detail);
  window.addEventListener("dv:stop", h);
  return () => window.removeEventListener("dv:stop", h);
}

// ---------- black hole ----------

type Player = () => Promise<void>;
let player: Player | null = null;

export function registerBlackHole(p: Player | null) {
  player = p;
}

/** Plays the black-hole finale if the scene is running with motion on. */
export async function playBlackHole(): Promise<void> {
  if (!player || getMotion() === "off") return;
  try {
    await player();
  } catch {
    /* the effect is optional */
  }
}

export const ARRIVE_FLAG = "dv-arrive-from-black-hole";
