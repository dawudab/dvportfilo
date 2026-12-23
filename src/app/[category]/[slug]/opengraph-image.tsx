import { ogCard, ogContentType, ogSize } from "@/og/card";
import { getProject, projects } from "@/content/projects";

export const alt = "A DV Labs project";
export const size = ogSize;
export const contentType = ogContentType;
// Static export: render once at build time.
export const dynamic = "force-static";

export function generateStaticParams() {
  return projects.map((p) => ({ category: p.category, slug: p.slug }));
}

export default async function Image({ params }: { params: Promise<{ category: string; slug: string }> }) {
  const { category, slug } = await params;
  const p = getProject(category, slug);
  return ogCard({
    scene: slug,
    eyebrow: p ? `DV Labs · ${p.proofType}` : "DV Labs",
    title: p?.title ?? "DV Labs",
    // A role is Derrick's part in someone else's product, so say that, not what it does.
    subtitle: p?.role ? `Derrick’s role: ${p.role}` : (p?.whatBuilt ?? ""),
  });
}
