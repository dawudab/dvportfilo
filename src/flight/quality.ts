/**
 * Quality levels, chosen once at the start. Phones get lighter assets and
 * effects, not a different journey.
 */
export type QualityLevel = "high" | "low";

export const qualitySettings = {
  high: { cockpitModel: "/models/cockpit-high.glb", maxPixelRatio: 1.75 },
  low: { cockpitModel: "/models/cockpit-low.glb", maxPixelRatio: 1.25 },
} as const satisfies Record<QualityLevel, { cockpitModel: string; maxPixelRatio: number }>;

export function pickQuality(): QualityLevel {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return coarse || memory <= 4 ? "low" : "high";
}
