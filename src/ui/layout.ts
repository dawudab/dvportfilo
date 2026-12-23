/**
 * The one layout choice, by the space available:
 * - desktop: the cockpit, with text on the window and keys on the dashboard;
 * - upright: the view above, the ship screen below (phones, upright tablets);
 * - sideways: the view on the left, the ship screen on the right (short, wide screens).
 * It is set on <html data-layout> before first paint, so the page's styles
 * and the 3D scene follow the same value.
 */
export type Layout = "desktop" | "upright" | "sideways";

/** Self-contained: it is also inlined, as source, into the boot script. */
export function chooseLayout(width: number, height: number): Layout {
  // Below this height the dashboard's keys would be too small to tap.
  if (width < height) return "upright";
  return height >= 560 ? "desktop" : "sideways";
}

/** Sets the layout on the page; run by the boot script before first paint, then on every resize. */
export const layoutScript = `document.documentElement.dataset.layout=(${chooseLayout.toString()})(innerWidth,innerHeight)`;

export function getLayout(): Layout {
  if (typeof document === "undefined") return "desktop";
  return (document.documentElement.dataset.layout as Layout | undefined) ?? "desktop";
}

const listeners = new Set<() => void>();

function update() {
  const next = chooseLayout(window.innerWidth, window.innerHeight);
  if (next === getLayout()) return;
  document.documentElement.dataset.layout = next;
  listeners.forEach((l) => l());
}

export function subscribeLayout(listener: () => void) {
  if (!listeners.size) window.addEventListener("resize", update);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("resize", update);
  };
}

/** Whether the cockpit's dashboard is in use: only on the desktop layout. Phones show the ship screen instead. */
export const usesDashboard = (layout: Layout) => layout === "desktop";
