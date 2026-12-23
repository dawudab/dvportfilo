import { type Object3D, type PerspectiveCamera, Vector3 } from "three";
import definition from "./definition.json";

type Point = [number, number];
type Corners = number[][];
type Surface = { wide: Corners; tall: Corners; box?: number[] };

/** Every surface by name: the glass and the main screen from definition.json, and each key's face. */
const SURFACES: Record<string, Surface> = (() => {
  const { window, title, screen } = definition.surfaces;
  const { y, z, depth, at, screenGrid } = definition.keys;
  const face = z - depth;
  const onLip = (x: number, width: number) => [[x + width / 2, y[1], face], [x - width / 2, y[1], face], [x - width / 2, y[0], face], [x + width / 2, y[0], face]];
  // Portrait screens: every key but "dash" is a cell of a grid on the main screen.
  const gridded = Object.keys(at).filter((name) => name !== "dash");
  const rows = Math.ceil(gridded.length / screenGrid);
  const [tl, tr, br, bl] = screen.tall;
  const at2 = (u: number, v: number) => tl.map((_, k) => (tl[k] + (tr[k] - tl[k]) * u) * (1 - v) + (bl[k] + (br[k] - bl[k]) * u) * v);
  const cell = (i: number) => {
    const [c, r] = [i % screenGrid, Math.floor(i / screenGrid)];
    const [u0, u1] = [0.04 + (c * 0.92) / screenGrid + 0.01, 0.04 + ((c + 1) * 0.92) / screenGrid - 0.01];
    const [v0, v1] = [0.06 + (r * 0.88) / rows + 0.02, 0.06 + ((r + 1) * 0.88) / rows - 0.02];
    return [at2(u0, v0), at2(u1, v0), at2(u1, v1), at2(u0, v1)];
  };
  const keys = Object.entries(at).map(([name, [x, width]]) => {
    const i = gridded.indexOf(name);
    return [`key-${name}`, { wide: onLip(x, width), tall: i < 0 ? onLip(x, width) : cell(i) }] as const;
  });
  return { window, title, screen, ...Object.fromEntries(keys) };
})();

/**
 * Places page text on the cockpit's surfaces. Each frame, every surface's
 * four corners are projected to the screen, and each element marked
 * `data-surface="<name>"` gets a CSS matrix3d that maps it onto them. The
 * element's size is the surface's own `box` on landscape screens when it has
 * one; otherwise it follows the surface's size on screen, as seen at rest or
 * fully leaned in, so text keeps its CSS size.
 */
export function createSurfaces() {
  const last: Record<string, string> = {};
  const size: Record<string, [number, number]> = {};
  const corner = new Vector3();
  let sizedFor = "";
  let elements: Record<string, HTMLElement[]> = {};

  let leaned = false;

  return (model: Object3D, camera: PerspectiveCamera, width: number, height: number, tall: boolean, lean: number) => {
    model.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    if (lean > 0.99 || lean < 0.01) leaned = lean > 0.5;
    const view = `${width}x${height}x${Math.round(camera.fov)}x${leaned}`;
    const resized = sizedFor !== view;
    if (resized) {
      sizedFor = view;
      elements = {};
      for (const el of document.querySelectorAll<HTMLElement>("[data-surface]")) (elements[el.dataset.surface!] ??= []).push(el);
    }
    for (const [name, surface] of Object.entries(SURFACES)) {
      const targets = elements[name];
      if (!targets) continue;
      const quad = surface[tall ? "tall" : "wide"].map((c): Point => {
        corner.fromArray(c).applyMatrix4(model.matrixWorld).project(camera);
        return [((corner.x + 1) / 2) * width, ((1 - corner.y) / 2) * height];
      });
      // Sized again only when the view changes, so text doesn't reflow as the cockpit moves.
      if (resized) {
        const [w, h] = (!tall && surface.box) || [(distance(quad[0], quad[1]) + distance(quad[3], quad[2])) / 2, (distance(quad[0], quad[3]) + distance(quad[1], quad[2])) / 2];
        size[name] = [Math.round(w), Math.round(h)];
        for (const el of targets) {
          el.style.width = `${size[name][0]}px`;
          el.style.height = `${size[name][1]}px`;
        }
      }
      const matrix = quadMatrix(quad, ...size[name]);
      if (last[name] === matrix) continue;
      last[name] = matrix;
      for (const el of targets) el.style.transform = matrix;
    }
  };
}

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The CSS matrix3d that maps a w×h box, from its top-left corner, onto four points. */
export function quadMatrix([p0, p1, p2, p3]: Point[], w: number, h: number) {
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
