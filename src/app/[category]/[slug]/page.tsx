import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  categoryPath,
  formatDate,
  getCategory,
  getProject,
  projects,
} from "@/content/projects";
import { ExternalMark, ProofBadge } from "@/components/bits";
import styles from "../../stop.module.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((p) => ({ category: p.category, slug: p.slug }));
}

type Props = { params: Promise<{ category: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category, slug } = await params;
  const p = getProject(category, slug);
  if (!p) return {};
  return {
    title: `${p.title} · ${p.proofType}`,
    description: `${p.whatBuilt}`,
    alternates: { canonical: `/${p.category}/${p.slug}/` },
    openGraph: { type: "article" },
  };
}

export default async function ProjectStop({ params }: Props) {
  const { category, slug } = await params;
  const p = getProject(category, slug);
  if (!p) notFound();
  const cat = getCategory(p.category);

  return (
    <div className={`${styles.stop} ${styles.calm}`} data-scene={`project:${p.category}:${p.slug}`}>
      <div className={`${styles.window} ${styles.windowShort}`} data-scene-window aria-hidden="true" />
      <div className="wrap">
        <nav aria-label="Breadcrumb" className={styles.crumbs}>
          <ol>
            <li>
              <Link href="/">Home</Link>
            </li>
            <li>
              <Link href={categoryPath(p.category)}>{cat.name}</Link>
            </li>
            <li aria-current="page">{p.title}</li>
          </ol>
        </nav>

        <article className={`panel ${styles.project}`} aria-labelledby="project-title">
          <header className={styles.projectHead}>
            <div className={styles.meta}>
              <span className="pixel-label">Orbit stop · {cat.name}</span>
              <ProofBadge type={p.proofType} />
            </div>
            <h1 id="project-title" className={styles.title}>
              {p.title}
            </h1>
            <p className="lede">{p.whatBuilt}</p>
          </header>

          <figure className={styles.artifact}>
            <img
              src={p.artifact.src}
              alt={p.artifact.alt}
              width={p.artifact.width}
              height={p.artifact.height}
              decoding="async"
            />
            <figcaption>{p.artifact.caption}</figcaption>
          </figure>

          <div className={styles.columns}>
            <section aria-labelledby="who">
              <h2 id="who" className={styles.h2}>
                Who it helps
              </h2>
              <p>{p.audience}</p>
            </section>
            <section aria-labelledby="problem">
              <h2 id="problem" className={styles.h2}>
                The problem
              </h2>
              <p>{p.problem}</p>
            </section>
          </div>

          {p.capabilities && (
            <section aria-labelledby="built">
              <h2 id="built" className={styles.h2}>
                What DV Labs built
              </h2>
              <ul className={styles.caps}>
                {p.capabilities.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </section>
          )}

          <footer className={styles.cta}>
            <a
              className="btn btn--primary"
              href={p.cta.href}
              {...(p.cta.external ? { target: "_blank", rel: "noopener" } : {})}
            >
              {p.cta.label}
              {p.cta.external && <ExternalMark />}
            </a>
            <p className={styles.source}>
              Details on this page come from the public{" "}
              <a href={p.proofURL}>DV Labs case study</a>
              {p.launchURL && (
                <>
                  {" "}
                  and the client’s public site, <a href={p.launchURL}>{new URL(p.launchURL).host}</a>
                </>
              )}
              . Links checked {formatDate(p.checkedOn)}.
            </p>
          </footer>
        </article>

        <nav aria-label="Next stops" className={styles.next}>
          <Link href={categoryPath(p.category)} className="btn btn--secondary">
            <span className="arrow" aria-hidden="true">‹</span> Back to {cat.name} orbit
          </Link>
          <Link href="/about/" className="btn btn--secondary">
            Next: the sun, About Derrick <span className="arrow" aria-hidden="true">›</span>
          </Link>
        </nav>
      </div>
    </div>
  );
}
