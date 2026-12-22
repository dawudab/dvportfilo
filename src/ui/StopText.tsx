"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { projectPath, projectsIn } from "@/content/projects";
import type { Category, Project } from "@/content/types";
import glass from "./glass.module.css";
import styles from "./StopText.module.css";

/** A planet's name and purpose, on the glass as the ship approaches. */
export function PlanetText({ category }: { category: Category }) {
  const landmarks = projectsIn(category.id);
  return (
    <section className={`${styles.stop} ${styles.left}`} aria-labelledby="stop-heading">
      <div className={`${styles.block} ${glass.projected}`}>
        <span className={glass.scrim} aria-hidden="true" />
        <p className={glass.eyebrow}>Approaching · Planet {category.order}</p>
        <h1 id="stop-heading" className={`${glass.title} ${styles.heading}`}>
          {category.name}
        </h1>
        <p className={glass.body}>{category.purpose}</p>
        <ul className={styles.links}>
          {landmarks.map((p) => (
            <li key={p.id}>
              <Link href={projectPath(p)} className={glass.action}>
                Fly to {p.title} <span className={glass.arrow} aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** A project's text beside its landmark: name, proof label, one sentence and one main link. */
export function ProjectText({ project }: { project: Project }) {
  const [open, setOpen] = useState(false);
  const moreId = useId();
  return (
    <section className={`${styles.stop} ${styles.left}`} aria-labelledby="stop-heading">
      <div className={`${styles.block} ${glass.projected}`}>
        <span className={glass.scrim} aria-hidden="true" />
        <p className={glass.eyebrow}>{project.proofType}</p>
        <h1 id="stop-heading" className={`${glass.title} ${styles.heading}`}>
          {project.title}
        </h1>
        <p className={glass.body}>{project.whatBuilt}</p>
        <div className={styles.actions}>
          <a href={project.cta.href} target="_blank" rel="noopener" className={glass.action}>
            {project.cta.label} <span className={glass.arrow} aria-hidden="true">↗</span>
            <span className="visually-hidden"> (opens in a new tab)</span>
          </a>
          <button type="button" className={`${glass.action} ${styles.more}`} aria-expanded={open} aria-controls={moreId} onClick={() => setOpen((o) => !o)}>
            {open ? "Less" : "More"}
          </button>
        </div>
        <div id={moreId} hidden={!open} className={styles.detail}>
          <h2 className={glass.eyebrow}>The problem</h2>
          <p className={glass.body}>{project.problem}</p>
          {project.capabilities && (
            <>
              <h2 className={glass.eyebrow}>What DV Labs built</h2>
              <ul className={styles.capabilities}>
                {project.capabilities.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </>
          )}
          {project.launchURL && (
            <a href={project.launchURL} target="_blank" rel="noopener" className={glass.action}>
              Visit the live site <span className={glass.arrow} aria-hidden="true">↗</span>
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
