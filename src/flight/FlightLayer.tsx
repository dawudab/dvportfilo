"use client";

import dynamic from "next/dynamic";

/** The 3D flight loads after the page's text, and only in the browser. */
const FlightCanvas = dynamic(() => import("./FlightCanvas"), { ssr: false });

export function FlightLayer() {
  return <FlightCanvas />;
}
