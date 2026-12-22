import type { ComponentType } from "react";
import type { Vector3 } from "three";
import type { Project } from "@/content/types";
import type { PlanetLook } from "../space/Planet";

type Vec3 = [number, number, number];

/** Where the ship hovers to look at a landmark, in the world's own space. Tall screens aim straighter at it. */
export type HoverView = { position: Vec3; lookAt: Vec3; lookAtTall: Vec3 };

/** One planet's world: how it looks from space, and its surface. */
export type World = {
  planet: { look: PlanetLook; radius: number };
  /** The surface. `detail` scales how many small things it draws, by quality level. */
  Surface: ComponentType<{ projects: Project[]; detail: number }>;
  /** The direction of the world's sun, for the cockpit's light. */
  sun: Vector3;
  /** The ship's hover position beside each landmark, in registry order. */
  hoverViews: HoverView[];
  /** The way down: from the clouds to the first landmark. */
  entryPath: Vec3[];
  /** The way up: from the last landmark into the clouds. */
  exitPath: Vec3[];
};
