"use client";

import { BLACK_HOLE_KEY, detailsId, SUN_KEY } from "@/content/journey";
import { projectPath, projectsIn } from "@/content/projects";
import { contact, founder, method, vega } from "@/content/site";
import type { Artifact, Category, Project } from "@/content/types";
import { openPage } from "@/flight/state";
import { FlyLink } from "./FlyLink";
import { Pager } from "./Pager";
import text from "./type.module.css";
import styles from "./StopText.module.css";

/** The stop a page is for gets the page's h1; every other stop's heading is an h2. */
export type Level = 1 | 2;

function Heading({ level, children }: { level: Level; children: React.ReactNode }) {
  const Tag = level === 1 ? "h1" : "h2";
  return <Tag className={`${text.title} ${styles.heading}`}>{children}</Tag>;
}

/** The line along the top of a stop's card: what the stop is, and its place in the journey. */
function StatusLine({ place, children }: { place: string; children: React.ReactNode }) {
  return (
    <div className={styles.status}>
      <p className={text.label}>{children}</p>
      <p className={styles.place} data-flight-only>
        {place}
      </p>
    </div>
  );
}

/** A project's screenshot. In flight it loads as the ship nears its stop (`data-near`, set by the controller). */
function Preview({ artifact, decorative }: { artifact: Artifact; decorative?: boolean }) {
  return (
    <span className={styles.preview}>
      {/* The site is a static export: images are served as they are. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={artifact.src} alt={decorative ? "" : artifact.alt} width={artifact.width} height={artifact.height} loading="lazy" decoding="async" />
    </span>
  );
}

function NewTab() {
  return <span className="visually-hidden"> (opens in a new tab)</span>;
}

/** A planet's card, as the ship approaches: its name and purpose, and a place to land for each project on it. */
export function PlanetText({ category, level, place }: { category: Category; level: Level; place: string }) {
  return (
    <div className={`${styles.card} ${styles.planet}`}>
      <StatusLine place={place}>Planet {category.order}</StatusLine>
      <div className={styles.text}>
        <Heading level={level}>{category.name}</Heading>
        <p className={text.body}>{category.purpose}</p>
      </div>
      <ul className={styles.landings}>
        {projectsIn(category.id).map((p) => (
          <li key={p.id}>
            <FlyLink stop={p.slug} href={projectPath(p)} project={p.slug} className={styles.landing}>
              <Preview artifact={p.artifact} decorative />
              <span className={styles.landingText}>
                <strong>{p.title}</strong> <span>Land here</span>
              </span>
            </FlyLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A project's card at its stop: its label (proof type and stage, or for a
 * Role entry, Derrick's role), screenshot, name, one line, its one main link
 * and Details.
 */
export function ProjectText({ project, level, place }: { project: Project; level: Level; place: string }) {
  return (
    <div className={`${styles.card} ${styles.project}`}>
      <StatusLine place={place}>{project.role ? `Derrick’s role: ${project.role}` : `${project.proofType}, ${project.stage.toLowerCase()}`}</StatusLine>
      <Preview artifact={project.artifact} />
      <div className={styles.text}>
        <Heading level={level}>{project.title}</Heading>
        <p className={text.body}>{project.summary}</p>
      </div>
      <div className={styles.actions}>
        <a href={project.cta.href} target="_blank" rel="noopener" className={text.main}>
          {project.cta.label}
          <NewTab />
        </a>
        <ReadDetails stop={project.slug} />
      </div>
    </div>
  );
}

/** Opens the stop's details: on the main display on desktop, over the ship screen on phones. */
function ReadDetails({ stop }: { stop: string }) {
  return (
    <button type="button" className={text.action} data-flight-only aria-controls={detailsId(stop)} onClick={() => openPage("details")}>
      Details
    </button>
  );
}

/** A project's details: everything its stop leaves out, starting with what was built. */
export function ProjectDetails({ project, level }: { project: Project; level: Level }) {
  const Sub = level === 1 ? "h2" : "h3";
  return (
    <Pager>
      <p className={text.label}>{project.title}</p>
      <p className={styles.line}>{project.whatBuilt}</p>
      {project.role && (
        <p className={styles.line}>
          {project.proofType}, {project.stage}
        </p>
      )}
      {project.problem && (
        <>
          <Sub className={text.label}>The problem</Sub>
          <p className={styles.line}>{project.problem}</p>
        </>
      )}
      {project.capabilities && (
        <>
          <Sub className={text.label}>What DV Labs built</Sub>
          <ul className={styles.capabilities}>
            {project.capabilities.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      )}
      {project.launchURL && (
        <a href={project.launchURL} target="_blank" rel="noopener" className={text.link}>
          Visit the live site
          <NewTab />
        </a>
      )}
    </Pager>
  );
}

/** Ways to reach Derrick: the studio's email, and Vega on the phone. */
export function ContactLines() {
  return (
    <>
      <a className={text.link} href={`mailto:${contact.email}`}>
        {contact.email}
      </a>
      <p className={styles.line}>
        Call {vega.name}, {vega.role}:{" "}
        <a className={text.link} href={contact.phoneHref}>
          {contact.phoneDisplay}
        </a>
      </p>
    </>
  );
}

/** Close to the sun: Derrick's name and role. */
export function SunText({ level, place }: { level: Level; place: string }) {
  return (
    <div className={styles.card}>
      <StatusLine place={place}>The sun, about Derrick</StatusLine>
      <div className={styles.text}>
        <Heading level={level}>{founder.name}</Heading>
        <p className={styles.role}>{founder.role}</p>
      </div>
      <div className={styles.actions}>
        <button type="button" className={text.main} data-flight-only aria-controls={detailsId(SUN_KEY)} onClick={() => openPage("details")}>
          Read about Derrick
        </button>
        <button type="button" className={text.action} data-flight-only onClick={() => openPage("contact")}>
          Work with DV Labs
        </button>
      </div>
    </div>
  );
}

/** Derrick's story, how DV Labs works, and ways to contact him. */
export function SunDetails({ level }: { level: Level }) {
  const Sub = level === 1 ? "h2" : "h3";
  return (
    <Pager>
      <p className={text.label}>About {founder.name}</p>
      {founder.bio.map((paragraph) => (
        <p key={paragraph} className={styles.line}>
          {paragraph}
        </p>
      ))}
      <Sub className={text.label}>{method.title}</Sub>
      <p className={styles.line}>{method.summary}</p>
      <p className={styles.line}>{method.steps.map((s) => s.name).join(", ")}</p>
      <Sub className={text.label}>Work with DV Labs</Sub>
      <ContactLines />
    </Pager>
  );
}

/** Beyond the sun: the way back to the start. */
export function BlackHoleText({ place }: { place: string }) {
  return (
    <div className={styles.card}>
      <StatusLine place={place}>Black hole</StatusLine>
      <div className={styles.text}>
        <h2 className={`${text.title} ${styles.heading}`}>The way home</h2>
        <p className={text.body}>Keep scrolling to fall through. You wake at the start of the journey.</p>
      </div>
      <div className={styles.actions}>
        <a href={`/about/#${BLACK_HOLE_KEY}`} data-fly="fall" className={text.main}>
          Fall through
        </a>
      </div>
    </div>
  );
}
