"use client";

import { useEffect } from "react";
import { startFlight } from "@/flight/controller";
import { flightMode, subscribeFlightMode } from "@/flight/mode";

/** Runs the flight controller while the 3D flight is on. */
export function FlightDriver() {
  useEffect(() => {
    let stop: (() => void) | null = null;
    const sync = () => {
      if (flightMode() && !stop) stop = startFlight();
      else if (!flightMode() && stop) {
        stop();
        stop = null;
      }
    };
    sync();
    const unsubscribe = subscribeFlightMode(sync);
    return () => {
      unsubscribe();
      stop?.();
    };
  }, []);
  return null;
}
