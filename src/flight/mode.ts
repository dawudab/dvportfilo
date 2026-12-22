/**
 * Whether the 3D flight is running. The boot script turns it on where WebGL
 * exists; the canvas turns it off if the graphics context fails or is lost,
 * and the page falls back to its plain text version.
 */
export function flightMode(): boolean {
  return document.documentElement.dataset.flight === "on";
}

export function setFlightMode(on: boolean) {
  if (on === flightMode()) return;
  if (on) document.documentElement.dataset.flight = "on";
  else delete document.documentElement.dataset.flight;
  window.dispatchEvent(new Event("dv:flight"));
}

export function subscribeFlightMode(cb: () => void) {
  window.addEventListener("dv:flight", cb);
  return () => window.removeEventListener("dv:flight", cb);
}
