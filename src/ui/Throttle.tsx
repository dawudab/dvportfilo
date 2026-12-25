"use client";

import { useSyncExternalStore } from "react";
import { CRUISE, getSpeed, setSpeed, subscribeSpeed } from "@/flight/throttle";
import { SPEEDS } from "@/flight/timing";
import styles from "./Throttle.module.css";

/**
 * The throttle: how fast the ship flies. It lies over the console's lever
 * (Console.tsx), with the settings' names beside it.
 */
export function Throttle() {
  const speed = useSyncExternalStore(subscribeSpeed, getSpeed, () => CRUISE);
  return (
    <div className={styles.throttle} data-surface="throttle" data-flight-only>
      <input
        type="range"
        min={0}
        max={SPEEDS.length - 1}
        step={1}
        value={speed}
        onChange={(e) => setSpeed(Number(e.target.value))}
        aria-label="Flight speed"
        aria-valuetext={SPEEDS[speed].label}
        aria-orientation="vertical"
      />
      <ul className={styles.names} aria-hidden="true">
        {SPEEDS.map(({ label }, i) => (
          <li key={label} data-current={i === speed || undefined} onClick={() => setSpeed(i)}>
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
