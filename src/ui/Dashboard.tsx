"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { BLACK_HOLE_KEY, journey, stopForLocation } from "@/content/journey";
import { credits } from "@/content/site";
import { getMotion, setMotion, subscribeMotion } from "@/flight/motion";
import { getSound, resumeSound, setSound, subscribeSound } from "@/flight/sound";
import { closePage, flight, getShared, setShared, subscribeShared, type ScreenPage } from "@/flight/state";
import { type Control, controls } from "./controls";
import { FlyLink } from "./FlyLink";
import { Pager } from "./Pager";
import { ContactLines } from "./StopText";
import glass from "./glass.module.css";
import styles from "./Dashboard.module.css";

const pageId = (page: ScreenPage) => `screen-${page}`;

/**
 * The dashboard: a key on the console for each control, and the pages its
 * main screen shows. Their text is real HTML, placed on the keys and the
 * screen by cockpit/surfaces.ts. In the text version the controls are the
 * page's plain navigation, with contact details, star map and credits in full.
 */
export function Dashboard() {
  const page = useSyncExternalStore(subscribeShared, () => getShared().page, () => "flight" as const);
  const look = useSyncExternalStore(subscribeShared, () => getShared().look, () => "window" as const);
  const keys = useRef<Record<string, HTMLElement | null>>({});
  useEffect(resumeSound, []);

  // Looking at an opened page gives it focus. Escape looks back up and hands
  // focus to what opened it. Scrolling does the same, except on a stop's
  // details, which scrolling advances: they close as the ship leaves the stop.
  useEffect(() => {
    if (look !== "dash" || page === "flight") return;
    const shown =
      page === "details" ? document.querySelector<HTMLElement>("[data-details][data-shown]") : page === "menu" ? keys.current[controls[0].id] : document.getElementById(pageId(page));
    const opener =
      page === "details"
        ? document.querySelector<HTMLElement>(`[aria-controls="${shown?.id}"]`)
        : keys.current[controls.find((c) => (c.kind === "page" && c.page === page) || (page === "menu" && c.kind === "look"))!.id];
    shown?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      closePage();
      // On portrait screens a key on the main screen goes with the menu: focus returns to Dash.
      (opener?.checkVisibility({ visibilityProperty: true }) ? opener : keys.current.dash)?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey);
    if (page !== "details") window.addEventListener("scroll", closePage, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", closePage);
    };
  }, [page, look]);

  return (
    <>
      {/* On portrait screens, the keys but Dash show on the main screen while it shows the menu. */}
      <nav className={styles.dashboard} aria-label="Cockpit" data-menu={page === "menu" || undefined}>
        <ul className={styles.keys}>
          {controls.map((control) => (
            <li
              key={control.id}
              className={`${styles.key} ${control.kind === "look" ? styles.look : ""}`}
              data-flight-only={control.kind !== "fly" || undefined}
              data-surface={`key-${control.id}`}
              onPointerEnter={() => (flight.keys.lit = control.id)}
              onPointerLeave={() => (flight.keys = { lit: null, pressed: null })}
              onFocus={() => (flight.keys.lit = control.id)}
              onBlur={() => (flight.keys.lit = null)}
              onPointerDown={() => (flight.keys.pressed = control.id)}
              onPointerUp={() => (flight.keys.pressed = null)}
            >
              <Key control={control} page={page} look={look} ref={(el) => void (keys.current[control.id] = el)} />
            </li>
          ))}
        </ul>
      </nav>
      <div className={styles.screen} data-surface="screen" data-open={(page !== "flight" && page !== "details" && page !== "menu") || undefined}>
        <section id={pageId("contact")} className={styles.page} tabIndex={-1} aria-label="Contact" hidden={page !== "contact"}>
          <Pager>
            <p className={glass.eyebrow}>Contact DV Labs</p>
            <ContactLines />
          </Pager>
        </section>
        <StarMap open={page === "starMap"} />
        <section id={pageId("credits")} className={styles.page} tabIndex={-1} aria-label="Credits" hidden={page !== "credits"}>
          <Pager>
            <p className={glass.eyebrow}>Credits</p>
            {credits.map((c) => (
              <p key={c.work} className={styles.line}>
                {c.part}: <a href={c.workUrl} target="_blank" rel="noopener">“{c.work}”</a> by{" "}
                <a href={c.authorUrl} target="_blank" rel="noopener">{c.author}</a>,{" "}
                <a href={c.licenseUrl} target="_blank" rel="noopener">{c.license}</a>. {c.changes}
              </p>
            ))}
          </Pager>
        </section>
      </div>
    </>
  );
}

function Key({ control, page, look, ref }: { control: Control; page: ScreenPage; look: "window" | "dash"; ref: (el: HTMLElement | null) => void }) {
  const motion = useSyncExternalStore(subscribeMotion, getMotion, () => "on");
  const sound = useSyncExternalStore(subscribeSound, getSound, () => "off");
  if (control.kind === "fly") {
    return (
      // Flying away closes any page on the screen.
      <span className={styles.fill} onClickCapture={closePage}>
        <FlyLink stop={control.stop} href={control.href} className={styles.label} ref={ref}>
          {control.label}
        </FlyLink>
      </span>
    );
  }
  if (control.kind === "page") {
    const open = page === control.page;
    return (
      <button ref={ref} type="button" className={styles.label} aria-expanded={open} aria-controls={pageId(control.page)} onClick={() => (open ? closePage() : setShared({ page: control.page, look: "dash" }))}>
        {control.label}
      </button>
    );
  }
  if (control.kind === "look") {
    const down = look === "dash";
    return (
      <button ref={ref} type="button" className={styles.label} aria-expanded={down} onClick={() => (down ? closePage() : setShared({ page: "menu", look: "dash" }))}>
        {control.label}
      </button>
    );
  }
  const [value, set] = control.setting === "motion" ? [motion, setMotion] : [sound, setSound];
  return (
    <button ref={ref} type="button" className={styles.label} aria-pressed={value === "on"} onClick={() => set(value === "on" ? "off" : "on")}>
      {control.label} {value}
    </button>
  );
}

/**
 * The star map: every destination, as plain links. On the main screen, with
 * the system's hologram above the dashboard; choosing a destination flies there.
 */
function StarMap({ open }: { open: boolean }) {
  const stops = journey();
  // Read when the map opens; it is closed on the server.
  const here = open ? stopForLocation(location.pathname, location.hash, stops).key : null;
  return (
    <nav id={pageId("starMap")} className={styles.page} tabIndex={-1} aria-label="Star map" hidden={!open}>
      <Pager>
        <p className={glass.eyebrow}>Star map</p>
        <ul className={styles.destinations}>
          {stops.map((stop) => (
            <li key={stop.key} className={stop.scene === "project" ? styles.landmark : undefined} data-flight-only={stop.key === BLACK_HOLE_KEY || undefined}>
              <FlyLink stop={stop.key} href={stop.href} project={stop.project}>
                <span aria-current={here === stop.key ? "location" : undefined}>{stop.label}</span>
              </FlyLink>
            </li>
          ))}
        </ul>
      </Pager>
    </nav>
  );
}
