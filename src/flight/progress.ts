/**
 * Loading progress of the 3D scene, shared with the title screen so it can
 * show the ship's systems coming online. Real asset progress, not a timer.
 */
let percent = 0;
const listeners = new Set<() => void>();

export function setLoadProgress(value: number) {
  percent = value;
  listeners.forEach((l) => l());
}

export function getLoadProgress() {
  return percent;
}

export function subscribeLoadProgress(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
