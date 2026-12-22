import Link from "next/link";
import type { Project } from "@/content/types";
import { getCategory, projectPath } from "@/content/projects";
import { ExternalMark, ProofBadge } from "./bits";
import styles from "./ProjectCard.module.css";

/**
 * The shared project card: who it helps, what was built, one artifact,
 * a proof label and one call to action. Used by the index and the flight.
 */
export function ProjectCard({
  project,
  headingLevel = 3,
}: {
  project: Project;
  headingLevel?: 2 | 3;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const cat = getCategory(project.category);

  return (
    <article className={`panel ${styles.card}`} aria-labelledby={`card-${project.id}`}>
      <div className={styles.media}>
        <img
          src={project.artifact.src}
          alt={project.artifact.alt}
          width={project.artifact.width}
          height={project.artifact.height}
          loading="lazy"
          decoding="async"
        />
      </div>
      <div className={styles.body}>
        <div className={styles.meta}>
          <span className="pixel-label">{cat.name}</span>
          <ProofBadge type={project.proofType} />
        </div>
        <H id={`card-${project.id}`} className={styles.title}>
          <Link href={projectPath(project)}>{project.title}</Link>
        </H>
        <dl className={styles.facts}>
          <div>
            <dt>Who it helps</dt>
            <dd>{project.audience}</dd>
          </div>
          <div>
            <dt>What DV Labs built</dt>
            <dd>{project.whatBuilt}</dd>
          </div>
        </dl>
        <a
          className="btn btn--primary"
          href={project.cta.href}
          {...(project.cta.external ? { target: "_blank", rel: "noopener" } : {})}
        >
          {project.cta.label}
          {project.cta.external && <ExternalMark />}
        </a>
      </div>
    </article>
  );
}
