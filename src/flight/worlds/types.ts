import type { ComponentType } from "react";
import type { Vector3 } from "three";
import type { Project } from "@/content/types";
import type { PlanetLook } from "../space/Planet";
import type { WorldAssets } from "./assets";

type Vec3 = [number, number, number];

/** Where the ship hovers to look at a landmark, in the world's own space: `lookAt` frames it beside the desktop window text, `lookAtCentered` in the middle of the phone view. */
export type HoverView = { position: Vec3; lookAt: Vec3; lookAtCentered: Vec3 };

/** One planet's world: how it looks from space, and its surface. */
export type World = {
  /** `nebula`: the glow the galaxy behind takes on near it (color and strength). */
  planet: { look: PlanetLook; radius: number; nebula: [number, number, number, number] };
  /** The surface. `detail` scales how many small things it draws, by quality level; `assets` are the world's loaded files. */
  Surface: ComponentType<{ projects: Project[]; detail: number; assets: WorldAssets }>;
  /** The picture's exposure on the surface, set once for the world (space uses SPACE_EXPOSURE). */
  exposure: number;
  /** The direction of the world's sun, for the cockpit's light. */
  sun: Vector3;
  /** The ship's hover position beside each landmark, in registry order. */
  hoverViews: HoverView[];
  /** The way down: from the clouds to the first landmark. */
  entryPath: Vec3[];
  /** The way on from the first landmark to the second, where there is one. */
  crossPath?: Vec3[];
  /** The way up: from the last landmark into the clouds. */
  exitPath: Vec3[];
};
