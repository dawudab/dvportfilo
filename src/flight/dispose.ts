import { useEffect } from "react";

/** Frees GPU memory held by geometries, materials and textures made in code, when they are replaced or unmounted. */
export function useDispose(...objects: ({ dispose: () => void } | null | undefined)[]) {
  useEffect(() => () => objects.forEach((o) => o?.dispose()), objects); // eslint-disable-line react-hooks/exhaustive-deps
}
