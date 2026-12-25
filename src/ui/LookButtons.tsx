"use client";

import { useSyncExternalStore } from "react";
import { face } from "@/flight/look";
import { getShared, type PlateName, subscribeShared } from "@/flight/state";
import styles from "./LookButtons.module.css";

/** From each part of the console, what can be looked at to the left and right of it. */
const VIEWS: Record<PlateName, { side: "left" | "right"; to: PlateName; label: string }[]> = {
  left: [{ side: "right", to: "center", label: "Front" }],
  center: [
    { side: "left", to: "left", label: "Speed" },
    { side: "right", to: "right", label: "Map" },
  ],
  right: [{ side: "left", to: "center", label: "Front" }],
};

/**
 * Phones: buttons at the window's edges that turn the pilot to the rest of
 * the console, as turning the phone or swiping sideways does (look.ts).
 */
export function LookButtons() {
  const facing = useSyncExternalStore(subscribeShared, () => getShared().facing, () => "center" as const);
  return (
    <div className={styles.look} role="group" aria-label="Look around the cockpit" data-facing={facing} data-flight-only>
      {VIEWS[facing].map(({ side, to, label }) => (
        <button key={side} type="button" className={styles.button} data-side={side} data-look onClick={() => face(to)}>
          <span className="visually-hidden">Look {side}: </span>
          {label}
        </button>
      ))}
    </div>
  );
}
