import type { Vector3 } from "three";
import type { Stop } from "@/content/journey";
import { BLACK_HOLE_POSITION, SUN_POSITION, planetPosition } from "../layout";
import type { InstrumentReadout } from "./instruments";

type MapPoint = InstrumentReadout["map"]["points"][number];

/** The system map's fixed points, from above, scaled into -1..1. Screen-right is -x. */
export function systemMap(stops: Stop[]) {
  const raw: (Omit<MapPoint, "current"> & { key?: string })[] = [];
  for (const stop of stops) {
    if (stop.scene === "planet" && stop.category) {
      const p = planetPosition(stop.category);
      raw.push({ x: -p.x, y: p.z, kind: "planet", key: stop.category });
    }
  }
  raw.push({ x: -SUN_POSITION.x, y: SUN_POSITION.z, kind: "sun" });
  raw.push({ x: -BLACK_HOLE_POSITION.x, y: BLACK_HOLE_POSITION.z, kind: "hole" });
  const xs = [0, ...raw.map((p) => p.x)];
  const ys = [0, ...raw.map((p) => p.y)];
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const half = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2;
  return {
    points: raw.map((p) => ({ ...p, x: (p.x - cx) / half, y: (p.y - cy) / half })),
    place: (x: number, z: number) => ({ x: (-x - cx) / half, y: (z - cy) / half }),
  };
}

export type ReadoutInput = {
  stops: Stop[];
  map: ReturnType<typeof systemMap>;
  /** The flight position and its rate of change. */
  f: number;
  velocity: number;
  /** Seconds into the launch, or -1. */
  launch: number;
  power: number;
  /** In space or on a world. */
  surface: boolean;
  position: Vector3;
  direction: Vector3;
  /** How fast the ship is moving through its scene, per second. */
  speed: number;
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function computeReadout(input: ReadoutInput): InstrumentReadout {
  const { stops, f, velocity, surface, position, direction, speed } = input;
  const last = stops.length - 1;
  const here = Math.min(Math.round(f), last);
  const holding = Math.abs(f - here) < 0.04 && Math.abs(velocity) < 0.05;
  const ahead = Math.min(Math.max(velocity < 0 ? Math.floor(f) : Math.ceil(f), 0), last);
  // Held at a stop, the window names it: the screen shows where the ship goes next (from the black hole, home).
  const target = holding ? (stops[here + 1] ?? stops[0]) : stops[ahead];
  const number = (stop: Stop) => `${stops.indexOf(stop) + 1}/${stops.length}`;

  // The screens wake one after another at launch; otherwise they follow the ship's power.
  const wake = (delay: number) => (input.launch >= 0 ? clamp01((input.launch - delay) / 0.5) : 1);
  const p = input.power;
  const power: InstrumentReadout["power"] = [Math.max(0.15, p * wake(0.3)), Math.max(0.15, p * wake(0.7)), Math.max(0.15, p * wake(1.1))];

  const planetOf = (stop: Stop) => stop.category;
  const currentCategory = planetOf(stops[here]);
  const ship = surface && currentCategory ? planetPosition(currentCategory) : position;
  const shipOnMap = input.map.place(ship.x, ship.z);

  const kmps = speed / 100;
  return {
    power,
    status: p < 0.5 ? "STANDBY" : holding ? `STOP ${number(stops[here])} · NEXT` : `DESTINATION · ${number(target)}`,
    destination: p < 0.5 ? "SYSTEMS OFFLINE" : target.label,
    detail: p < 0.5 ? null : (target.detail ?? null),
    speed: surface
      ? { value: String(Math.round(speed)), unit: speed < 3 ? "M/S · HOVER" : "M/S", fraction: clamp01(speed / 400) }
      : { value: kmps < 10 ? kmps.toFixed(1) : String(Math.round(kmps)), unit: kmps < 0.05 ? "KM/S · DRIFT" : "KM/S", fraction: clamp01(kmps / 120) },
    altitude: surface ? `${Math.round(position.y)} M` : null,
    heading: ((Math.atan2(-direction.x, direction.z) * 180) / Math.PI + 360) % 360,
    map: {
      points: input.map.points.map(({ x, y, kind, key }) => ({ x, y, kind, current: !!key && key === currentCategory })),
      ship: { ...shipOnMap, angle: Math.atan2(-direction.x, direction.z) },
    },
  };
}
