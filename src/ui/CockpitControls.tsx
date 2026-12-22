"use client";

import Link from "next/link";
import { useId, useState, useSyncExternalStore } from "react";
import { contact, credits, vega } from "@/content/site";
import { getMotion, setMotion, subscribeMotion } from "@/scene/bus";
import glass from "./glass.module.css";
import styles from "./CockpitControls.module.css";

type Panel = "contact" | "credits" | null;

/** Home, About Derrick, Contact, Motion and Credits: real controls set along the dashboard. */
export function CockpitControls() {
  const [open, setOpen] = useState<Panel>(null);
  const motion = useSyncExternalStore(subscribeMotion, getMotion, () => "on");
  const readoutId = useId();
  const toggle = (panel: Panel) => setOpen((current) => (current === panel ? null : panel));

  return (
    <nav className={styles.controls} aria-label="Cockpit">
      <ul className={styles.row}>
        <li>
          <Link href="/" className={styles.control}>
            <span className={styles.lamp} aria-hidden="true" /> Home
          </Link>
        </li>
        <li>
          <Link href="/about/" className={styles.control}>
            <span className={styles.lamp} aria-hidden="true" /> About Derrick
          </Link>
        </li>
        <li>
          <button type="button" className={styles.control} aria-expanded={open === "contact"} aria-controls={readoutId} onClick={() => toggle("contact")}>
            <span className={styles.lamp} aria-hidden="true" /> Contact
          </button>
        </li>
        <li className={styles.spacer} />
        <li>
          <button type="button" className={styles.control} aria-pressed={motion === "on"} onClick={() => setMotion(motion === "on" ? "off" : "on")}>
            <span className={`${styles.lamp} ${motion === "on" ? styles.on : ""}`} aria-hidden="true" /> Motion {motion === "on" ? "on" : "off"}
          </button>
        </li>
        <li>
          <button type="button" className={styles.control} aria-expanded={open === "credits"} aria-controls={readoutId} onClick={() => toggle("credits")}>
            <span className={styles.lamp} aria-hidden="true" /> Credits
          </button>
        </li>
      </ul>
      <div id={readoutId} className={`${styles.readout} ${glass.projected}`} hidden={!open}>
        <span className={glass.scrim} aria-hidden="true" />
        {open === "contact" && (
          <>
            <p className={glass.eyebrow}>Contact DV Labs</p>
            <a className={glass.action} href={`mailto:${contact.email}`}>
              {contact.email}
            </a>
            <p className={styles.line}>
              Call {vega.name}, {vega.role} ·{" "}
              <a className={glass.action} href={contact.phoneHref}>
                {contact.phoneDisplay}
              </a>
            </p>
          </>
        )}
        {open === "credits" && (
          <>
            <p className={glass.eyebrow}>Credits</p>
            {credits.map((c) => (
              <p key={c.work} className={styles.line}>
                Cockpit: <a href={c.workUrl} target="_blank" rel="noopener">“{c.work}”</a> by{" "}
                <a href={c.authorUrl} target="_blank" rel="noopener">{c.author}</a>,{" "}
                <a href={c.licenseUrl} target="_blank" rel="noopener">{c.license}</a>. {c.changes}
              </p>
            ))}
          </>
        )}
      </div>
    </nav>
  );
}
