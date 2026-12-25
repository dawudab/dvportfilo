"use client";

import { useEffect, useMemo, useRef } from "react";
import { journey } from "@/content/journey";
import { starRoute } from "@/flight/starMap";
import { dropPage, followFlight } from "@/flight/state";
import { FlyLink } from "./FlyLink";
import styles from "./StarDial.module.css";

/** Each stop's size on the dial, by what it is: a planet, a landing place, the sun, the ends of the route. */
const SIZE = { home: 6, planet: 7.5, project: 3.6, sun: 10, blackhole: 6 } as const;
const fixed = (n: number) => +(n * 100).toFixed(2);

/**
 * The star-map dial: the route drawn as a spiral, with the ship on it. Choose
 * a stop and the ship flies there. For the pointer only: the star map page
 * has the same stops as plain links, for the keyboard and screen readers.
 */
export function StarDial({ onConsole }: { onConsole?: boolean }) {
  const { stops, route, path } = useMemo(() => {
    const stops = journey();
    const route = starRoute(stops.length);
    return { stops, route, path: `M${route.line.map((p) => `${fixed(p.x)} ${fixed(p.y)}`).join("L")}` };
  }, []);
  const ship = useRef<SVGGElement>(null);
  useEffect(
    () =>
      followFlight((f) => {
        const p = route.at(f);
        ship.current!.setAttribute("transform", `translate(${fixed(p.x)} ${fixed(p.y)})`);
      }),
    [route],
  );
  return (
    <div className={styles.dial} data-surface={onConsole ? "dial" : undefined} data-dial data-flight-only aria-hidden="true" onClickCapture={dropPage}>
      <span className={styles.sweep} />
      <svg viewBox="-100 -100 200 200">
        <circle className={styles.ring} r="92" />
        <circle className={styles.ring} r="62" />
        <circle className={styles.ring} r="32" />
        <path className={styles.route} d={path} />
        {stops.map((stop, i) => {
          const { x, y } = route.points[i];
          return <circle key={stop.key} cx={fixed(x)} cy={fixed(y)} r={SIZE[stop.scene]} fill={stop.scene === "blackhole" ? "#04090a" : stop.color} stroke={stop.scene === "blackhole" ? stop.color : "none"} strokeWidth="2.5" />;
        })}
        <g ref={ship}>
          <circle className={styles.ship} r="12" />
        </g>
      </svg>
      {stops.map((stop, i) => (
        <span key={stop.key} className={styles.stop} style={{ left: `${50 + route.points[i].x * 50}%`, top: `${50 + route.points[i].y * 50}%` }}>
          <FlyLink stop={stop.key} href={stop.href} project={stop.project} tabIndex={-1}>
            <span className={styles.name}>{stop.label}</span>
          </FlyLink>
        </span>
      ))}
    </div>
  );
}
