import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CategoryId } from "@/content/types";
import { activeCategories, categories, projectsIn } from "@/content/projects";
import { ProjectCard } from "@/components/ProjectCard";
import styles from "../stop.module.css";

export const dynamicParams = false;

export function generateStaticParams() {
  // Only planets with approved projects become destinations.
  return activeCategories().map((c) => ({ category: c.id }));
}

type Props = { params: Promise<{ category: string }> };

function find(id: string) {
  return activeCategories().find((c) => c.id === id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const c = find(category);
  if (!c) return {};
  return {
    title: c.name,
    description: `${c.name}: ${c.purpose}`,
    alternates: { canonical: `/${c.id}/` },
  };
}

export default async function PlanetPage({ params }: Props) {
  const { category } = await params;
  const c = find(category);
  if (!c) notFound();
  const stops = projectsIn(c.id as CategoryId);
  const index = categories.findIndex((x) => x.id === c.id) + 1;

  return (
    <div className={styles.stop} data-scene={`planet:${c.id}`}>
      <div className={styles.window} data-scene-window aria-hidden="true" />
      <div className="wrap">
        <header className={`panel panel--screen ${styles.intro}`}>
          <p className="pixel-label">
            Planet {String(index).padStart(2, "0")} · Now in orbit
          </p>
          <h1 className={styles.title}>{c.name}</h1>
          <p className="lede">{c.purpose}</p>
        </header>

        <section aria-labelledby="stops" className={styles.section}>
          <h2 id="stops" className={styles.sectionTitle}>
            Orbit stops
          </h2>
          <div className={styles.list}>
            {stops.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </div>
        </section>

        <nav aria-label="Next stops" className={styles.next}>
          <Link href="/about/" className="btn btn--secondary">
            Next: the sun, About Derrick <span className="arrow" aria-hidden="true">›</span>
          </Link>
          <Link href="/projects/" className="btn btn--secondary">
            All projects
          </Link>
        </nav>
      </div>
    </div>
  );
}
