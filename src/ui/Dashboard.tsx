"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { BLACK_HOLE_KEY, journey, stopForLocation } from "@/content/journey";
import { credits } from "@/content/site";
import { getMotion, setMotion, subscribeMotion } from "@/flight/motion";
import { getSound, resumeSound, setSound, subscribeSound } from "@/flight/sound";
import { closePage, dropPage, flight, getShared, openPage, subscribeShared, type ScreenPage } from "@/flight/state";
import { type Control, controls } from "./controls";
import { FlyLink } from "./FlyLink";
import { getLayout, subscribeLayout, usesDashboard } from "./layout";
import { Course } from "./Course";
import { Pager } from "./Pager";
import { StarDial } from "./StarDial";
import { ContactLines } from "./StopText";
import { Throttle } from "./Throttle";
import text from "./type.module.css";
import styles from "./Dashboard.module.css";

const pageId = (page: ScreenPage) => `screen-${page}`;

/**
 * The flight's controls and the pages they open. On desktop each control is a
 * key on the console, beside the course slider, the throttle and the star-map
 * dial, and the pages show on its main display, all placed by
 * cockpit/surfaces.ts. On phones the course slider runs along the top of the
 * ship screen and the controls sit on a bar under it (the rest, with the
 * throttle, in its Menu page; the dial is in the star map), and a page rises
 * over the ship screen.
 * In the text version the controls are the page's plain navigation, with
 * contact details, star map and credits in full.
 */
export function Dashboard() {
  const page = useSyncExternalStore(subscribeShared, () => getShared().page, () => "flight" as const);
  const dashboard = usesDashboard(useSyncExternalStore(subscribeLayout, getLayout, () => "desktop" as const));
  const opener = useRef<HTMLElement | null>(null);
  const restoreFocus = useRef(false);
  useEffect(resumeSound, []);

  // An opened page takes focus; closing it with Escape or Close hands focus
  // back to what opened it. On desktop scrolling the flight on closes it too;
  // on phones the page covers the flight, which waits underneath.
  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute("data-page-open", page !== "flight");
    if (page === "flight") {
      // Once closed (on phones, after Back has taken its history entry), so the opener is showing again.
      if (restoreFocus.current) opener.current?.focus({ preventScroll: true });
      restoreFocus.current = false;
      opener.current = null;
      return;
    }
    opener.current ??= document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // The flight marks which stop's details to show on its next frame, so wait for it.
    let frame = 0;
    const focusShown = () => {
      const shown = page === "details" ? document.querySelector<HTMLElement>("[data-details][data-shown]") : document.getElementById(pageId(page));
      if (shown) shown.focus({ preventScroll: true });
      else frame = requestAnimationFrame(focusShown);
    };
    focusShown();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    if (dashboard) window.addEventListener("scroll", closePage, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", closePage);
    };
  }, [page, dashboard]);

  function close() {
    restoreFocus.current = true;
    closePage();
  }

  return (
    <>
      <nav className={styles.dashboard} aria-label="Cockpit">
        <ul className={styles.keys}>
          {controls.map((control) => (
            <li
              key={control.id}
              className={styles.key}
              data-phone={control.phone}
              data-flight-only={control.kind !== "fly" || undefined}
              data-surface={control.kind === "menu" ? undefined : `key-${control.id}`}
              onPointerEnter={() => (flight.keys.lit = control.id)}
              onPointerLeave={() => (flight.keys = { lit: null, pressed: null })}
              onFocus={() => (flight.keys.lit = control.id)}
              onBlur={() => (flight.keys.lit = null)}
              onPointerDown={() => (flight.keys.pressed = control.id)}
              onPointerUp={() => (flight.keys.pressed = null)}
            >
              <ControlButton control={control} page={page} />
            </li>
          ))}
        </ul>
        <Course />
        <Throttle onConsole />
        <StarDial onConsole />
      </nav>
      <div className={styles.shipScreen} aria-hidden="true" data-flight-only />
      <div className={styles.screen} data-page data-surface="screen" data-open={(page !== "flight" && page !== "details") || undefined}>
        <section id={pageId("contact")} className={styles.page} tabIndex={-1} aria-label="Contact" hidden={page !== "contact"}>
          <Pager>
            <p className={text.label}>Contact DV Labs</p>
            <ContactLines />
          </Pager>
        </section>
        <StarMap open={page === "starMap"} />
        <section id={pageId("credits")} className={styles.page} tabIndex={-1} aria-label="Credits" hidden={page !== "credits"}>
          <Pager>
            <p className={text.label}>Credits</p>
            {credits.map((c) => (
              <p key={c.work} className={styles.line}>
                {c.part}: <a href={c.workUrl} target="_blank" rel="noopener">“{c.work}”</a> by{" "}
                <a href={c.authorUrl} target="_blank" rel="noopener">{c.author}</a>,{" "}
                <a href={c.licenseUrl} target="_blank" rel="noopener">{c.license}</a>. {c.changes}
              </p>
            ))}
          </Pager>
        </section>
        <nav id={pageId("menu")} className={styles.page} tabIndex={-1} aria-label="Menu" hidden={page !== "menu"} data-flight-only>
          <p className={text.label}>Menu</p>
          <ul className={styles.menu}>
            {controls
              .filter((c) => c.phone === "menu")
              .map((control) => (
                <li key={control.id}>
                  <ControlButton control={control} page={page} />
                </li>
              ))}
            <li>
              <Throttle />
            </li>
          </ul>
        </nav>
      </div>
      <button type="button" className={styles.close} hidden={page === "flight"} onClick={close} data-flight-only>
        Close
      </button>
    </>
  );
}

