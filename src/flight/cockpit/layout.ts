import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { controls } from "@/ui/controls";
import definition from "./definition.json";

/**
 * Where everything on the console is, from definition.json: the hardware
 * (Console.tsx) and the page's text and controls (surfaces.ts) both read it
 * here, so they always line up. In the pilot's space: from the eye, x right,
 * y up, -z ahead.
 */

const { plates, parts, keys } = definition.console;

export type PlateName = keyof typeof plates;
export type PartName = keyof typeof parts;
/** A rectangle on a plate: its center, width and height, in meters. */
export type Area = { x: number; y: number; width: number; height: number };

const areaOf = ([x, y, width, height]: number[]): Area => ({ x, y, width, height });

export const plateNames = Object.keys(plates) as PlateName[];
export const plateFace = (name: PlateName) => areaOf(plates[name].face);

/** From a plate's own space (x right and y up across it, z toward the pilot) to the pilot's. */
export function plateMatrix(name: PlateName) {
  const { at, tilt, yaw } = plates[name];
  return new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(-tilt, yaw, 0, "YXZ")), new Vector3(1, 1, 1));
}

export const partArea = (name: PartName) => areaOf(parts[name].area);

/** The controls that have a key on the console, each with its place there. */
export const consoleKeys = (() => {
  const onConsole = controls.filter((c) => c.kind !== "menu");
  const [width, height] = keys.size;
  const step = width + keys.gap;
  return onConsole.map((control, i) => ({ control, area: { x: (i - (onConsole.length - 1) / 2) * step, y: keys.y, width, height } }));
})();

/** Every rectangle that carries part of the page, by the name its element gives in `data-surface`. */
export const surfaces: { name: string; plate: PlateName; area: Area }[] = [
  ...(Object.keys(parts) as PartName[]).map((name) => ({ name, plate: parts[name].plate as PlateName, area: partArea(name) })),
  ...consoleKeys.map(({ control, area }) => ({ name: `key-${control.id}`, plate: keys.plate as PlateName, area })),
];
