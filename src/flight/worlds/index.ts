import type { CategoryId } from "@/content/types";
import { clientSystems } from "./client-systems";
import { conceptLab } from "./concept-lab";
import { creativeGames } from "./creative-games";
import { partnerships } from "./partnerships";
import { toolsProducts } from "./tools-products";
import type { World } from "./types";

/** One world per planet, so a category without its world fails the build. */
export const worlds: Record<CategoryId, World> = {
  "client-systems": clientSystems,
  "tools-products": toolsProducts,
  "creative-games": creativeGames,
  "concept-lab": conceptLab,
  partnerships,
};
