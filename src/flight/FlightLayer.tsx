"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { flightMode, subscribeFlightMode } from "./mode";

/** The 3D flight loads after the page's text, only in the browser, and only where 3D can run. */
const FlightCanvas = dynamic(() => import("./FlightCanvas"), { ssr: false });

export function FlightLayer() {
  const on = useSyncExternalStore(subscribeFlightMode, flightMode, () => false);
  return on ? <FlightCanvas /> : null;
}
