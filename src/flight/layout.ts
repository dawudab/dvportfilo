import { Vector3 } from "three";
import { getCategory } from "@/content/projects";
import type { CategoryId } from "@/content/types";
import { SUN_DIRECTION } from "./palette";

/**
 * Where everything sits in space. The ship starts at the system's edge with
 * the sun far ahead; planets lie along the way in category order, alternating
 * sides; the black hole lies beyond the sun. Units are arbitrary but shared by
 * every space object.
 */
export const UP = new Vector3(0, 1, 0);
const AHEAD = SUN_DIRECTION;
/** Screen-left as seen from the start. */
const SIDE = new Vector3().crossVectors(UP, AHEAD).normalize();

const PLANET_SPACING = 22000;

export const SUN_POSITION = AHEAD.clone().multiplyScalar(PLANET_SPACING * 6);
/** The sun's glow, sized to look the same from the start as Phase A's. */
export const SUN_SIZE = SUN_POSITION.length() * 0.28;

export const BLACK_HOLE_POSITION = SUN_POSITION.clone()
  .addScaledVector(SIDE, -30000)
  .addScaledVector(AHEAD, 16000)
  .addScaledVector(UP, 2500);

export function planetPosition(category: CategoryId): Vector3 {
  const order = getCategory(category).order;
  const side = order % 2 ? 1 : -1;
  return AHEAD.clone()
    .multiplyScalar(PLANET_SPACING * order)
    .addScaledVector(SIDE, 4500 * side)
    .addScaledVector(UP, -500 * side);
}

/** The direction sunlight travels to reach a point: what lights it. */
export function towardSun(point: Vector3) {
  return SUN_POSITION.clone().sub(point).normalize();
}
