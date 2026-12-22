import { Vector3 } from "three";

/** Every color the flight uses, defined once. */
export const palette = {
  /** DV mint: the ship's instruments and anything interactive. */
  mint: "#9ce8dd",
  /** The sun's warm light. */
  sunWarm: "#f6b78e",
  sunCore: "#fff6ea",
  space: "#020308",
} as const;

/** Where the sun sits, seen from the system's start. It lights everything in space. */
export const SUN_DIRECTION = new Vector3(-0.3, -0.06, 1).normalize();
export const SUN_DISTANCE = 12000;
