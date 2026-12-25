"use client";

import { useSyncExternalStore } from "react";
import { categoryPath, activeCategories } from "@/content/projects";
import { founder, site } from "@/content/site";
import { getLoadProgress, subscribeLoadProgress } from "@/flight/progress";
import text from "./type.module.css";
import styles from "./TitleScreen.module.css";

/** The title, on the ship's main display. Real HTML, shown before the 3D is ready. */
export function TitleScreen({ level }: { level: 1 | 2 }) {
  const progress = useSyncExternalStore(subscribeLoadProgress, getLoadProgress, () => 0);
  const ready = progress >= 100;
  const Heading = level === 1 ? "h1" : "h2";
  const first = activeCategories()[0];
  return (
    <div className={styles.block}>
      <Heading className={styles.heading}>{site.name}</Heading>
      <p className={styles.founder}>
        {founder.name}, {founder.role.replace("Founder", "founder")}
      </p>
      <a href={categoryPath(first.id)} data-fly="begin" className={text.main}>
        Begin the journey
      </a>
      <p className={styles.systems} role="status" data-flight-only>
        <span className={styles.meter} aria-hidden="true">
          <span style={{ transform: `scaleX(${progress / 100})` }} />
        </span>
        {ready ? "All systems online" : `Systems coming online, ${Math.round(progress)}%`}
      </p>
    </div>
  );
}
