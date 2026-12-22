/**
 * Quality levels: one is picked at the start, and the flight steps down a
 * level if frames drop. Phones get fewer particles and lighter effects, not a
 * different journey.
 */
export type QualityLevel = "high" | "medium" | "low";

export const qualitySettings = {
  high: { maxPixelRatio: 1.75, effects: true, particles: 1 },
  medium: { maxPixelRatio: 1.25, effects: false, particles: 0.7 },
  low: { maxPixelRatio: 1, effects: false, particles: 0.45 },
} as const satisfies Record<QualityLevel, { maxPixelRatio: number; effects: boolean; particles: number }>;

/** The cockpit model is chosen once, by the starting level: swapping it mid-flight would show. */
export function cockpitModel(start: QualityLevel) {
  return start === "low" ? "/models/cockpit-low.glb" : "/models/cockpit-high.glb";
}

export function pickQuality(): QualityLevel {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return coarse || memory <= 4 ? "low" : "high";
}

export function lowerQuality(level: QualityLevel): QualityLevel {
  return level === "high" ? "medium" : "low";
}
