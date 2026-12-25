import { controls } from "@/ui/controls";
import type { Layout } from "@/ui/layout";
import type { PlateName } from "../state";
import definition from "./definition.json";

/**
 * What is where on the console, from definition.json: the hardware
 * (Console.tsx) and the page's text and controls (surfaces.ts) both read it
 * here, so they always line up. Where the plates themselves stand is seat.ts.
 */

/** The console's two arrangements. */
export type ConsoleKind = "desktop" | "phone";
export const consoleFor = (layout: Layout): ConsoleKind => (layout === "desktop" ? "desktop" : "phone");

export type PartName = keyof typeof definition.console.desktop.parts;
/** A rectangle on a plate: its center, width and height, in meters. */
export type Area = { x: number; y: number; width: number; height: number };

const areaOf = ([x, y, width, height]: number[]): Area => ({ x, y, width, height });

export const plateNames: PlateName[] = ["left", "center", "right"];
type KeyRow = { y: number; size: number[]; gap: number };

export function consoleLayout(kind: ConsoleKind) {
  const { plates, parts } = definition.console[kind];
  const rows = Object.fromEntries(plateNames.map((name) => [name, (plates[name] as { keys?: KeyRow }).keys]));

  /** Each control's key, in its plate's row. */
  const plateOf = (control: (typeof controls)[number]) => (kind === "desktop" ? "center" : control.panel);
  const keys = plateNames.flatMap((plate) => {
    const inRow = controls.filter((c) => plateOf(c) === plate && (kind === "phone" || !c.phoneOnly));
    const row = rows[plate];
    if (!row) return [];
    const [width, height] = row.size;
    return inRow.map((control, i) => ({ control, plate, area: { x: (i - (inRow.length - 1) / 2) * (width + row.gap), y: row.y, width, height } }));
  });
  const part = (name: PartName) => areaOf(parts[name].area);

  /** Every rectangle that carries part of the page, by the name its element gives in `data-surface`. */
  const surfaces: { name: string; plate: PlateName; area: Area }[] = [
    ...(Object.keys(parts) as PartName[]).map((name) => ({ name, plate: parts[name].plate as PlateName, area: part(name) })),
    ...keys.map(({ control, plate, area }) => ({ name: `key-${control.id}`, plate, area })),
  ];
  return { face: (name: PlateName) => areaOf(plates[name].face), part, keys, surfaces };
}
