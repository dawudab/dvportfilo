"use client";

import { useEffect, useRef, useState } from "react";
import { journey } from "@/content/journey";
import { flight, followFlight, requestFly } from "@/flight/state";
import styles from "./Course.module.css";

/**
 * The course slider: the whole journey on one rail, with a mark for each stop.
 * It rides along with the ship; drag it, tap the rail or use the arrow keys,
 * and the ship flies to the stop it is left at. On desktop the knob and marks
 * are the console's own (Console.tsx) and this is what the pointer meets.
 */
export function Course() {
  const stops = journey();
  const last = stops.length - 1;
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [stop, setStop] = useState(0);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    const slider = input.current!;
    const place = (at: number) => root.current!.style.setProperty("--at", String(at / last));
    const show = (at: number) => {
      slider.value = String(at);
      setStop(at);
    };
    const unfollow = followFlight((f) => {
      if (flight.hand !== null) return;
      place(Math.min(f, last));
      show(flight.course ?? Math.min(Math.round(f), last));
    });
    const hold = () => {
      flight.hand = Number(slider.value);
      place(flight.hand);
      setStop(flight.hand);
      setHeld(true);
    };
    // Let go (or stepped with a key): fly there.
    const release = () => {
      flight.hand = null;
      setHeld(false);
      requestFly(stops[Number(slider.value)].key);
    };
    slider.addEventListener("input", hold);
    slider.addEventListener("change", release);
    return () => {
      unfollow();
      slider.removeEventListener("input", hold);
      slider.removeEventListener("change", release);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- the journey never changes

  return (
    <div ref={root} className={styles.course} data-surface="course" data-flight-only>
      <span className={styles.rail} aria-hidden="true">
        {stops.map((s) => (
          <span key={s.key} className={styles.mark} data-scene={s.scene} style={{ background: s.color }} />
        ))}
        <span className={styles.knob} />
      </span>
      <input ref={input} type="range" min={0} max={last} step={1} defaultValue={0} aria-label="Course" aria-valuetext={stops[stop].label} />
      <output className={styles.name} aria-hidden="true" data-show={held || undefined}>
        {stops[stop].label}
      </output>
    </div>
  );
}
