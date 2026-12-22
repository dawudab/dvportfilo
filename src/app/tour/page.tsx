import type { Metadata } from "next";
import Link from "next/link";
import { journey, type Stop } from "@/content/journey";
import { getCategory, getProject, projects } from "@/content/projects";
import type { CategoryId } from "@/content/types";
import { founder } from "@/content/site";
import { ProjectCard } from "@/components/ProjectCard";
import { BlackHoleLink } from "@/components/BlackHoleLink";
import { TourTracker } from "@/components/TourTracker";
import styles from "./tour.module.css";

export const metadata: Metadata = {
  title: "The tour",
  description:
    "Fly from Mission Control through DV Labs’ work to Derrick Parker Jr.’s story at the sun, then home.",
  alternates: { canonical: "/tour/" },
};

/**
 * The tour: one long page with native scrolling. Every stop is a real anchor
 * with real content, so it reads as a plain itinerary without motion; the
 * scene behind only reflects which stop is in view.
 */
export default function TourPage() {
  const stops = journey();
  return (
    <div className={styles.tour} data-scene="tour">
      <TourTracker />
      {stops.map((s, i) => (
        <section
          key={s.key}
          id={s.key}
          data-stop={s.key}
          data-stop-scene={s.scene}
          className={styles.stop}
          aria-labelledby={`${s.key}-title`}
        >
          <StopContent stop={s} index={i} total={stops.length} />
        </section>
      ))}
    </div>
  );
}

function StopContent({ stop, index, total }: { stop: Stop; index: number; total: number }) {
  const count = (
    <span className={styles.count}>
      Stop {index + 1} of {total}
    </span>
  );

  switch (stop.scene) {
    case "home":
      return (
        <div className={`panel panel--screen ${styles.card}`}>
          <p className="pixel-label">Launch · {count}</p>
          <h1 id={`${stop.key}-title`} className={styles.h1}>
            The tour
          </h1>
          <p className="lede">
            Scroll to fly through the work. Every stop is also a normal page. Home, the star map and the
            motion switch stay in the top bar.
          </p>
        </div>
      );
    case "planet": {
      const c = getCategory(stop.key as CategoryId);
      return (
        <div className={`panel panel--screen ${styles.card}`}>
          <p className="pixel-label">
            Planet {String(c.order).padStart(2, "0")} · Approach · {count}
          </p>
          <h2 id={`${stop.key}-title`} className={styles.h2}>
            <Link href={stop.href}>{c.name}</Link>
          </h2>
          <p className="lede">{c.purpose}</p>
        </div>
      );
    }
    case "project": {
      const p = projects.find((x) => x.slug === stop.key);
      const project = p ? getProject(p.category, p.slug) : undefined;
      if (!project) return null;
      return (
        <>
          <p className={`pixel-label ${styles.tag}`} id={`${stop.key}-title`}>
            Orbit stop · {project.title} · {count}
          </p>
          <ProjectCard project={project} />
          <p className={styles.permalink}>
            Share this stop: <Link href={stop.href}>{project.title} project page</Link>
          </p>
        </>
      );
    }
    case "sun":
      return (
        <div className={`panel ${styles.card} ${styles.warmCard}`}>
          <p className="pixel-label pixel-label--warm">The sun · About Derrick · {count}</p>
          <h2 id={`${stop.key}-title`} className={styles.h2}>
            {founder.name}
          </h2>
          <p className="lede">
            {founder.intro.headline} {founder.intro.body.split(".")[0]}.
          </p>
          <Link href="/about/" className="btn btn--primary">
            Read Derrick’s story
          </Link>
        </div>
      );
    case "blackhole":
      return (
        <div className={`panel panel--screen ${styles.card}`}>
          <p className="pixel-label">Black hole · {count}</p>
          <h2 id={`${stop.key}-title`} className={styles.h2}>
            End of the tour
          </h2>
          <p className="lede">That’s the work so far. Fall through the black hole back to Mission Control, or browse every project.</p>
          <div className={styles.actions}>
            <BlackHoleLink className="btn btn--primary">Return to Mission Control</BlackHoleLink>
            <Link href="/projects/" className="btn btn--secondary">
              All projects
            </Link>
          </div>
        </div>
      );
  }
}
