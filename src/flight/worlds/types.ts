import type { ComponentType } from "react";
import type { Project } from "@/content/types";
import type { PlanetLook } from "../space/Planet";

/** Where the ship hovers to look at a landmark, in the world's own space. Tall screens aim straighter at it. */
export type HoverView = { position: [number, number, number]; lookAt: [number, number, number]; lookAtTall: [number, number, number] };

/** One planet's world: how it looks from space, and its surface. */
export type World = {
  planet: { look: PlanetLook; radius: number };
  Surface: ComponentType<{ projects: Project[] }>;
  /** The ship's hover position beside each landmark, in registry order. */
  hoverViews: HoverView[];
};
