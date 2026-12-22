import type { Metadata } from "next";
import Link from "next/link";
import { contact, founder, method, vega } from "@/content/site";
import { ContactLinks } from "@/components/Contact";
import { NeedsContent } from "@/components/bits";
import { BlackHoleLink } from "@/components/BlackHoleLink";
import styles from "../stop.module.css";

export const metadata: Metadata = {
  title: "About Derrick Parker Jr.",
  description:
    "Derrick Parker Jr. is the founder of DV Labs. How the work gets built, and how to reach the studio.",
  alternates: { canonical: "/about/" },
};

export default function SunPage() {
  return (
    <div className={styles.stop} data-scene="sun">
      <div className={styles.window} data-scene-window aria-hidden="true" />
      <div className="wrap">
        <article className={`panel ${styles.warm} ${styles.bio}`} aria-labelledby="bio-title">
          <div className={styles.bioHead}>
            <div className={styles.portrait}>
              {founder.portrait ? (
                <img src={founder.portrait.src} alt={founder.portrait.alt} />
              ) : (
                <NeedsContent what="portrait of Derrick" />
              )}
            </div>
            <header className="stack">
              <p className="pixel-label pixel-label--warm">The sun · About Derrick</p>
              <h1 id="bio-title" className={styles.title}>
                {founder.name}
              </h1>
              <p className="lede">
                {founder.role}. {founder.intro.body.split(".")[0]}.
              </p>
            </header>
          </div>

          <section aria-labelledby="story" className="stack">
            <h2 id="story" className={styles.sectionTitle}>
              The story
            </h2>
            {founder.bio ? (
              founder.bio.map((para) => <p key={para}>{para}</p>)
            ) : (
              <p>
                <NeedsContent what="Derrick’s approved full bio" />
              </p>
            )}
          </section>

          <section aria-labelledby="how" className="stack">
            <h2 id="how" className={styles.sectionTitle}>
              How the work gets built
            </h2>
            <p className="lede">
              {method.title}. {method.summary}
            </p>
            <ol className={styles.method}>
              {method.steps.map((s) => (
                <li key={s.name}>
                  <strong>{s.name}</strong>
                  <span>{s.text}</span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="reach" className="stack">
            <h2 id="reach" className={styles.sectionTitle}>
              Work with DV Labs
            </h2>
            <div className={styles.contactRow}>
              <p>
                Email the studio at <a href={`mailto:${contact.email}`}>{contact.email}</a>. Or call{" "}
                {vega.name}, {vega.role}, at {contact.phoneDisplay}.
              </p>
              <ContactLinks />
            </div>
          </section>
        </article>

        <nav aria-label="Next stops" className={styles.next}>
          <BlackHoleLink className="btn btn--secondary">
            Continue: through the black hole, home <span className="arrow" aria-hidden="true">›</span>
          </BlackHoleLink>
          <Link href="/projects/" className="btn btn--secondary">
            All projects
          </Link>
        </nav>
      </div>
    </div>
  );
}
