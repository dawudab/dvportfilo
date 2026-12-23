"use client";

import { BLACK_HOLE_KEY, detailsId, SUN_KEY } from "@/content/journey";
import { projectPath, projectsIn } from "@/content/projects";
import { contact, founder, method, vega } from "@/content/site";
import type { Category, Project } from "@/content/types";
import { openPage } from "@/flight/state";
import { FlyLink } from "./FlyLink";
import { Pager } from "./Pager";
import glass from "./glass.module.css";
import styles from "./StopText.module.css";

/** The stop a page is for gets the page's h1; every other stop's heading is an h2. */
export type Level = 1 | 2;

function Heading({ level, className, children }: { level: Level; className: string; children: React.ReactNode }) {
  const Tag = level === 1 ? "h1" : "h2";
  return <Tag className={`${glass.title} ${className}`}>{children}</Tag>;
}

/** A planet's name and purpose, on the glass as the ship approaches. */
export function PlanetText({ category, level }: { category: Category; level: Level }) {
  return (
    <div className={`${styles.block} ${glass.projected}`}>
      <span className={glass.scrim} aria-hidden="true" />
      <p className={glass.eyebrow}>Approaching · Planet {category.order}</p>
      <Heading level={level} className={styles.heading}>
        {category.name}
      </Heading>
      <p className={glass.body}>{category.purpose}</p>
      <ul className={styles.links}>
        {projectsIn(category.id).map((p) => (
          <li key={p.id}>
            <FlyLink stop={p.slug} href={projectPath(p)} project={p.slug} className={glass.action}>
              Fly to {p.title} <span className={glass.arrow} aria-hidden="true">→</span>
            </FlyLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A project's text at its stop: its label (proof type and stage, or for a
 * Role entry, Derrick's role), name, one line, its one main link and Details.
 */
export function ProjectText({ project, level }: { project: Project; level: Level }) {
  return (
    <div className={`${styles.block} ${glass.projected}`}>
      <span className={glass.scrim} aria-hidden="true" />
      <p className={glass.eyebrow}>{project.role ? `Derrick’s role · ${project.role}` : `${project.proofType} · ${project.stage}`}</p>
      <Heading level={level} className={styles.heading}>
        {project.title}
      </Heading>
      <p className={glass.body}>{project.summary}</p>
      <div className={styles.actions}>
        <a href={project.cta.href} target="_blank" rel="noopener" className={glass.action}>
          {project.cta.label} <span className={glass.arrow} aria-hidden="true">↗</span>
          <span className="visually-hidden"> (opens in a new tab)</span>
        </a>
        <ReadDetails stop={project.slug} />
      </div>
    </div>
  );
}

/** Opens the stop's details: on the main screen on desktop, over the ship screen on phones. */
function ReadDetails({ stop }: { stop: string }) {
  return (
    <button type="button" className={glass.action} data-flight-only aria-controls={detailsId(stop)} onClick={() => openPage("details")}>
      Details <span className={glass.arrow} aria-hidden="true">↓</span>
    </button>
  );
}

/** A project's details: everything its stop leaves out, starting with what was built. */
export function ProjectDetails({ project, level }: { project: Project; level: Level }) {
  const Sub = level === 1 ? "h2" : "h3";
  return (
    <Pager>
      <p className={glass.eyebrow}>{project.title}</p>
      <p className={styles.line}>{project.whatBuilt}</p>
      {project.role && (
        <p className={styles.line}>
          {project.proofType} · {project.stage}
        </p>
      )}
      {project.problem && (
        <>
          <Sub className={glass.eyebrow}>The problem</Sub>
          <p className={styles.line}>{project.problem}</p>
        </>
      )}
      {project.capabilities && (
        <>
          <Sub className={glass.eyebrow}>What DV Labs built</Sub>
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
    </Pager>
  );
}

/** Ways to reach Derrick: the studio's email, and Vega on the phone. */
export function ContactLines() {
  return (
    <>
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
  );
}

/** Close to the sun: Derrick's name and role on the glass. */
export function SunText({ level }: { level: Level }) {
  return (
    <div className={`${styles.block} ${glass.projected}`}>
      <span className={glass.scrim} aria-hidden="true" />
      <p className={glass.eyebrow}>The sun · About Derrick</p>
      <Heading level={level} className={styles.heading}>
        {founder.name}
      </Heading>
      <p className={styles.role}>{founder.role}</p>
      <div className={styles.actions}>
        <ReadDetails stop={SUN_KEY} />
      </div>
    </div>
  );
}

/** Derrick's story, how DV Labs works, and ways to contact him. */
export function SunDetails({ level }: { level: Level }) {
  const Sub = level === 1 ? "h2" : "h3";
  return (
    <Pager>
      <p className={glass.eyebrow}>About {founder.name}</p>
      {founder.bio.map((paragraph) => (
        <p key={paragraph} className={styles.line}>
          {paragraph}
        </p>
      ))}
      <Sub className={glass.eyebrow}>{method.title}</Sub>
      <p className={styles.line}>{method.summary}</p>
      <p className={styles.line}>{method.steps.map((s) => s.name).join(" · ")}</p>
      <Sub className={glass.eyebrow}>Work with DV Labs</Sub>
      <ContactLines />
    </Pager>
  );
}

/** Beyond the sun: the way back to the start. */
export function BlackHoleText() {
  return (
    <div className={`${styles.block} ${glass.projected}`}>
      <span className={glass.scrim} aria-hidden="true" />
      <p className={glass.eyebrow}>Black hole</p>
      <h2 className={`${glass.title} ${styles.heading}`}>The way home</h2>
      <p className={glass.body}>Keep scrolling to fall through. You wake at the start of the journey.</p>
      <ul className={styles.links}>
        <li>
          <a href={`/about/#${BLACK_HOLE_KEY}`} data-fly="fall" className={glass.action}>
            Fall through <span className={glass.arrow} aria-hidden="true">→</span>
          </a>
        </li>
      </ul>
    </div>
  );
}
