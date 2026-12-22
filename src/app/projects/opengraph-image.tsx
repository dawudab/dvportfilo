import { ogCard, ogContentType, ogSize } from "@/og/card";

export const alt = "DV Labs projects";
export const size = ogSize;
export const contentType = ogContentType;
// Static export: render once at build time.
export const dynamic = "force-static";

export default function Image() {
  return ogCard({
    eyebrow: "DV Labs · Project index",
    title: "Projects",
    subtitle: "Real work with clear proof labels and direct links.",
  });
}
