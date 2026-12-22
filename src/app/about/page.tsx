import type { Metadata } from "next";
import { SUN_KEY, journey, stopTitle } from "@/content/journey";
import { Journey } from "@/ui/Journey";

const stop = journey().find((s) => s.key === SUN_KEY)!;

export const metadata: Metadata = {
  title: stopTitle(stop),
  description: "Derrick Parker Jr. is the founder of DV Labs, a software and automation studio in Atlanta. His story, and how to reach the studio.",
  alternates: { canonical: stop.href },
};

export default function AboutPage() {
  return <Journey current={SUN_KEY} />;
}
