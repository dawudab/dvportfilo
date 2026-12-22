import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { activeCategories } from "@/content/projects";
import { PlanetText } from "@/ui/StopText";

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
  return <PlanetText category={c} />;
}
