import { ogCard, ogContentType, ogSize } from "@/og/card";
import { activeCategories } from "@/content/projects";

export const alt = "A DV Labs project category";
export const size = ogSize;
export const contentType = ogContentType;
// Static export: render once at build time.
export const dynamic = "force-static";

export function generateStaticParams() {
  return activeCategories().map((c) => ({ category: c.id }));
}

export default async function Image({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  const c = activeCategories().find((x) => x.id === category);
  return ogCard({
    scene: category,
    eyebrow: "DV Labs · Planet",
    title: c?.name ?? "DV Labs",
    subtitle: c?.purpose ?? "",
  });
}
