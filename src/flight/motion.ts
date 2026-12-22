/**
 * The Motion setting. Off shows one finished still per stop, with a short fade
 * between them. It starts from the system's reduced-motion setting and the
 * visitor's choice is remembered.
 */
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

/**
 * Runs before first paint (inlined in the layout). Keep it dependency-free.
 * Sets the motion choice, and turns the flight on where a WebGL context can
 * really be made (the test context is released at once); without one, or
 * without JavaScript, the page stays the plain text version.
 */
export const bootScript = `try{var d=document.documentElement,m=localStorage.getItem("${MOTION_KEY}");if(m!=="on"&&m!=="off"){m=matchMedia("(prefers-reduced-motion: reduce)").matches?"off":"on"}d.dataset.motion=m}catch(e){document.documentElement.dataset.motion="on"}try{var c=document.createElement("canvas"),g=c.getContext("webgl2")||c.getContext("webgl");if(g){document.documentElement.dataset.flight="on";history.scrollRestoration="manual";var x=g.getExtension("WEBGL_lose_context");x&&x.loseContext()}}catch(e){}`;
