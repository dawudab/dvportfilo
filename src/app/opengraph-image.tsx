import { ogCard, ogContentType, ogSize } from "@/og/card";

export const alt = "Derrick Parker Jr., founder of DV Labs";
export const size = ogSize;
export const contentType = ogContentType;
// Static export: render once at build time.
export const dynamic = "force-static";

export default function Image() {
  return ogCard({
    scene: "launch",
    eyebrow: "DV Labs · Flight Deck",
    title: "Derrick Parker Jr., founder of DV Labs",
    subtitle: "Software, creative tools and interactive experiences. Start with a real project.",
  });
}
