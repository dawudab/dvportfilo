import { ogCard, ogContentType, ogSize } from "@/og/card";

export const alt = "The DV Labs Flight Deck tour";
export const size = ogSize;
export const contentType = ogContentType;
// Static export: render once at build time.
export const dynamic = "force-static";

export default function Image() {
  return ogCard({
    eyebrow: "DV Labs · Flight Deck",
    title: "The tour",
    subtitle: "Fly from Mission Control through the work to Derrick’s story at the sun.",
  });
}
