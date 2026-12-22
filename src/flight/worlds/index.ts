import type { CategoryId } from "@/content/types";
import { clientSystems } from "./client-systems";
import type { World } from "./types";

/**
 * One world per planet. Phase C adds the other three categories; then this
 * becomes a full Record<CategoryId, World> so a missing world fails the build.
 */
export const worlds: Partial<Record<CategoryId, World>> = {
  "client-systems": clientSystems,
};
