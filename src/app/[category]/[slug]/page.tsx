import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProject, projects } from "@/content/projects";
import { ProjectText } from "@/ui/StopText";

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

export default async function ProjectPage({ params }: Props) {
  const { category, slug } = await params;
  const p = getProject(category, slug);
  if (!p) notFound();
  return <ProjectText project={p} />;
}
