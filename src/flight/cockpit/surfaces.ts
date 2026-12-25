import { type Object3D, type PerspectiveCamera, Vector3 } from "three";
import definition from "./definition.json";
import { plateMatrix, surfaces } from "./layout";

type Point = [number, number];

/**
 * Places the page's text and controls on the console, on desktop. Each
 * surface's four corners are projected to the screen every frame, and each
 * element marked `data-surface="<name>"` gets a CSS matrix3d that maps it onto
 * them. An element is laid out at its surface's true proportions, a fixed
 * number of CSS pixels to the meter, so nothing reflows as the view changes.
 */
export function createSurfaces() {
  const { density } = definition.console;
  const placed = surfaces.flatMap(({ name, plate, area: { x, y, width, height } }) => {
    const elements = [...document.querySelectorAll<HTMLElement>(`[data-surface="${name}"]`)];
    if (!elements.length) return [];
    const box = [Math.round(width * density), Math.round(height * density)] as const;
    for (const el of elements) {
      el.style.width = `${box[0]}px`;
      el.style.height = `${box[1]}px`;
    }
    const matrix = plateMatrix(plate);
    const [w, h] = [width / 2, height / 2];
    const corners = [[-w, h], [w, h], [w, -h], [-w, -h]].map(([dx, dy]) => new Vector3(x + dx, y + dy, 0).applyMatrix4(matrix));
    return [{ elements, box, corners, last: "" }];
  });
  const corner = new Vector3();

  /** `console` is the object the console hangs in: the pilot's space. */
  return (console: Object3D, camera: PerspectiveCamera, width: number, height: number) => {
    console.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    for (const surface of placed) {
      const quad = surface.corners.map((c): Point => {
        corner.copy(c).applyMatrix4(console.matrixWorld).project(camera);
        return [((corner.x + 1) / 2) * width, ((1 - corner.y) / 2) * height];
      });
      const matrix = quadMatrix(quad, ...surface.box);
      if (surface.last === matrix) continue;
      surface.last = matrix;
      for (const el of surface.elements) el.style.transform = matrix;
    }
  };
}

/** Takes the page off the console, for the phone layouts, which lay it out themselves. */
export function clearSurfaces() {
  for (const el of document.querySelectorAll<HTMLElement>("[data-surface]")) {
    el.style.removeProperty("width");
    el.style.removeProperty("height");
    el.style.removeProperty("transform");
  }
}

/** The CSS matrix3d that maps a w×h box, from its top-left corner, onto four points. */
function quadMatrix([p0, p1, p2, p3]: Point[], w: number, h: number) {
  // The projective map from the unit square to the four points (Heckbert, 1989).
  const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], dx3 = p0[0] - p1[0] + p2[0] - p3[0];
  const dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1], dy3 = p0[1] - p1[1] + p2[1] - p3[1];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const k = (dx1 * dy3 - dx3 * dy1) / det;
  const a = p1[0] - p0[0] + g * p1[0], b = p3[0] - p0[0] + k * p3[0];
  const d = p1[1] - p0[1] + g * p1[1], e = p3[1] - p0[1] + k * p3[1];
  const m = [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, p0[0], p0[1], 0, 1];
  return `matrix3d(${m.map((v) => +v.toPrecision(6)).join(",")})`;
}
