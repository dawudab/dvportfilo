"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { BLACK_HOLE_KEY, HOME_KEY, SUN_KEY, journey, stopForLocation } from "@/content/journey";
import { credits } from "@/content/site";
import { getMotion, setMotion, subscribeMotion } from "@/flight/motion";
import { getSound, resumeSound, setSound, subscribeSound } from "@/flight/sound";
import { getShared, setShared, subscribeShared } from "@/flight/state";
import { FlyLink } from "./FlyLink";
import { ContactLines } from "./StopText";
import glass from "./glass.module.css";
import styles from "./CockpitControls.module.css";

type Panel = "contact" | "credits" | null;

/**
 * Home, About Derrick, Contact, Star map, Motion, Sound and Credits: real controls
 * set along the dashboard. In the text version they are the page's plain
 * navigation, with contact details and credits shown in full.
 */
export function CockpitControls() {
  const [open, setOpen] = useState<Panel>(null);
  const motion = useSyncExternalStore(subscribeMotion, getMotion, () => "on");
  const sound = useSyncExternalStore(subscribeSound, getSound, () => "off");
  useEffect(resumeSound, []);
  const starMap = useSyncExternalStore(subscribeShared, () => getShared().starMap, () => false);
  const ids = { contact: useId(), credits: useId(), starMap: useId() };
  const starMapButton = useRef<HTMLButtonElement>(null);
  const toggle = (panel: Panel) => {
    setShared({ starMap: false });
    setOpen((current) => (current === panel ? null : panel));
  };

  return (
    <>
      <nav className={styles.controls} aria-label="Cockpit">
        <ul className={styles.row}>
          <li>
            <FlyLink stop={HOME_KEY} href="/" className={styles.control}>
              <span className={styles.lamp} aria-hidden="true" /> Home
            </FlyLink>
          </li>
          <li>
            <FlyLink stop={SUN_KEY} href="/about/" className={styles.control}>
              <span className={styles.lamp} aria-hidden="true" /> About<span className={styles.wide}> Derrick</span>
            </FlyLink>
          </li>
          <li data-flight-only>
            <button type="button" className={styles.control} aria-expanded={open === "contact"} aria-controls={ids.contact} onClick={() => toggle("contact")}>
              <span className={styles.lamp} aria-hidden="true" /> Contact
            </button>
          </li>
          <li data-flight-only>
            <button
              ref={starMapButton}
              type="button"
              className={styles.control}
              aria-expanded={starMap}
              aria-controls={ids.starMap}
              onClick={() => {
                setOpen(null);
                setShared({ starMap: !starMap });
              }}
            >
              <span className={styles.lamp} aria-hidden="true" /> Star map
            </button>
          </li>
          <li className={styles.spacer} />
          <li data-flight-only>
            <button type="button" className={styles.control} aria-pressed={motion === "on"} onClick={() => setMotion(motion === "on" ? "off" : "on")}>
              <span className={`${styles.lamp} ${motion === "on" ? styles.on : ""}`} aria-hidden="true" /> Motion {motion === "on" ? "on" : "off"}
            </button>
          </li>
          <li data-flight-only>
            <button type="button" className={styles.control} aria-pressed={sound === "on"} onClick={() => setSound(sound === "on" ? "off" : "on")}>
              <span className={`${styles.lamp} ${sound === "on" ? styles.on : ""}`} aria-hidden="true" /> Sound {sound === "on" ? "on" : "off"}
            </button>
          </li>
          <li data-flight-only>
            <button type="button" className={styles.control} aria-expanded={open === "credits"} aria-controls={ids.credits} onClick={() => toggle("credits")}>
              <span className={styles.lamp} aria-hidden="true" /> Credits
            </button>
          </li>
        </ul>
        <div id={ids.contact} className={`${styles.readout} ${glass.projected}`} hidden={open !== "contact"}>
          <span className={glass.scrim} aria-hidden="true" />
          <p className={glass.eyebrow}>Contact DV Labs</p>
          <ContactLines />
        </div>
        <div id={ids.credits} className={`${styles.readout} ${glass.projected}`} hidden={open !== "credits"}>
          <span className={glass.scrim} aria-hidden="true" />
          <p className={glass.eyebrow}>Credits</p>
          {credits.map((c) => (
            <p key={c.work} className={styles.line}>
              Cockpit: <a href={c.workUrl} target="_blank" rel="noopener">“{c.work}”</a> by{" "}
              <a href={c.authorUrl} target="_blank" rel="noopener">{c.author}</a>,{" "}
              <a href={c.licenseUrl} target="_blank" rel="noopener">{c.license}</a>. {c.changes}
            </p>
          ))}
        </div>
      </nav>
      <StarMap id={ids.starMap} open={starMap} returnFocus={starMapButton} />
    </>
  );
}

/**
 * The star map: every destination, as plain links. With the flight running it
 * opens over a hologram of the system above the dashboard, and choosing a
 * destination flies there.
 */
function StarMap({ id, open, returnFocus }: { id: string; open: boolean; returnFocus: React.RefObject<HTMLButtonElement | null> }) {
  const list = useRef<HTMLUListElement>(null);
  const stops = journey();
  // Read when the map opens; it is closed on the server.
  const here = open ? stopForLocation(location.pathname, location.hash, stops).key : null;

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector("a")?.focus();
    const close = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setShared({ starMap: false });
      returnFocus.current?.focus();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open, returnFocus]);

  return (
    <nav id={id} className={`${styles.starMap} ${glass.projected}`} aria-label="Star map" hidden={!open}>
      <span className={glass.scrim} aria-hidden="true" />
      <p className={glass.eyebrow}>Star map</p>
      <ul ref={list} className={styles.destinations} onClick={(e) => (e.target as Element).closest("a") && setShared({ starMap: false })}>
        {stops.map((stop) => (
          <li key={stop.key} className={stop.scene === "project" ? styles.landmark : undefined} data-flight-only={stop.key === BLACK_HOLE_KEY || undefined}>
            <FlyLink stop={stop.key} href={stop.href} project={stop.project} className={glass.action}>
              <span aria-current={open && here === stop.key ? "location" : undefined}>{stop.label}</span>
            </FlyLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
