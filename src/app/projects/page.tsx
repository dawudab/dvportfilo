import type { Metadata } from "next";
import { activeCategories, projects } from "@/content/projects";
import { ProjectIndex } from "@/components/ProjectIndex";

export const metadata: Metadata = {
  title: "Projects",
  description:
    "Every DV Labs project in one plain list, with proof labels and direct links. No tour required.",
  alternates: { canonical: "/projects/" },
};

export default function ProjectsPage() {
  return (
    <div className="page wrap" data-scene="index">
      <ProjectIndex categories={activeCategories()} projects={projects}>
        <p className="pixel-label eyebrow">Project index</p>
        <h1 style={{ fontSize: "clamp(2rem, 5vw, 3rem)" }}>Projects</h1>
        <p className="lede" style={{ marginTop: "1rem" }}>
          The plain list of real work. Each project has its own page and a clear proof label.
        </p>
      </ProjectIndex>
    </div>
  );
}
