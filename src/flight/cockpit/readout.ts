import type { Vector3 } from "three";
import type { Stop } from "@/content/journey";
import { flight } from "../state";
import type { InstrumentReadout } from "./instruments";

/** What the ship is doing in its scene, from the flight (FlightCanvas.tsx). */
export type ShipReadout = {
  /** In space or on a world. */
  surface: boolean;
  position: Vector3;
  /** How fast the ship is moving through its scene, per second. */
  speed: number;
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** What the console's screens show, from the flight's state. */
export function computeReadout(stops: Stop[], { surface, position, speed }: ShipReadout): InstrumentReadout {
  const { f, velocity, launch, course } = flight;
  const last = stops.length - 1;
  const ahead = Math.min(Math.max(velocity < 0 ? Math.floor(f) : Math.ceil(f), 0), last);
  const target = stops[course ?? ahead];

  // The screens wake one after another at launch; otherwise they follow the ship's power.
  const wake = (delay: number) => Math.max(0.15, flight.power * (launch >= 0 ? clamp01((launch - delay) / 0.5) : 1));
  const kmps = speed / 100;
  return {
    power: { speed: wake(0.3), screen: wake(0.7) },
    destination: { place: `Next stop, ${stops.indexOf(target) + 1} of ${stops.length}`, name: target.label, detail: target.detail ?? null, color: target.color },
    speed: surface
      ? { value: String(Math.round(speed)), unit: "m/s", fraction: clamp01(speed / 400) }
      : { value: kmps < 10 ? kmps.toFixed(1) : String(Math.round(kmps)), unit: "km/s", fraction: clamp01(kmps / 120) },
    altitude: surface ? `${Math.round(position.y)} m` : null,
  };
}