function ControlButton({ control, page }: { control: Control; page: ScreenPage }) {
  const motion = useSyncExternalStore(subscribeMotion, getMotion, () => "on");
  const sound = useSyncExternalStore(subscribeSound, getSound, () => "off");
  if (control.kind === "fly") {
    return (
      // Flying away closes any open page.
      <span className={styles.fill} onClickCapture={dropPage}>
        <FlyLink stop={control.stop} href={control.href} className={styles.label}>
          {control.label}
        </FlyLink>
      </span>
    );
  }
  if (control.kind === "page" || control.kind === "menu") {
    const target = control.kind === "menu" ? "menu" : control.page;
    const open = page === target;
    return (
      <button type="button" className={styles.label} aria-expanded={open} aria-controls={pageId(target)} onClick={() => (open ? closePage() : openPage(target))}>
        {control.label}
      </button>
    );
  }
  const [value, set] = control.setting === "motion" ? [motion, setMotion] : [sound, setSound];
  return (
    <button type="button" className={styles.label} aria-pressed={value === "on"} onClick={() => set(value === "on" ? "off" : "on")}>
      {control.label} {value}
    </button>
  );
}

/**
 * The star map: every destination, as plain links, each planet followed by
 * its landmarks. On desktop the system's hologram rises above the dashboard
 * while it is open; choosing a destination flies there.
 */
function StarMap({ open }: { open: boolean }) {
  const stops = journey();
  // Read when the map opens; it is closed on the server.
  const here = open ? stopForLocation(location.pathname, location.hash, stops).key : null;
  return (
    <nav id={pageId("starMap")} className={styles.page} tabIndex={-1} aria-label="Star map" hidden={!open}>
      <Pager>
        <p className={text.label}>Star map</p>
        <StarDial />
        <ul className={styles.destinations}>
          {stops.map((stop) => (
            <li key={stop.key} className={stop.scene === "project" ? styles.landmark : undefined} data-flight-only={stop.key === BLACK_HOLE_KEY || undefined}>
              <span onClickCapture={dropPage}>
                <FlyLink stop={stop.key} href={stop.href} project={stop.project}>
                  <span aria-current={here === stop.key ? "location" : undefined}>{stop.label}</span>
                </FlyLink>
              </span>
            </li>
          ))}
        </ul>
      </Pager>
    </nav>
  );
}
