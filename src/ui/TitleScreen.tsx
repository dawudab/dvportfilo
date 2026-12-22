"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { founder, site } from "@/content/site";
import { getLoadProgress, subscribeLoadProgress } from "@/flight/progress";
import glass from "./glass.module.css";
import styles from "./TitleScreen.module.css";

/** The title, set on the cockpit glass. Real HTML, shown before the 3D is ready. */
export function TitleScreen() {
  const progress = useSyncExternalStore(subscribeLoadProgress, getLoadProgress, () => 0);
  const ready = progress >= 100;
  return (
    <section className={styles.title} aria-labelledby="title-heading">
      <div className={`${styles.block} ${glass.projected}`}>
        <span className={glass.scrim} aria-hidden="true" />
        <h1 id="title-heading" className={`${glass.title} ${styles.heading}`}>
          {site.name}
        </h1>
        <p className={styles.founder}>Derrick Parker Jr., {founder.role.replace("Founder", "founder")}</p>
        <Link href="/client-systems/" className={`${glass.action} ${styles.begin}`}>
          Begin the journey <span className={glass.arrow} aria-hidden="true">→</span>
        </Link>
        <p className={styles.systems} role="status">
          <span className={styles.meter} aria-hidden="true">
            <span style={{ transform: `scaleX(${progress / 100})` }} />
          </span>
          {ready ? "All systems online" : `Systems coming online · ${Math.round(progress)}%`}
        </p>
      </div>
    </section>
  );
}
