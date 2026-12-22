"use client";

import { useState } from "react";
import type { Category, Project, ProofType } from "@/content/types";
import { ProjectCard } from "./ProjectCard";
import styles from "./ProjectIndex.module.css";

type Filter = { kind: "all" } | { kind: "category"; id: string } | { kind: "proof"; type: ProofType };

/**
 * Plain index with filters. Renders every project on the server; filtering is
 * a client-side enhancement, so without JavaScript everything stays visible.
 */
export function ProjectIndex({
  categories,
  projects,
  children,
}: {
  categories: Category[];
  projects: Project[];
  /** Page heading, rendered inside the control panel. */
  children: React.ReactNode;
}) {
  const [filter, setFilter] = useState<Filter>({ kind: "all" });
  const proofTypes = Array.from(new Set(projects.map((p) => p.proofType)));

  const visible = (p: Project) =>
    filter.kind === "all" ||
    (filter.kind === "category" && p.category === filter.id) ||
    (filter.kind === "proof" && p.proofType === filter.type);

  const isOn = (f: Filter) => JSON.stringify(f) === JSON.stringify(filter);
  const shown = projects.filter(visible).length;

  return (
    <>
      <div className={`panel panel--screen ${styles.head}`}>
        {children}
        <div className={styles.filters} role="group" aria-label="Filter projects">
          <FilterButton on={isOn({ kind: "all" })} onClick={() => setFilter({ kind: "all" })}>
            All
          </FilterButton>
          {categories.map((c) => (
            <FilterButton
              key={c.id}
              on={isOn({ kind: "category", id: c.id })}
              onClick={() => setFilter({ kind: "category", id: c.id })}
            >
              {c.name}
            </FilterButton>
          ))}
          {proofTypes.map((t) => (
            <FilterButton
              key={t}
              on={isOn({ kind: "proof", type: t })}
              onClick={() => setFilter({ kind: "proof", type: t })}
            >
              {t}
            </FilterButton>
          ))}
        </div>
        <p className={styles.count} aria-live="polite">
          Showing {shown} {shown === 1 ? "project" : "projects"}
        </p>
      </div>

      {categories.map((c) => {
        const list = projects.filter((p) => p.category === c.id && visible(p));
        if (list.length === 0) return null;
        return (
          <section key={c.id} className={styles.group} aria-labelledby={`group-${c.id}`}>
            <div className={styles.groupHead}>
              <h2 id={`group-${c.id}`} className={styles.groupTitle}>
                {c.name}
              </h2>
              <p className={styles.groupPurpose}>{c.purpose}</p>
            </div>
            <div className={styles.list}>
              {list.map((p) => (
                <ProjectCard key={p.id} project={p} />
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

function FilterButton({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button type="button" className={styles.filter} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}
