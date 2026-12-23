import type { Tier } from "./worlds/assets";

/**
 * Quality levels, best first. The flight starts at one and moves down or up a
 * level by its measured frame rate. Going down drops effects and particles
 * before sharpness, and sharpness never falls below 1.25 pixels per screen
 * pixel (or the screen's own, if lower). Phones get fewer particles and
 * lighter effects, not a different journey.
 */
const levels = [
  { pixelRatio: 2, effects: true, particles: 1 },
  { pixelRatio: 2, effects: false, particles: 0.7 },
  { pixelRatio: 2, effects: false, particles: 0.45 },
  { pixelRatio: 1.6, effects: false, particles: 0.45 },
  { pixelRatio: 1.25, effects: false, particles: 0.45 },
] as const;

/** An index into the levels: 0 is the best. */
export type QualityLevel = number;

export function qualitySettings(level: QualityLevel) {
  return levels[level];
}

/** Computers start at the best level; phones and small-memory devices one down, without effects. */
export function pickQuality(): QualityLevel {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return coarse || memory <= 4 ? 1 : 0;
}

export const lowerQuality = (level: QualityLevel) => Math.min(levels.length - 1, level + 1);
export const raiseQuality = (level: QualityLevel) => Math.max(0, level - 1);

/** Which copy of each file the device loads (cockpit and worlds), chosen once by the starting level: swapping mid-flight would show. */
export function assetTier(start: QualityLevel): Tier {
  return start === 0 ? "computer" : "phone";
}

export function cockpitModel(start: QualityLevel) {
  return assetTier(start) === "computer" ? "/models/cockpit-high.glb" : "/models/cockpit-low.glb";
}
