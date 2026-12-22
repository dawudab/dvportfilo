import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { journey, stopTitle } from "@/content/journey";
import { activeCategories } from "@/content/projects";
import { Journey } from "@/ui/Journey";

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
  const stop = journey().find((s) => s.key === category);
  if (!c || !stop) return {};
  return {
    title: stopTitle(stop),
    description: `${c.name}: ${c.purpose}`,
    alternates: { canonical: stop.href },
  };
}

export default async function PlanetPage({ params }: Props) {
  const { category } = await params;
  if (!find(category)) notFound();
  return <Journey current={category} />;
}
