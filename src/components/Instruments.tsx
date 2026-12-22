"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BLACK_HOLE_KEY, HOME_KEY, journey, stopForPath, type Stop } from "@/content/journey";
import { getMotion, setMotion, subscribeMotion, subscribeStop } from "@/scene/bus";
import { BlackHoleLink } from "./BlackHoleLink";
import styles from "./Instruments.module.css";

const STOPS = journey();

/** Where the visitor is: from the route, or from the tour's current stop. */
function useCurrentStop(): Stop | null {
  const pathname = usePathname() ?? "/";
  const onTour = pathname.startsWith("/tour");
  const [tourKey, setTourKey] = useState<string | null>(null);

  useEffect(() => {
    if (!onTour) return;
    const fromHash = () => setTourKey(window.location.hash.slice(1) || HOME_KEY);
    fromHash();
    window.addEventListener("hashchange", fromHash);
    const off = subscribeStop((k) => setTourKey(k));
    return () => {
      window.removeEventListener("hashchange", fromHash);
      off();
    };
  }, [onTour]);

  if (onTour) return STOPS.find((s) => s.key === (tourKey ?? HOME_KEY)) ?? STOPS[0];
  return stopForPath(pathname, STOPS);
}

export function Instruments() {
  const current = useCurrentStop();
  return (
    <div className={styles.strip}>
      <StarMap current={current} />
      <FlightProgress current={current} />
      <MotionToggle />
    </div>
  );
}

// ---------- star map ----------

function StarMap({ current }: { current: Stop | null }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname() ?? "/";
  const onTour = pathname.startsWith("/tour");

  // Close on Escape, outside click and navigation. Native <details> works without JS.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && el.open) {
        el.open = false;
        el.querySelector("summary")?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (el.open && !el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, []);

  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);

  const close = () => {
    if (ref.current) ref.current.open = false;
  };

  const destinations = STOPS.filter((s) => s.key !== BLACK_HOLE_KEY);

  return (
    <details ref={ref} className={styles.map}>
      <summary className={styles.mapButton}>
        <span className={styles.mapIcon} aria-hidden="true" />
        Star map
      </summary>
      <nav aria-label="Star map" className={`panel panel--screen ${styles.mapPanel}`}>
        <p className="pixel-label">Jump to</p>
        <ol className={styles.mapList}>
          {destinations.map((s) => {
            const here = current?.key === s.key;
            // On the tour, stay in the flight; elsewhere, use the stop's own page.
            const href = s.key === HOME_KEY ? "/" : onTour ? `#${s.key}` : s.href;
            return (
              <li key={s.key} className={s.depth ? styles.child : undefined}>
                <Link
                  href={href}
                  onClick={close}
                  aria-current={here ? "location" : undefined}
                  className={here ? styles.here : undefined}
                >
                  <span className={styles.dot} data-kind={s.scene} aria-hidden="true" />
                  <span>{s.label}</span>
                  {here && <span className={styles.youAreHere}>You are here</span>}
                </Link>
              </li>
            );
          })}
          <li>
            <BlackHoleLink className={styles.bhLink} onNavigate={close}>
              <span className={styles.dot} data-kind="blackhole" aria-hidden="true" />
              <span>Return home through the black hole</span>
            </BlackHoleLink>
          </li>
          <li>
            <Link href="/projects/" onClick={close}>
              <span className={styles.dot} data-kind="index" aria-hidden="true" />
              <span>All projects (plain list)</span>
            </Link>
          </li>
        </ol>
      </nav>
    </details>
  );
}

// ---------- progress gauge ----------

function FlightProgress({ current }: { current: Stop | null }) {
  const idx = current ? STOPS.findIndex((s) => s.key === current.key) : -1;
  const text =
    idx >= 0
      ? `Stop ${idx + 1} of ${STOPS.length}: ${STOPS[idx].label}`
      : "Off the flight path: project index";
  return (
    <div className={styles.progress}>
      <span className="visually-hidden">Flight progress. {text}</span>
      <ol className={styles.track} aria-hidden="true">
        {STOPS.map((s, i) => (
          <li
            key={s.key}
            className={styles.seg}
            data-state={i < idx ? "past" : i === idx ? "here" : "ahead"}
            data-kind={s.scene}
          />
        ))}
      </ol>
      <span className={`pixel-label ${styles.progressLabel}`} aria-hidden="true">
        {idx >= 0 ? STOPS[idx].short : "Index"}
      </span>
    </div>
  );
}

// ---------- motion toggle ----------

function MotionToggle() {
  const motion = useSyncExternalStore(subscribeMotion, getMotion, () => "on" as const);
  const on = motion === "on";
  return (
    <button
      type="button"
      className={styles.toggle}
      aria-pressed={on}
      onClick={() => setMotion(on ? "off" : "on")}
    >
      <span className={styles.lamp} data-on={on} aria-hidden="true" />
      Motion
      <span className={styles.state} aria-hidden="true">
        {on ? "On" : "Off"}
      </span>
    </button>
  );
}
