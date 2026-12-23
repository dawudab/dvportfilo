import { ogCard, ogContentType, ogSize } from "@/og/card";

export const alt = "About Derrick Parker Jr.";
export const size = ogSize;
export const contentType = ogContentType;
// Static export: render once at build time.
export const dynamic = "force-static";

export default function Image() {
  return ogCard({
    scene: "derrick",
    eyebrow: "The sun · About Derrick",
    title: "Derrick Parker Jr.",
    subtitle: "Founder of DV Labs. How the work gets built, and how to reach the studio.",
  });
}
