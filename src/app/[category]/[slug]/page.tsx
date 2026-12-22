import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { journey, stopTitle } from "@/content/journey";
import { getProject, projects } from "@/content/projects";
import { Journey } from "@/ui/Journey";

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((p) => ({ category: p.category, slug: p.slug }));
}

type Props = { params: Promise<{ category: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category, slug } = await params;
  const p = getProject(category, slug);
  const stop = journey().find((s) => s.project === slug && s.category === category);
  if (!p || !stop) return {};
  return {
    title: stopTitle(stop),
    description: p.whatBuilt,
    alternates: { canonical: stop.href },
    openGraph: { type: "article" },
  };
}

export default async function ProjectPage({ params }: Props) {
  const { category, slug } = await params;
  if (!getProject(category, slug)) notFound();
  return <Journey current={slug} />;
}
