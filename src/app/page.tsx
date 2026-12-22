import Link from "next/link";
import { founder } from "@/content/site";
import { activeCategories, getCategory, projectPath, projectsIn } from "@/content/projects";
import { ContactLinks } from "@/components/Contact";
import { ExternalMark } from "@/components/bits";
import styles from "./home.module.css";

export default function MissionControl() {
  const first = activeCategories()[0];
  const featured = first ? projectsIn(first.id)[0] : undefined;
  const featuredCat = featured ? getCategory(featured.category) : undefined;

  return (
    <div className={styles.cockpit} data-scene="home">
      {/* The window: the scene layer shows through this empty area. */}
      <div className={styles.window} data-scene-window aria-hidden="true" />

      <section className={styles.dashboard} aria-labelledby="founder-intro">
        <div className={`panel panel--screen ${styles.founder}`}>
          <p className={`pixel-label ${styles.eyebrow}`}>Mission Control · DV Labs</p>
          <h1 id="founder-intro" className={styles.headline}>
            {founder.intro.headline}
          </h1>
          <p className={styles.body}>{founder.intro.body}</p>
          <div className={styles.actions}>
            <Link href="/projects/" className="btn btn--primary">
              Browse projects
            </Link>
            <Link href="/tour/" className="btn btn--secondary">
              Launch the tour <span className="arrow" aria-hidden="true">›</span>
            </Link>
          </div>
        </div>

        {featured && featuredCat && (
          <div className={`panel ${styles.featured}`}>
            <p className="pixel-label">First destination · {featuredCat.name}</p>
            <h2 className={styles.featuredTitle}>
              <Link href={projectPath(featured)}>{featured.title}</Link>
            </h2>
            <p className={styles.featuredText}>{featured.whatBuilt}</p>
            <a
              href={featured.cta.href}
              className={styles.featuredLink}
              {...(featured.cta.external ? { target: "_blank", rel: "noopener" } : {})}
            >
              {featured.cta.label}
              {featured.cta.external && <ExternalMark />}
            </a>
          </div>
        )}

        <div className={`panel ${styles.comms}`}>
          <h2 className="pixel-label pixel-label--warm">Comms · Contact the studio</h2>
          <ContactLinks compact />
        </div>
      </section>
    </div>
  );
}
